import json
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import cv2
import numpy as np
import requests

import server
from vision import CrossingTracker, LandmarkMatcher, detect


def fixture(tile_y=218):
    frame = np.full((320, 480, 3), 195, np.uint8)
    cv2.rectangle(frame, (199, tile_y), (281, tile_y + 25), (20, 20, 20), -1)
    cv2.rectangle(frame, (370, 45), (410, 110), (0, 0, 220), -1)
    return frame


class PerceptionTests(unittest.TestCase):
    def test_tile_and_red_region(self):
        _, result = detect(fixture())
        self.assertEqual(len(result["tiles"]), 1)
        self.assertEqual(len(result["landmarks"]), 1)
        self.assertEqual(result["objects"], [])

    def test_track_crosses_once_and_discontinuity_breaks_track(self):
        for times, expected in (([0, 0.3, 0.6, 0.9], 1), ([0, 0.3, 2.5, 2.8], 0)):
            tracker = CrossingTracker()
            events = []
            for t, y in zip(times, [0.63, 0.72, 0.80, 0.86]):
                events.extend(tracker.update([{"center": [0.5, y]}], t))
            self.assertEqual(len(events), expected)

    def test_landmark_match_and_unrelated_frame(self):
        gray = np.random.default_rng(12).integers(0, 256, (180, 220), np.uint8)
        reference = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
        example = np.full((320, 480, 3), 210, np.uint8)
        example[70:250, 120:340] = reference
        matcher = LandmarkMatcher([("Registered landmark", reference)])
        self.assertEqual(matcher.match(example)[0]["label"], "Registered landmark")
        self.assertEqual(matcher.match(fixture()), [])


class DashboardTests(unittest.TestCase):
    def setUp(self):
        data = tempfile.TemporaryDirectory()
        self.addCleanup(data.cleanup)
        self.data = Path(data.name)
        overrides = patch.multiple(server, DATA=self.data, JOBS={}, RECORD=None)
        overrides.start()
        self.addCleanup(overrides.stop)
        http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        self.addCleanup(http.server_close)
        worker = threading.Thread(target=http.serve_forever, daemon=True)
        worker.start()
        self.addCleanup(http.shutdown)
        self.base = f"http://127.0.0.1:{http.server_port}"

    def call(self, path, **kwargs):
        method = kwargs.pop("method", "GET")
        response = requests.request(method, self.base + path, timeout=5, **kwargs)
        response.raise_for_status()
        return response.json()

    def wait_state(self, path, states):
        for _ in range(80):
            result = self.call(path)
            if result["state"] in states:
                return result
            time.sleep(0.05)
        self.fail(f"Timed out waiting for {states}")

    def analyze(self, source):
        analysis = self.call("/api/analyze", method="POST", json={"source": source})[
            "id"
        ]
        status = self.wait_state(f"/api/jobs/{analysis}", {"done", "error"})
        self.assertEqual(status["state"], "done", status)
        result = self.call(f"/media/{analysis}/result.json")
        image = requests.get(
            f"{self.base}/media/{analysis}/{result['frames'][0]['file']}", timeout=5
        )
        self.assertEqual(image.status_code, 200)
        return result

    def test_controller_url_uses_the_private_robot_address(self):
        controller = self.call(
            "/api/controller", method="POST", json={"host": "http://192.168.1.2:81/"}
        )
        self.assertEqual(controller, {"url": "http://192.168.1.2/"})
        for host in ("127.0.0.1", "8.8.8.8", "192.168.1.2/api/drive"):
            with self.subTest(host=host):
                with self.assertRaises(requests.HTTPError) as error:
                    self.call("/api/controller", method="POST", json={"host": host})
                self.assertEqual(error.exception.response.status_code, 400)

    def test_record_stop_timestamp_pause_and_replay(self):
        _, jpeg = cv2.imencode(".jpg", fixture())
        replies = [
            (jpeg.tobytes(), "Frame received"),
            (None, "HTTP 429: Camera paused during movement"),
        ]
        with patch.object(server, "get_frame", side_effect=replies):
            rec = self.call(
                "/api/record/start",
                method="POST",
                json={"host": "192.168.1.2", "period": 1},
            )["id"]
            for _ in range(60):
                if self.call("/api/record/status")["misses"]:
                    break
                time.sleep(0.025)
            self.call("/api/record/stop", method="POST")
            self.assertEqual(
                self.wait_state("/api/record/status", {"done", "error"})["state"],
                "done",
            )
        source = self.call(f"/media/{rec}/source.json")
        self.assertEqual(len(source["frames"]), 1)
        self.assertEqual(len(source["misses"]), 1)
        self.assertGreater(source["misses"][0]["time"], source["frames"][0]["time"])
        self.assertIn("+00:00", source["frames"][0]["received_at"])
        self.assertEqual(source["frames"][0]["width"], 480)
        self.assertEqual(source["frames"][0]["jpeg_bytes"], len(jpeg))
        result = self.analyze(rec)
        self.assertEqual(result["events"], [])
        self.assertIn("HTTP 429", result["misses"][0]["reason"])
        unavailable = requests.get(f"{self.base}/media/{rec}/video", timeout=5)
        self.assertEqual(unavailable.status_code, 404)
        video = requests.get(f"{self.base}/media/{rec}/snapshots.mp4", timeout=15)
        video.raise_for_status()
        self.assertIn("snapshots.mp4", video.headers["Content-Disposition"])
        exported = self.data / "snapshot-test.mp4"
        exported.write_bytes(video.content)
        capture = cv2.VideoCapture(str(exported))
        brightness = []
        try:
            while True:
                ok, frame = capture.read()
                if not ok:
                    break
                brightness.append(frame.mean())
        finally:
            capture.release()
        self.assertGreater(max(brightness), 100)
        self.assertLess(brightness[-1], 20)

    def test_upload_video_and_analyze(self):
        file = self.data / f"{uuid4().hex}.mp4"
        writer = cv2.VideoWriter(
            str(file), cv2.VideoWriter_fourcc(*"mp4v"), 10, (480, 320)
        )
        self.assertTrue(writer.isOpened())
        for i in range(13):
            writer.write(fixture(174 + i * 8))
        writer.release()
        uploaded = self.call(
            "/api/upload",
            method="POST",
            data=file.read_bytes(),
            headers={"X-Filename": "test-video.mp4"},
        )["id"]
        download = requests.get(f"{self.base}/media/{uploaded}/video", timeout=5)
        download.raise_for_status()
        self.assertEqual(download.content, file.read_bytes())
        self.assertEqual(
            download.headers["Content-Disposition"],
            f'attachment; filename="TRAX-{uploaded[:8]}.mp4"',
        )
        result = self.analyze(uploaded)
        self.assertEqual(result["kind"], "video")
        self.assertGreaterEqual(len(result["frames"]), 3)
        self.assertTrue(result["frames"][0]["tiles"])
        self.assertTrue(result["frames"][0]["landmarks"])
        self.assertEqual(len(result["events"]), 1)
        self.assertEqual(result["misses"], [])


if __name__ == "__main__":
    unittest.main()
