"use strict";
const $ = (id) => document.getElementById(id);
let sources = [],
  job = null,
  result = null,
  index = 0,
  marks = [],
  timer = null,
  recorder = null,
  stream = null,
  recorded = [],
  webTimeout = null,
  videoBlobUrl = null,
  lastRecId = null;
let recPollBusy = false;
async function api(path, options = {}) {
  const r = await fetch(path, options);
  const d = await r.json();
  if (!r.ok) throw Error(d.error || "Request failed");
  return d;
}
const post = (path, data = {}) =>
  api(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
function msg(id, text) {
  $(id).textContent = text;
}
async function refresh(preferred) {
  sources = await api("/api/sources");
  const old = preferred || $("source").value;
  $("source").replaceChildren(new Option("Choose recording / video", ""));
  for (const s of sources)
    $("source").add(
      new Option(s.name + " · " + s.kind + " · " + s.id.slice(0, 6), s.id),
    );
  if (sources.some((s) => s.id === old)) $("source").value = old;
  else if (sources.length) $("source").value = sources[0].id;
  sourceInfo();
}
function sourceInfo() {
  const s = sources.find((s) => s.id === $("source").value);
  const download = $("sourceDownload");
  const isVideo = s?.kind === "video";
  const hasSnapshots = s?.kind === "camera" && s.frames > 0;
  download.hidden = !isVideo && !hasSnapshots;
  if (isVideo || hasSnapshots) {
    download.href = `/media/${s.id}/${isVideo ? "video" : "snapshots.mp4"}`;
    download.textContent = isVideo
      ? "Download selected video"
      : "Download snapshot video";
  }
  msg(
    "sourceInfo",
    s
      ? `${s.kind === "camera" ? "ESP32 snapshots" : "Video file"} · ${s.duration == null ? "Duration unknown" : s.duration.toFixed(1) + " s"}${s.kind === "camera" ? ` · ${s.frames} images · ${s.misses} unavailable requests` : ""}`
      : "Record or upload a video first.",
  );
}
$("refresh").onclick = () =>
  refresh().catch((e) => msg("sourceInfo", e.message));
$("source").onchange = sourceInfo;
$("driveOpen").onclick = async () => {
  const button = $("driveOpen");
  const address = $("host").value.trim();
  button.disabled = true;
  try {
    const { url } = await post("/api/controller", { host: address });
    const frame = $("driveFrame");
    if (frame.getAttribute("src") !== url) frame.src = url;
    frame.hidden = false;
    const external = $("driveExternal");
    external.href = url;
    external.hidden = false;
    localStorage.setItem("trax.cameraHost", address);
    msg(
      "driveStatus",
      `Controller address ${new URL(url).hostname}. If the panel stays blank, open it in a new tab.`,
    );
  } catch (e) {
    msg("driveStatus", e.message);
  } finally {
    button.disabled = false;
  }
};
$("record").onclick = async () => {
  try {
    $("record").disabled = true;
    await post("/api/record/start", {
      host: $("host").value,
      period: Number($("period").value),
    });
    localStorage.setItem("trax.cameraHost", $("host").value);
    await pollRecord();
  } catch (e) {
    msg("recordStatus", e.message);
    $("record").disabled = false;
  }
};
$("stop").onclick = async () => {
  try {
    await post("/api/record/stop");
    await pollRecord();
  } catch (e) {
    msg("recordStatus", e.message);
  }
};
async function pollRecord() {
  if (recPollBusy) return;
  recPollBusy = true;
  try {
    const r = await api("/api/record/status");
    const active = ["recording", "stopping"].includes(r.state);
    $("record").disabled = active;
    $("stop").disabled = r.state !== "recording";
    const download = $("snapshotDownload");
    download.hidden = r.state !== "done" || r.frames === 0;
    if (!download.hidden) download.href = `/media/${r.id}/snapshots.mp4`;
    if (r.state === "idle") return;
    msg(
      "recordStatus",
      `${r.state.toUpperCase()} · ${Math.round(r.elapsed)}s · ${r.frames} frames · ${r.misses} unavailable · ${r.message}`,
    );
    if (r.latest) {
      const url = `/media/${r.id}/${r.latest}`;
      if ($("camera").getAttribute("src") !== url) $("camera").src = url;
      $("camera").hidden = false;
      $("cameraEmpty").hidden = true;
    } else {
      $("camera").removeAttribute("src");
      $("camera").hidden = true;
      $("cameraEmpty").hidden = false;
    }
    if (r.state === "done" && lastRecId !== r.id) {
      lastRecId = r.id;
      await refresh(r.id);
    }
  } catch (e) {
    msg("recordStatus", e.message);
  } finally {
    recPollBusy = false;
  }
}
async function upload(file) {
  if (!file) return;
  $("upload").disabled = true;
  msg("uploadStatus", "Saving video locally…");
  try {
    const s = await api("/api/upload", {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Filename": encodeURIComponent(file.name),
      },
      body: file,
    });
    await refresh(s.id);
    msg("uploadStatus", "Saved. Select Analyze to process real frames.");
    return s.id;
  } catch (e) {
    msg("uploadStatus", e.message);
  } finally {
    $("upload").disabled = false;
    $("upload").value = "";
  }
}
$("upload").onchange = () => upload($("upload").files[0]);
async function refreshVideoInputs() {
  const select = $("videoInput");
  const selected = select.value;
  const devices = await navigator.mediaDevices.enumerateDevices();
  select.replaceChildren(new Option("Default camera", ""));
  for (const device of devices.filter(
    (item) => item.kind === "videoinput" && item.deviceId,
  )) {
    select.add(
      new Option(
        device.label || `Camera ${select.options.length}`,
        device.deviceId,
      ),
    );
  }
  if (Array.from(select.options).some((option) => option.value === selected))
    select.value = selected;
}
if (navigator.mediaDevices?.enumerateDevices) {
  const refresh = () => refreshVideoInputs().catch(() => {});
  navigator.mediaDevices.addEventListener("devicechange", refresh);
  refresh();
}
$("webStart").onclick = async () => {
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      throw Error(
        "Device camera recording unavailable in this browser. Upload a phone video instead.",
      );
    $("webStart").disabled = true;
    $("videoInput").disabled = true;
    const deviceId = $("videoInput").value;
    stream = await navigator.mediaDevices.getUserMedia({
      video: deviceId
        ? { deviceId: { exact: deviceId } }
        : { facingMode: { ideal: "environment" } },
      audio: false,
    });
    $("webcam").srcObject = stream;
    $("webcam").hidden = false;
    $("webcamEmpty").hidden = true;
    $("webcam")
      .play()
      .catch(() => {});
    recorded = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => {
      if (e.data.size) recorded.push(e.data);
    };
    recorder.onstop = async () => {
      clearTimeout(webTimeout);
      const type = recorder.mimeType || "video/webm";
      const ext = type.includes("mp4") ? "mp4" : "webm";
      const file = new File(recorded, `device-camera-${Date.now()}.${ext}`, {
        type,
      });
      stream.getTracks().forEach((t) => t.stop());
      $("webcam").srcObject = null;
      $("webcam").hidden = true;
      $("webcamEmpty").hidden = false;
      $("webStop").disabled = true;
      recorded = [];
      if (file.size) {
        const download = $("webDownload");
        if (videoBlobUrl) URL.revokeObjectURL(videoBlobUrl);
        videoBlobUrl = URL.createObjectURL(file);
        download.href = videoBlobUrl;
        download.download = file.name;
        download.hidden = false;
        msg("videoStatus", "Recording finished. Saving to Vision Lab…");
        const sourceId = await upload(file);
        if (sourceId) {
          download.href = `/media/${sourceId}/video`;
          download.download = "";
          msg("videoStatus", "Video saved and ready to download or analyze.");
        } else {
          msg("videoStatus", "Use Download this video to keep the clip.");
        }
      } else {
        msg(
          "videoStatus",
          "The camera delivered no video. Check the preview and try again.",
        );
      }
      $("webStart").disabled = false;
      $("videoInput").disabled = false;
      $("upload").disabled = false;
      refreshVideoInputs().catch(() => {});
    };
    recorder.start(1000);
    $("webStop").disabled = false;
    $("upload").disabled = true;
    msg("videoStatus", "Recording video…");
    webTimeout = setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, 900000);
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop());
    $("webcam").srcObject = null;
    $("webcam").hidden = true;
    $("webcamEmpty").hidden = false;
    $("webStart").disabled = false;
    $("videoInput").disabled = false;
    msg(
      "videoStatus",
      e.name === "NotAllowedError"
        ? "Allow camera access in your browser, then click Start video again."
        : e.message,
    );
  }
};
$("webStop").onclick = () => {
  if (recorder?.state === "recording") recorder.stop();
};
$("analyze").onclick = async () => {
  if (!$("source").value) {
    msg("analysisStatus", "Choose a saved source first.");
    return;
  }
  try {
    pause();
    result = null;
    marks = [];
    index = 0;
    for (const id of [
      "play",
      "prev",
      "next",
      "mark",
      "clear",
      "export",
      "seek",
      "accept",
    ])
      $(id).disabled = true;
    $("analysisImage").hidden = true;
    $("analysisEmpty").hidden = false;
    msg("mode", "ANALYZING");
    renderMap();
    $("analyze").disabled = true;
    msg("analysisStatus", "Starting analysis…");
    const d = await post("/api/analyze", {
      source: $("source").value,
      fps: Number($("fps").value),
      floor: Number($("floor").value),
      dark: Number($("dark").value),
      line: Number($("line").value),
      yolo: $("yolo").checked,
    });
    job = d.id;
    await pollJob();
  } catch (e) {
    msg("analysisStatus", e.message);
    $("analyze").disabled = false;
  }
};
async function pollJob() {
  try {
    const j = await api("/api/jobs/" + job);
    if (j.state === "running") {
      msg("analysisStatus", `Analyzing · ${j.frames} sampled frames processed`);
      setTimeout(pollJob, 650);
      return;
    }
    if (j.state !== "done") throw Error(j.error || "Analysis unavailable");
    result = await api(`/media/${job}/result.json`);
    marks = [];
    index = 0;
    $("seek").max = result.frames.length - 1;
    $("seek").disabled = false;
    for (const id of ["play", "prev", "next", "mark", "clear", "export"])
      $(id).disabled = false;
    msg(
      "analysisStatus",
      `Complete · ${result.frames.length} sampled frames · ${result.events.length} candidate crossings · ${result.misses.length} unavailable frames · ${result.analysis_seconds.toFixed(1)} s processing`,
    );
    msg(
      "mode",
      `${result.settings.yolo ? `AI REPLAY (${result.device})` : "OPENCV REPLAY"} · ${result.kind === "camera" ? "RECORDED TRAX SNAPSHOTS" : "PRERECORDED VIDEO"}`,
    );
    renderEvents();
    render();
  } catch (e) {
    msg("analysisStatus", e.message);
  } finally {
    if (!$("analysisStatus").textContent.startsWith("Analyzing"))
      $("analyze").disabled = false;
  }
}
function renderEvents() {
  const box = $("events");
  box.replaceChildren();
  if (!result.events.length) {
    box.textContent =
      result.kind === "camera"
        ? "Crossing tracking disabled for discontinuous snapshots. Mark checkpoints manually."
        : "No crossing candidates. Review frames and add manual anchors.";
    return;
  }
  for (const e of result.events) {
    const b = document.createElement("button");
    b.className = "secondary";
    b.textContent = `${e.time.toFixed(2)}s · track ${e.track} · review`;
    b.onclick = () => {
      pause();
      index = e.frame;
      render();
    };
    box.append(b);
  }
}
function currentMark() {
  return marks
    .filter((m) => m.frame <= index)
    .sort((a, b) => a.frame - b.frame)
    .at(-1);
}
function drawRoute(container, checkpoint) {
  container.replaceChildren();
  for (let n = 1; n <= 11; n++) {
    const d = document.createElement("div");
    d.className = "node" + (checkpoint === n ? " active" : "");
    const label = document.createElement("span");
    d.append(label, document.createTextNode("T" + String(n).padStart(2, "0")));
    d.title =
      n === 1
        ? "Room 405 starting checkpoint"
        : n === 11
          ? "Final checkpoint; room not surveyed"
          : "Room association unregistered";
    container.append(d);
  }
}
function renderMap() {
  const mark = currentMark();
  drawRoute($("map"), mark?.checkpoint);
  msg(
    "position",
    mark
      ? `T${String(mark.checkpoint).padStart(2, "0")}${mark.checkpoint === 1 ? " · Room 405" : ""}`
      : "Unknown",
  );
  msg(
    "positionBasis",
    mark
      ? mark.frame === index
        ? "REVIEWED AT FRAME"
        : "LAST REVIEWED"
      : "NO ANCHOR",
  );
  $("accept").disabled =
    !result ||
    !result.events.some((e) => e.frame === index) ||
    !marks.some((m) => m.frame < index) ||
    marks.some((m) => m.frame === index);
  $("marks").replaceChildren();
  for (const m of marks.slice().sort((a, b) => a.frame - b.frame)) {
    const b = document.createElement("button");
    b.className = "secondary";
    b.textContent = `${result.frames[m.frame].time.toFixed(2)}s · T${String(m.checkpoint).padStart(2, "0")} · ${m.basis}${m.note ? ` · ${m.note}` : ""}`;
    b.onclick = () => {
      pause();
      index = m.frame;
      render();
    };
    $("marks").append(b);
  }
}
function render() {
  if (!result) return;
  const f = result.frames[index];
  $("seek").value = index;
  $("analysisImage").src = `/media/${job}/${f.file}`;
  $("analysisImage").hidden = false;
  $("analysisEmpty").hidden = true;
  msg(
    "time",
    f.time.toFixed(2) + " s · " + (index + 1) + " / " + result.frames.length,
  );
  msg("tiles", f.tiles.length);
  msg("objects", result.settings.yolo ? f.objects.length : "Off");
  msg("red", f.landmarks.length);
  const gap = index ? f.time - result.frames[index - 1].time : 0;
  msg(
    "frameInfo",
    `Source ${f.input_width} × ${f.input_height} · analysis ${f.width} × ${f.height}${f.capture?.jpeg_bytes ? ` · ${f.capture.jpeg_bytes} JPEG bytes · ${f.capture.request_ms} ms` : ""}${result.kind === "camera" && gap > 2 ? " · " + gap.toFixed(1) + "s capture gap" : ""}`,
  );
  const text = [
    ...f.tiles.map(
      (t, i) =>
        `Tile candidate ${i + 1} · center (${t.center.map((n) => n.toFixed(2)).join(", ")})`,
    ),
    ...f.landmarks.map((o) => o.label),
    ...f.matches.map(
      (o) =>
        `Reference match candidate · ${o.label} · ${o.inliers} consistent features`,
    ),
    ...f.objects.map(
      (o) => `${o.label} · detector score ${o.confidence.toFixed(2)}`,
    ),
  ];
  msg(
    "evidence",
    text.length ? text.join("\n") : "No candidates in this frame.",
  );
  $("evidence").style.whiteSpace = "pre-line";
  renderMap();
}
function pause() {
  clearTimeout(timer);
  timer = null;
  msg("play", "Play");
}
function step() {
  if (index >= result.frames.length - 1) {
    pause();
    return;
  }
  const delta = result.frames[index + 1].time - result.frames[index].time;
  timer = setTimeout(
    () => {
      index++;
      render();
      step();
    },
    Math.max(60, Math.min(delta * 1000, 3000)),
  );
}
$("play").onclick = () => {
  if (!result) return;
  if (timer) {
    pause();
    return;
  }
  if (index === result.frames.length - 1) {
    index = 0;
    render();
  }
  msg("play", "Pause");
  step();
};
$("seek").oninput = () => {
  pause();
  index = Number($("seek").value);
  render();
};
$("prev").onclick = () => {
  pause();
  index = Math.max(0, index - 1);
  render();
};
$("next").onclick = () => {
  pause();
  index = Math.min(result.frames.length - 1, index + 1);
  render();
};
for (let n = 1; n <= 11; n++)
  $("checkpoint").add(
    new Option(
      "T" + String(n).padStart(2, "0") + (n === 1 ? " · Room 405" : ""),
      n,
    ),
  );
$("mark").onclick = () => {
  if (!result) return;
  pause();
  marks = marks.filter((m) => m.frame !== index);
  marks.push({
    frame: index,
    checkpoint: Number($("checkpoint").value),
    basis: "Manual review",
    note: $("annotation").value.trim(),
  });
  $("annotation").value = "";
  updateCrossingPositions();
  msg(
    "mapStatus",
    "Manual checkpoint annotation saved in this replay. Export to retain it.",
  );
  renderMap();
};
$("accept").onclick = () => {
  const e = result.events.find((e) => e.frame === index);
  const previous = marks
    .filter((m) => m.frame < index)
    .sort((a, b) => a.frame - b.frame)
    .at(-1);
  if (!e || !previous) return;
  const direction = Number($("direction").value);
  const n = previous.checkpoint + direction;
  if (n < 1 || n > 11) {
    msg("mapStatus", "Crossing would exceed route bounds. Review the route.");
    return;
  }
  marks.push({
    frame: index,
    checkpoint: n,
    basis: "User-reviewed crossing",
    track: e.track,
    direction,
    note: $("annotation").value.trim(),
  });
  $("annotation").value = "";
  updateCrossingPositions();
  msg(
    "mapStatus",
    "Crossing accepted manually. Subsequent position is not independently verified.",
  );
  renderMap();
};
function updateCrossingPositions() {
  let checkpoint = 0;
  marks = marks
    .sort((a, b) => a.frame - b.frame)
    .filter((mark) => {
      if (!mark.direction) {
        checkpoint = mark.checkpoint;
        return true;
      }
      const next = checkpoint + mark.direction;
      if (!checkpoint || next < 1 || next > 11) return false;
      mark.checkpoint = next;
      checkpoint = next;
      return true;
    });
}
$("clear").onclick = () => {
  marks = [];
  msg("mapStatus", "Annotations cleared.");
  renderMap();
};
$("export").onclick = () => {
  const payload = {
    ...result,
    reviewed_checkpoints: marks.map((m) => ({
      ...m,
      time: result.frames[m.frame].time,
    })),
    route: { tiles: 11, start: "Room 405", intermediate_rooms: "Unregistered" },
    warning:
      "Recorded evidence and manually reviewed estimates; not live navigation.",
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "TRAX-evidence-" + job.slice(0, 8) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
let simulatedCheckpoint = 1;
function renderSimulation() {
  drawRoute($("simMap"), simulatedCheckpoint);
  $("simBack").disabled = simulatedCheckpoint === 1;
  $("simNext").disabled = simulatedCheckpoint === 11;
  msg(
    "simPosition",
    `Simulated checkpoint T${String(simulatedCheckpoint).padStart(2, "0")}`,
  );
}
$("simBack").onclick = () => {
  simulatedCheckpoint--;
  renderSimulation();
};
$("simNext").onclick = () => {
  simulatedCheckpoint++;
  renderSimulation();
};
renderSimulation();
$("host").value = localStorage.getItem("trax.cameraHost") || "";
renderMap();
refresh().catch((e) => msg("sourceInfo", e.message));
pollRecord();
setInterval(pollRecord, 1100);
api("/api/config")
  .then((d) => {
    $("yolo").disabled = !d.yolo;
    msg(
      "yoloHint",
      d.yolo
        ? "Local model configured. Tick to run actual inference."
        : "Optional: install Ultralytics and set TRAX_YOLO_WEIGHTS to a local .pt model. No model is downloaded automatically.",
    );
  })
  .catch((e) => msg("yoloHint", e.message));
