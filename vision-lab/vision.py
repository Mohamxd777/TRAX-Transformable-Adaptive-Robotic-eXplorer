"""Offline perception prototype. Detections are candidates, not validated ground truth."""

import cv2
import numpy as np
from pathlib import Path


def box(c):
    x, y, w, h = cv2.boundingRect(c)
    return [int(x), int(y), int(x + w), int(y + h)]


def detect(frame, floor=0.48, dark=88, model=None, device=None):
    h0, w0 = frame.shape[:2]
    scale = min(1, 640 / max(w0, h0))
    if scale < 1:
        frame = cv2.resize(
            frame, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA
        )
    h, w = frame.shape[:2]
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    # Wide near the camera, narrow near the horizon. Calibrate for each camera pose.
    roi = np.zeros((h, w), np.uint8)
    cv2.fillPoly(
        roi,
        [
            np.array(
                [
                    [int(w * 0.36), int(h * floor)],
                    [int(w * 0.64), int(h * floor)],
                    [int(w * 0.88), h - 1],
                    [int(w * 0.12), h - 1],
                ],
                np.int32,
            )
        ],
        255,
    )
    mask = cv2.inRange(cv2.GaussianBlur(gray, (3, 3), 0), 0, dark)
    mask = cv2.bitwise_and(mask, roi)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    tiles = []
    for c in contours:
        area = cv2.contourArea(c)
        x, y, bw, bh = cv2.boundingRect(c)
        if not (max(15, w * h * 0.0002) <= area <= w * h * 0.13) or min(bw, bh) < 4:
            continue
        if bw / bh < 0.55 or bw / bh > 7 or area / (bw * bh) < 0.46:
            continue
        poly = cv2.approxPolyDP(c, 0.045 * cv2.arcLength(c, True), True)
        if not 4 <= len(poly) <= 6 or not cv2.isContourConvex(poly):
            continue
        # Reject contours cut off by the floor ROI or frame edges.
        if any(
            roi[min(h - 1, max(0, int(p[0][1]))), min(w - 1, max(0, int(p[0][0])))] == 0
            for p in poly
        ):
            continue
        if x < 2 or y < 2 or x + bw >= w - 1 or y + bh >= h - 1:
            continue
        tiles.append(
            {
                "box": box(c),
                "center": [(x + bw / 2) / w, (y + bh / 2) / h],
                "area": round(area / (w * h), 5),
            }
        )
    tiles.sort(key=lambda t: t["center"][1], reverse=True)
    red = cv2.bitwise_or(
        cv2.inRange(hsv, (0, 105, 55), (12, 255, 255)),
        cv2.inRange(hsv, (165, 105, 55), (179, 255, 255)),
    )
    red = cv2.morphologyEx(red, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    cs, _ = cv2.findContours(red, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    landmarks = []
    for c in cs:
        x, y, bw, bh = cv2.boundingRect(c)
        a = cv2.contourArea(c)
        if (
            a > w * h * 0.002
            and bw > 8
            and bh > 8
            and 0.25 < bw / bh < 4
            and a / (bw * bh) > 0.23
        ):
            landmarks.append({"label": "Red landmark candidate", "box": box(c)})
    objects = []
    if model is not None:
        result = model.predict(
            frame, imgsz=640, conf=0.35, verbose=False, device=device
        )[0]
        for b in result.boxes:
            label = result.names[int(b.cls.item())]
            if label == "person":
                continue  # do not label people in the demonstration
            objects.append(
                {
                    "label": label,
                    "confidence": round(float(b.conf.item()), 3),
                    "box": [int(v) for v in b.xyxy[0].tolist()],
                }
            )
    annotated = frame.copy()
    overlay = annotated.copy()
    cv2.polylines(
        overlay,
        [
            np.array(
                [
                    [int(w * 0.36), int(h * floor)],
                    [int(w * 0.64), int(h * floor)],
                    [int(w * 0.88), h - 1],
                    [int(w * 0.12), h - 1],
                ],
                np.int32,
            )
        ],
        True,
        (180, 180, 180),
        1,
    )
    annotated = overlay
    for i, t in enumerate(tiles):
        x, y, x2, y2 = t["box"]
        cv2.rectangle(annotated, (x, y), (x2, y2), (50, 230, 100), 2)
        cv2.putText(
            annotated,
            f"Tile? {i + 1}",
            (x, max(12, y - 4)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.38,
            (50, 230, 100),
            1,
            cv2.LINE_AA,
        )
    for o in landmarks + objects:
        x, y, x2, y2 = o["box"]
        color = (30, 100, 255) if "confidence" not in o else (255, 190, 40)
        cv2.rectangle(annotated, (x, y), (x2, y2), color, 2)
        label = o["label"] + (f" {o['confidence']:.2f}" if "confidence" in o else "")
        cv2.putText(
            annotated,
            label,
            (x, max(12, y - 4)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.38,
            color,
            1,
            cv2.LINE_AA,
        )
    return annotated, {
        "tiles": tiles,
        "landmarks": landmarks,
        "objects": objects,
        "width": w,
        "height": h,
    }


class CrossingTracker:
    """Conservative experimental crossing candidate, not physical odometry.
    A matched tile must move down from above the line and cross it. Manual review required.
    """

    def __init__(self, line=0.77):
        self.line = line
        self.tracks = {}
        self.next_id = 1
        self.last_event = -100
        self.last_t = None

    def update(self, tiles, t):
        if self.last_t is not None and t - self.last_t > 1.8:
            self.tracks.clear()
        self.last_t = t
        candidates = []
        used = set()
        new = {}
        for tile in tiles:
            x, y = tile["center"]
            matches = []
            for k, v in self.tracks.items():
                if k in used or t - v["t"] > 1.5:
                    continue
                dx = abs(x - v["x"])
                dy = abs(y - v["y"])
                if dx < 0.12 and dy < 0.22:
                    matches.append((dx + dy, k, v))
            if matches:
                _, k, v = min(matches, key=lambda m: m[0])
                used.add(k)
                crossed = (
                    v["y"] < self.line <= y
                    and y - v["y"] > 0.012
                    and y - v["start"] > 0.07
                    and v["hits"] >= 2
                    and not v["counted"]
                )
                counted = v["counted"] or crossed
                if crossed and t - self.last_event >= 1.2:
                    candidates.append({"time": round(t, 3), "track": k})
                    self.last_event = t
                new[k] = {
                    "x": x,
                    "y": y,
                    "start": min(y, v["start"]),
                    "hits": v["hits"] + 1,
                    "counted": counted,
                    "t": t,
                }
            else:
                k = self.next_id
                self.next_id += 1
                new[k] = {
                    "x": x,
                    "y": y,
                    "start": y,
                    "hits": 1,
                    "counted": False,
                    "t": t,
                }
        self.tracks = new
        return candidates


def load_model(path):
    if not path or not Path(path).is_file():
        raise ValueError("Set TRAX_YOLO_WEIGHTS to an existing local .pt file first.")
    import os

    os.environ.setdefault("YOLO_OFFLINE", "true")
    os.environ.setdefault("YOLO_AUTOINSTALL", "false")
    from ultralytics import YOLO

    return YOLO(str(Path(path).resolve()))


class LandmarkMatcher:
    """Match a user-supplied reference region using geometrically consistent ORB features."""

    def __init__(self, references):
        self.orb = cv2.ORB_create(nfeatures=1200, fastThreshold=12)
        self.matcher = cv2.BFMatcher(cv2.NORM_HAMMING)
        self.references = []
        for label, image in references:
            points, descriptors = self.features(image)
            if descriptors is None or len(points) < 12:
                raise ValueError(f"Reference {label!r} needs more visual detail.")
            self.references.append((label, points, descriptors))

    def features(self, image):
        height, width = image.shape[:2]
        scale = min(1, 640 / max(height, width))
        if scale < 1:
            image = cv2.resize(
                image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA
            )
        return self.orb.detectAndCompute(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), None)

    def match(self, image):
        if not self.references:
            return []
        points, descriptors = self.features(image)
        if descriptors is None or len(points) < 2:
            return []
        found = []
        for label, reference_points, reference_descriptors in self.references:
            pairs = self.matcher.knnMatch(reference_descriptors, descriptors, k=2)
            good = [
                pair[0]
                for pair in pairs
                if len(pair) == 2 and pair[0].distance < 0.72 * pair[1].distance
            ]
            if len({match.trainIdx for match in good}) < 10:
                continue
            source = np.float32([reference_points[m.queryIdx].pt for m in good])
            target = np.float32([points[m.trainIdx].pt for m in good])
            _, mask = cv2.findHomography(source, target, cv2.RANSAC, 4.0)
            if mask is None:
                continue
            inliers = len({m.trainIdx for m, keep in zip(good, mask.ravel()) if keep})
            if inliers >= 10 and inliers / len(good) >= 0.5:
                found.append({"label": label, "inliers": inliers})
        return found
