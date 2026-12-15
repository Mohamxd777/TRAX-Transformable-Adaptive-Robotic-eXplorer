"""Render saved ESP32 snapshots as an MP4 on the capture timeline."""

import math
import re
from tempfile import TemporaryDirectory
from threading import Lock
from pathlib import Path

import cv2
from imageio_ffmpeg import write_frames
import numpy as np

EXPORT_LOCK = Lock()
FPS = 10


def read_snapshot(folder, name):
    if not name or not re.fullmatch(r"frame_\d{6}\.jpg", name):
        return None
    path = folder / name
    if not path.is_file():
        return None
    return cv2.imdecode(
        np.frombuffer(path.read_bytes(), dtype=np.uint8), cv2.IMREAD_COLOR
    )


def export_snapshot_video(folder, metadata):
    output = folder / "snapshot-video.mp4"
    with EXPORT_LOCK:
        if output.is_file():
            return output

        frames = metadata["frames"]
        for entry in frames:
            first = read_snapshot(folder, entry["file"])
            if first is not None:
                break
        else:
            raise ValueError("This capture has no readable snapshots.")

        height, width = first.shape[:2]
        size = (max(2, width - width % 2), max(2, height - height % 2))
        gap = np.zeros((size[1], size[0], 3), dtype=np.uint8)
        cv2.putText(
            gap,
            "No snapshot recorded",
            (12, size[1] // 2),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (230, 230, 230),
            1,
            cv2.LINE_AA,
        )

        events = [(entry["time"], entry["file"]) for entry in frames]
        events.extend((entry["time"], None) for entry in metadata.get("misses", []))
        events.sort(key=lambda event: event[0])
        duration = max(metadata.get("duration") or 0, events[-1][0] + 1 / FPS)
        hold_seconds = 1.5 * (metadata.get("requested_period") or 1.2)
        event_index = 0
        snapshot = None
        snapshot_until = 0

        with TemporaryDirectory(dir=folder) as tmp_dir:
            temporary = Path(tmp_dir) / output.name
            writer = write_frames(
                str(temporary),
                size,
                fps=FPS,
                codec="libx264",
                pix_fmt_in="bgr24",
                macro_block_size=2,
                output_params=["-movflags", "+faststart"],
            )
            next(writer)
            try:
                for index in range(math.ceil(duration * FPS)):
                    elapsed = index / FPS
                    while (
                        event_index < len(events) and events[event_index][0] <= elapsed
                    ):
                        observed, filename = events[event_index]
                        snapshot = read_snapshot(folder, filename)
                        if snapshot is not None:
                            if snapshot.shape[:2] != (size[1], size[0]):
                                snapshot = cv2.resize(
                                    snapshot, size, interpolation=cv2.INTER_AREA
                                )
                            cv2.putText(
                                snapshot,
                                f"Snapshot at {observed:.1f}s",
                                (8, size[1] - 9),
                                cv2.FONT_HERSHEY_SIMPLEX,
                                0.4,
                                (255, 255, 255),
                                1,
                                cv2.LINE_AA,
                            )
                        snapshot_until = observed + hold_seconds
                        event_index += 1
                    writer.send(
                        snapshot
                        if snapshot is not None and elapsed < snapshot_until
                        else gap
                    )
            finally:
                writer.close()

            if not temporary.is_file() or temporary.stat().st_size == 0:
                raise ValueError("Unable to encode the snapshot video.")
            temporary.replace(output)
        return output
