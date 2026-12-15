# TRAX Vision Lab

Standalone local dashboard for TRAX camera capture and offline perception testing. Based on the public interface of commit `fbc41c3` of TRAX. No firmware changes, motor commands, or remote deployments are performed.

## Windows setup

Use 64-bit Python 3.12. In PowerShell, from the repository root:

```powershell
.\vision-lab\Start.ps1
```

Open `http://127.0.0.1:8765` in the browser. `Start.ps1` installs on first launch and starts offline on subsequent launches. Use `-Install` to refresh dependencies or `-Python <path>` to choose the interpreter when creating the environment. On Linux/macOS, open `vision-lab/` and run `python3 -m venv .venv`, `source .venv/bin/activate`, `pip install -r requirements.txt`, then `python server.py`.

## Record the physical robot

1. Connect the laptop and TRAX to the same network. In **Driving dashboard**, enter the robot address and click **Load TRAX controller**. This loads the controller served by the ESP32. If the browser blocks the embedded panel, use **Open in a new tab**. Use one controller view at a time, and close its camera panel to avoid competing camera requests.
2. Enter TRAX's private IPv4 address (prefer this over `TRAX.local` if mDNS is unavailable). The recorder uses port 81 `/frame.jpg`, no credentials are stored.
3. Start recording with the robot stationary. Use the original controller to move between stops and allow time for several snapshots at each tile. Stop and save the capture. The JPEG sequence stores UTC receipt time, elapsed time, decoded resolution, size, and total request time. Unavailable requests, including the firmware's HTTP 429 pause or rate limit, appear in the recording and exported evidence. Capture is limited to 15 minutes.
4. Select the recording and Analyze. Use the replay to compare camera quality, visibility of tiles and red landmarks. The map requires manual checkpoints for snapshot captures; tile passage cannot be measured through camera gaps.

## Record/upload phone or device footage

Use **Record video while driving** alongside the TRAX controller. Choose a connected video input and click **Start video** before driving. **Stop & save video** stores the clip for analysis. Download the original from the recorder or select the saved source and choose **Download selected video**.

For an onboard ESP32 capture, select the saved snapshot recording and click **Download snapshot video** to create an MP4. The export displays each snapshot on the original timeline and marks intervals where no snapshot was available.

Choose a video input and grant browser camera permission. If a connected camera appears in Windows as a video input, the browser can record it. You can also record a landscape MP4 on a phone and transfer it to the laptop for upload. For route analysis, use 1080p, slow movement, and a low camera angle. MP4 H.264 is the most reliable upload format. Variable-frame-rate videos may have approximate timestamps. Device-recorded WebM decoding depends on the OpenCV build. If needed, convert to MP4. Max upload 512 MB / 15 minutes.

## Analyze and review

- Classical computer vision runs for real: dark, convex floor-tile candidates and red landmark regions, drawn on each sampled frame. Red regions are not necessarily fire equipment. No trained model is required for these two detectors.
- Adjust ROI start, grayscale threshold and crossing line to match camera angle. Uploaded videos use a default 3 samples per second, adjustable up to 5. ESP recordings analyze every actual snapshot. Analysis downsizes images to a maximum dimension of 640 pixels, without upscaling.
- Experimental crossing tracker detects downward image-space movement across a line. This only applies to continuous videos, not robot snapshots. A candidate is not a verified tile passage; camera motion, reflections, occlusion, repeated patterns and missed tiles can all cause errors. Review each event and anchor the first checkpoint manually. Candidate events only change the map after you explicitly accept them.
- T01 is Room 405 near the red fire safety cabinets. Room associations for T02–T11 remain unregistered. Confirm a checkpoint on the chosen frame, or accept an observed crossing using the selected route direction and a prior confirmed anchor. Use the notes field to record corroborating landmarks. Replay displays the last reviewed position.
- For reference matching, save a cropped, textured image per known landmark in `data/landmarks/` as a JPEG or PNG and name it for that landmark. The detector reports geometrically consistent ORB feature matches as candidates. Review them alongside red regions and tile candidates. A reference for a glass door, wooden door, plant, bin, intersection, or brown doormat can be registered after it is observed on site. Matches never assign checkpoint IDs automatically.
- Export evidence JSON to retain your reviewed annotations and detector outputs. Annotations are in browser memory until export. Replay compresses gaps over 3 seconds and displays elapsed capture time. The separate Route simulation steps through hypothetical checkpoints and does not contribute evidence.
- Raw uploaded videos, camera snapshots, missed-request logs and generated annotated JPEGs/JSON stay in `data/`. Close the server before deleting data. The dashboard does not send footage to an external service. It does not blur people in raw or annotated footage; record without bystanders/private information.

## Optional actual AI object detection

Use the vendor's pretrained [YOLO11n detection checkpoint](https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11n.pt). Save it as `vision-lab/models/yolo11n.pt` on Windows or set `TRAX_YOLO_WEIGHTS` to its full path. The model performs inference using its existing weights.

For a reusable Windows CUDA installation, create `$env:USERPROFILE\.trax-vision\cuda` once with your 64-bit Python 3.12 interpreter. Choose a compatible Windows CUDA PyTorch build using the [PyTorch installation selector](https://pytorch.org/get-started/locally/) and install it into that environment. Then, from the repository root:

```powershell
$cudaHome = Join-Path $env:USERPROFILE '.trax-vision\cuda'
$cudaPython = Join-Path $cudaHome 'Scripts\python.exe'
& $cudaPython -m pip install -r .\vision-lab\requirements.txt ultralytics
& $cudaPython -c "import torch; assert torch.cuda.is_available(); print(torch.cuda.get_device_name(0))"
if ($LASTEXITCODE -eq 0) { Set-Content (Join-Path $cudaHome 'ready') 'CUDA available' }
.\vision-lab\Start.ps1
```

Tick the YOLO option before analysis. Replay identifies the inference device. COCO includes potted plants. Use manual observations and reference matching for corridor-specific objects outside its classes, such as doors and cabinets. For CPU inference install `ultralytics` in the project `.venv` instead. The default OpenCV workflow runs without Ultralytics.

## Known limits

The route requires paired, annotated corridor footage for validation. The 320×240 robot camera can miss the floor depending on its mounting angle and obstructions. Camera traffic pauses during driving and transformations. Keep the local dashboard on loopback.

For a paired evaluation, record the same route and direction with TRAX stop-and-scan and phone video. Log verified tile appearances, physical crossings and registered landmarks independently. Compare per-frame false detections and misses, event order, repeated checkpoints, and analysis time per sampled frame. Keep the disarmed stationary HTTP comparison separate from a supervised motor-control heartbeat test. A successful `/api/status` response only measures read-only connectivity.

## Regression tests

```powershell
.\vision-lab\.venv\Scripts\python.exe .\vision-lab\test_vision_lab.py
```
