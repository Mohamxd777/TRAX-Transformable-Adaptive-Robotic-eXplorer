"""Local-only TRAX camera recorder and offline analysis server."""

import os, json, time, uuid, threading, socket, ipaddress, shutil, mimetypes, re
from datetime import datetime, timezone
from importlib.util import find_spec
from pathlib import Path
from urllib.parse import urlparse, unquote
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import cv2
import numpy as np
import requests
from vision import detect, CrossingTracker, LandmarkMatcher, load_model
from snapshot_video import export_snapshot_video

ROOT = Path(__file__).resolve().parent
DATA = Path(os.getenv("TRAX_VISION_DATA", ROOT / "data")).resolve()
DATA.mkdir(parents=True, exist_ok=True)
STATIC = ROOT / "static"
LOCK = threading.RLock()
RECORD = None
JOBS = {}
MAX_UPLOAD = 512 * 1024 * 1024
MAX_RECORD = 900
VIDEO_SUFFIXES = (".mp4", ".mov", ".avi", ".webm", ".mkv", ".m4v")


def write_json(path, obj):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, indent=2), encoding="utf-8")
    tmp.replace(path)


def safe_id(s):
    if not re.fullmatch(r"[a-f0-9]{32}", str(s)):
        raise ValueError("Invalid source ID")
    return str(s)


def resolve_trax_ip(host):
    host = host.strip()
    if host.startswith("http://"):
        host = host[7:]
    host = host.rstrip("/")
    if host.endswith(":81"):
        host = host[:-3]
    if not re.fullmatch(r"[A-Za-z0-9.-]+", host):
        raise ValueError("Enter a local IPv4 address or .local hostname (no path).")
    if not host.endswith(".local"):
        try:
            ipaddress.IPv4Address(host)
        except ValueError:
            raise ValueError("Use a private IPv4 address or .local name.")
    ip = ipaddress.IPv4Address(socket.gethostbyname(host))
    if not (ip.is_private and not ip.is_loopback and not ip.is_link_local):
        raise ValueError("TRAX must resolve to a private LAN IPv4 address.")
    return ip


def get_frame(url):
    with requests.Session() as s:
        s.trust_env = False
        with s.get(url, timeout=(1.5, 2.4), allow_redirects=False, stream=True) as r:
            if r.status_code != 200:
                detail = (
                    next(r.iter_content(160), b"")
                    .decode("utf-8", errors="replace")
                    .strip()
                )
                return None, f"HTTP {r.status_code}: {detail or 'camera unavailable'}"
            raw = bytearray()
            for chunk in r.iter_content(16384):
                raw.extend(chunk)
                if len(raw) > 128 * 1024:
                    return None, "Frame exceeds camera limit"
            if len(raw) < 4 or raw[:2] != b"\xff\xd8" or raw[-2:] != b"\xff\xd9":
                return None, "Invalid JPEG"
            return bytes(raw), "Frame received"


def record_loop(rec, url, period):
    folder = DATA / rec["id"]
    start = time.monotonic()
    frames = []
    misses = []
    try:
        while not rec["stop"].is_set() and time.monotonic() - start < MAX_RECORD:
            tick = time.monotonic()
            try:
                raw, msg = get_frame(url)
            except requests.RequestException as e:
                raw, msg = None, type(e).__name__
            received = time.monotonic()
            sample = {
                "time": round(received - start, 3),
                "received_at": datetime.now(timezone.utc).isoformat(
                    timespec="milliseconds"
                ),
                "request_ms": round((received - tick) * 1000, 1),
            }
            if raw:
                frame = cv2.imdecode(
                    np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR
                )
                if frame is None:
                    raw, msg = None, "Undecodable JPEG"
            if raw:
                filename = f"frame_{len(frames):06d}.jpg"
                (folder / filename).write_bytes(raw)
                height, width = frame.shape[:2]
                frames.append(
                    {
                        **sample,
                        "file": filename,
                        "jpeg_bytes": len(raw),
                        "width": width,
                        "height": height,
                    }
                )
            else:
                misses.append({**sample, "reason": msg})
            with LOCK:
                if raw:
                    rec["latest"] = filename
                rec.update(
                    frames=len(frames),
                    misses=len(misses),
                    message=msg,
                    elapsed=sample["time"],
                )
            rec["stop"].wait(max(0.05, period - (time.monotonic() - tick)))
        write_json(
            folder / "source.json",
            {
                "kind": "camera",
                "name": "TRAX stop-and-scan snapshots",
                "duration": round(time.monotonic() - start, 3),
                "frames": frames,
                "misses": misses,
                "requested_period": period,
            },
        )
        with LOCK:
            rec.update(
                state="done",
                message="Recording saved" if frames else "No frames received",
            )
    except Exception as e:
        with LOCK:
            rec.update(state="error", message=str(e))


def landmark_references():
    return [
        (
            path.stem,
            cv2.imdecode(
                np.frombuffer(path.read_bytes(), dtype=np.uint8), cv2.IMREAD_COLOR
            ),
        )
        for path in sorted((DATA / "landmarks").glob("*"))
        if path.is_file() and path.suffix.lower() in (".jpg", ".jpeg", ".png")
    ]


def sources():
    out = []
    for folder in DATA.iterdir():
        p = folder / "source.json"
        if p.exists():
            d = json.loads(p.read_text())
            out.append(
                {
                    "id": folder.name,
                    "kind": d["kind"],
                    "name": d["name"],
                    "duration": d.get("duration"),
                    "frames": len(d.get("frames", [])),
                    "misses": len(d.get("misses", [])),
                }
            )
    return sorted(
        out,
        key=lambda x: (DATA / x["id"] / "source.json").stat().st_mtime,
        reverse=True,
    )


def analyze(job, source, settings):
    folder = DATA / source
    out = DATA / job
    result = []
    events = []
    cap = None
    try:
        meta = json.loads((folder / "source.json").read_text(encoding="utf-8"))
        out.mkdir()
        started = time.perf_counter()
        model = None
        device = None
        if settings["yolo"]:
            model = load_model(os.getenv("TRAX_YOLO_WEIGHTS"))
            import torch

            device = "cuda:0" if torch.cuda.is_available() else "cpu"
        references = landmark_references()
        if any(image is None for _, image in references):
            raise ValueError("A landmark reference image could not be decoded.")
        matcher = LandmarkMatcher(references)
        tracker = CrossingTracker(settings["line"])
        sample_fps = settings["fps"]
        period = 1 / sample_fps

        def one(frame, t, capture=None):
            annotated, obs = detect(
                frame, settings["floor"], settings["dark"], model, device=device
            )
            obs["matches"] = matcher.match(frame)
            obs["input_width"], obs["input_height"] = frame.shape[1], frame.shape[0]
            # Discontinuous ESP snapshots do not justify passage tracking.
            if meta["kind"] == "video":
                for event in tracker.update(obs["tiles"], t):
                    event["frame"] = len(result)
                    events.append(event)
            name = f"analysis_{len(result):06d}.jpg"
            ok, encoded = cv2.imencode(
                ".jpg", annotated, [cv2.IMWRITE_JPEG_QUALITY, 87]
            )
            if not ok:
                raise ValueError("Could not encode an annotated frame.")
            (out / name).write_bytes(encoded.tobytes())
            result.append(
                {"time": round(t, 3), "file": name, "capture": capture, **obs}
            )
            with LOCK:
                JOBS[job]["frames"] = len(result)

        if meta["kind"] == "camera":
            for f in meta["frames"]:
                path = folder / f["file"]
                frame = (
                    cv2.imdecode(
                        np.frombuffer(path.read_bytes(), dtype=np.uint8),
                        cv2.IMREAD_COLOR,
                    )
                    if path.is_file()
                    else None
                )
                if frame is not None:
                    one(frame, f["time"], f)
                else:
                    meta.setdefault("misses", []).append(
                        {
                            "time": f["time"],
                            "reason": "Stored JPEG missing or undecodable",
                        }
                    )
        else:
            cap = cv2.VideoCapture(str(folder / meta["file"]))
            if not cap.isOpened():
                raise ValueError("Video could not be decoded. Try an MP4 (H.264) file.")
            fps = cap.get(cv2.CAP_PROP_FPS)
            if not np.isfinite(fps) or fps <= 0:
                raise ValueError(
                    "Video FPS unavailable; convert to a constant-frame-rate MP4."
                )
            next_t = 0.0
            n = 0
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                t = n / fps
                n += 1
                if t > MAX_RECORD:
                    raise ValueError("Video exceeds 15-minute limit. Trim it first.")
                if t + 1e-6 >= next_t:
                    one(frame, t)
                    next_t = t + period - 0.000001
        if not result:
            raise ValueError("No decodable frames found.")
        write_json(
            out / "result.json",
            {
                "source": source,
                "kind": meta["kind"],
                "source_name": meta["name"],
                "settings": settings,
                "frames": result,
                "events": events,
                "misses": meta.get("misses", []),
                "device": device,
                "duration": meta.get("duration"),
                "analysis_seconds": round(time.perf_counter() - started, 3),
                "time_basis": "Elapsed capture time"
                if meta["kind"] == "camera"
                else "Frame index / reported FPS; assumes constant frame rate",
                "note": "Review tile, red region, landmark match and crossing candidates before using them as route evidence.",
            },
        )
        with LOCK:
            JOBS[job]["state"] = "done"
    except Exception as e:
        with LOCK:
            JOBS[job].update(state="error", error=str(e))
    finally:
        if cap is not None:
            cap.release()


class Handler(BaseHTTPRequestHandler):
    def local_host(self):
        port = self.server.server_port
        return self.headers.get("Host", "") in (
            f"127.0.0.1:{port}",
            f"localhost:{port}",
        )

    def reply(self, obj, status=200):
        b = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def file(self, p, content_type=None, download_name=None):
        if not p.is_file():
            return self.reply({"error": "File not found"}, 404)
        self.send_response(200)
        self.send_header(
            "Content-Type",
            content_type
            or mimetypes.guess_type(str(p))[0]
            or "application/octet-stream",
        )
        self.send_header("Content-Length", str(p.stat().st_size))
        self.send_header("Cache-Control", "no-store")
        if download_name:
            self.send_header(
                "Content-Disposition", f'attachment; filename="{download_name}"'
            )
        self.end_headers()
        with p.open("rb") as f:
            shutil.copyfileobj(f, self.wfile)

    def body(self):
        n = int(self.headers.get("Content-Length", "0"))
        if not 0 < n < 65536:
            raise ValueError("Invalid JSON length")
        return json.loads(self.rfile.read(n))

    def do_GET(self):
        try:
            if not self.local_host():
                return self.reply({"error": "Use the loopback dashboard address"}, 403)
            p = urlparse(self.path).path
            if p == "/":
                return self.file(STATIC / "index.html")
            if p in ("/app.js", "/style.css"):
                return self.file(STATIC / p[1:])
            if p == "/api/sources":
                return self.reply(sources())
            if p == "/api/config":
                weights = os.getenv("TRAX_YOLO_WEIGHTS")
                return self.reply(
                    {
                        "yolo": bool(
                            weights
                            and Path(weights).is_file()
                            and find_spec("ultralytics")
                        ),
                        "max_record": MAX_RECORD,
                    }
                )
            if p == "/api/record/status":
                with LOCK:
                    d = (
                        {k: v for k, v in RECORD.items() if k != "stop"}
                        if RECORD
                        else {"state": "idle"}
                    )
                return self.reply(d)
            if p.startswith("/api/jobs/"):
                job = safe_id(p.split("/")[-1])
                return self.reply(
                    JOBS.get(
                        job,
                        {"state": "done"}
                        if (DATA / job / "result.json").exists()
                        else {"state": "unknown"},
                    )
                )
            if p.startswith("/media/"):
                _, _, i, name = p.split("/")
                i = safe_id(i)
                if name in ("video", "snapshots.mp4"):
                    folder = DATA / i
                    info = folder / "source.json"
                    meta = (
                        json.loads(info.read_text(encoding="utf-8"))
                        if info.is_file()
                        else {}
                    )
                    if name == "snapshots.mp4":
                        if meta.get("kind") != "camera" or not meta.get("frames"):
                            return self.reply(
                                {"error": "No saved snapshots to export"}, 404
                            )
                        output = export_snapshot_video(folder, meta)
                        return self.file(
                            output,
                            "video/mp4",
                            download_name=f"TRAX-{i[:8]}-snapshots.mp4",
                        )
                    file = meta.get("file")
                    if meta.get("kind") != "video" or file not in {
                        f"input{ext}" for ext in VIDEO_SUFFIXES
                    }:
                        return self.reply({"error": "Video not found"}, 404)
                    return self.file(
                        folder / file, download_name=f"TRAX-{i[:8]}{Path(file).suffix}"
                    )
                if not re.fullmatch(
                    r"(frame_\d{6}\.jpg|analysis_\d{6}\.jpg|result\.json|source\.json)",
                    name,
                ):
                    raise ValueError("Invalid media path")
                return self.file(DATA / i / name)
            return self.reply({"error": "Unknown endpoint"}, 404)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            self.reply({"error": str(e)}, 400)

    def do_POST(self):
        global RECORD
        try:
            if not self.local_host():
                return self.reply({"error": "Use the loopback dashboard address"}, 403)
            p = urlparse(self.path).path
            # Browser requests must originate from this local dashboard (prevents cross-site writes).
            origin = self.headers.get("Origin")
            host = self.headers.get("Host", "")
            if origin and origin != f"http://{host}":
                return self.reply({"error": "Invalid origin"}, 403)
            if p == "/api/controller":
                ip = resolve_trax_ip(self.body()["host"])
                return self.reply({"url": f"http://{ip}/"})
            if p == "/api/upload":
                n = int(self.headers.get("Content-Length", "0"))
                if not 0 < n <= MAX_UPLOAD:
                    raise ValueError("Upload must be 1 byte to 512 MB.")
                name = Path(unquote(self.headers.get("X-Filename", "video.mp4"))).name
                suffix = Path(name).suffix.lower()
                if suffix not in VIDEO_SUFFIXES:
                    raise ValueError("Unsupported video extension.")
                i = uuid.uuid4().hex
                folder = DATA / i
                folder.mkdir()
                file = "input" + suffix
                try:
                    with (folder / file).open("wb") as f:
                        remaining = n
                        while remaining:
                            chunk = self.rfile.read(min(1024 * 1024, remaining))
                            if not chunk:
                                raise ValueError("Upload interrupted")
                            f.write(chunk)
                            remaining -= len(chunk)
                    cap = cv2.VideoCapture(str(folder / file))
                    ok = cap.isOpened()
                    fps = cap.get(cv2.CAP_PROP_FPS)
                    count = cap.get(cv2.CAP_PROP_FRAME_COUNT)
                    cap.release()
                    if not ok:
                        raise ValueError("Video cannot be decoded. Try MP4 (H.264).")
                    duration = (
                        count / fps
                        if fps > 0 and np.isfinite(count) and count > 0
                        else None
                    )
                    if duration is not None and duration > MAX_RECORD:
                        raise ValueError("Trim video to 15 minutes.")
                    write_json(
                        folder / "source.json",
                        {
                            "kind": "video",
                            "name": name,
                            "file": file,
                            "duration": duration,
                        },
                    )
                except Exception:
                    shutil.rmtree(folder, ignore_errors=True)
                    raise
                return self.reply({"id": i})
            if p == "/api/record/start":
                d = self.body()
                url = f"http://{resolve_trax_ip(d['host'])}:81/frame.jpg"
                period = max(1.0, min(5.0, float(d.get("period", 1.2))))
                with LOCK:
                    if RECORD and RECORD["state"] in ("recording", "stopping"):
                        raise ValueError("Already recording")
                    i = uuid.uuid4().hex
                    (DATA / i).mkdir()
                    RECORD = {
                        "id": i,
                        "state": "recording",
                        "frames": 0,
                        "misses": 0,
                        "elapsed": 0,
                        "message": "Connecting",
                        "latest": None,
                        "stop": threading.Event(),
                    }
                    rec = RECORD
                    threading.Thread(
                        target=record_loop, args=(rec, url, period), daemon=True
                    ).start()
                return self.reply({"id": i})
            if p == "/api/record/stop":
                with LOCK:
                    if RECORD and RECORD["state"] == "recording":
                        RECORD["state"] = "stopping"
                        RECORD["stop"].set()
                return self.reply({"ok": True})
            if p == "/api/analyze":
                d = self.body()
                source = safe_id(d["source"])
                meta = DATA / source / "source.json"
                if not meta.exists():
                    raise ValueError("Select a completed recording or uploaded video.")
                settings = {
                    "fps": max(0.5, min(5.0, float(d.get("fps", 3)))),
                    "floor": max(0.25, min(0.8, float(d.get("floor", 0.48)))),
                    "dark": max(20, min(150, int(d.get("dark", 88)))),
                    "line": max(0.55, min(0.92, float(d.get("line", 0.77)))),
                    "yolo": bool(d.get("yolo", False)),
                }
                with LOCK:
                    if any(j["state"] == "running" for j in JOBS.values()):
                        raise ValueError("An analysis is already running")
                    i = uuid.uuid4().hex
                    JOBS[i] = {"state": "running", "frames": 0}
                    threading.Thread(
                        target=analyze, args=(i, source, settings), daemon=True
                    ).start()
                return self.reply({"id": i})
            return self.reply({"error": "Unknown endpoint"}, 404)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            self.reply({"error": str(e)}, 400)


if __name__ == "__main__":
    port = int(os.getenv("TRAX_VISION_PORT", "8765"))
    print(f"TRAX Vision Lab: http://127.0.0.1:{port}/", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
