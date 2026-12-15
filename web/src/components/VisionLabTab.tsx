import React, { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Film,
  Home,
  Loader2,
  Play,
  Pause,
  RotateCcw,
  ScanEye,
  Upload,
} from 'lucide-react';
import type * as CocoSsd from '@tensorflow-models/coco-ssd';

interface DetectionItem {
  class: string;
  score: number;
  bbox: [number, number, number, number];
}

interface RoomInference {
  room: string;
  confidence: number;
  matchedObjects: string[];
}

interface TimelineEntry {
  timeSec: number;
  room: string;
  objects: string[];
}

const ROOM_RULES: Array<{ room: string; keywords: string[] }> = [
  {
    room: 'Study / Robotics Lab',
    keywords: ['laptop', 'keyboard', 'mouse', 'tv', 'book', 'cell phone', 'chair', 'backpack'],
  },
  {
    room: 'Living Room / Lounge',
    keywords: ['couch', 'tv', 'potted plant', 'remote', 'vase', 'clock', 'chair'],
  },
  {
    room: 'Kitchen / Pantry',
    keywords: ['refrigerator', 'microwave', 'oven', 'toaster', 'sink', 'bottle', 'cup', 'bowl', 'knife', 'spoon'],
  },
  {
    room: 'Bedroom',
    keywords: ['bed', 'teddy bear', 'clock', 'book', 'handbag'],
  },
  {
    room: 'Dining Area',
    keywords: ['dining table', 'chair', 'cup', 'fork', 'knife', 'bowl', 'wine glass'],
  },
  {
    room: 'Hallway / Indoor Corridor',
    keywords: ['person', 'backpack', 'umbrella', 'handbag', 'suitcase', 'bicycle'],
  },
];

function inferRoomFromDetections(detections: DetectionItem[]): RoomInference {
  if (detections.length === 0) {
    return { room: 'Scanning indoor landmarks...', confidence: 0, matchedObjects: [] };
  }
  const counts = new Map<string, number>();
  for (const d of detections) {
    counts.set(d.class, Math.max(counts.get(d.class) ?? 0, d.score));
  }

  let bestRoom = 'General Indoor Space';
  let bestScore = 0;
  let bestMatched: string[] = [];

  for (const rule of ROOM_RULES) {
    const matched = rule.keywords.filter((kw) => counts.has(kw));
    if (matched.length === 0) continue;
    const scoreSum = matched.reduce((acc, kw) => acc + (counts.get(kw) ?? 0.5), 0);
    const weighted = scoreSum + matched.length * 0.25;
    if (weighted > bestScore) {
      bestScore = weighted;
      bestRoom = rule.room;
      bestMatched = matched;
    }
  }

  const confidence = bestMatched.length > 0 ? Math.min(97, Math.round(54 + bestScore * 18)) : 42;
  return {
    room: bestRoom,
    confidence,
    matchedObjects: bestMatched.length > 0 ? bestMatched : Array.from(counts.keys()).slice(0, 3),
  };
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const SAMPLE_VIDEO_URL = './media/trax-sample.mp4';

export const VisionLabTab: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modelRef = useRef<CocoSsd.ObjectDetection | null>(null);

  const [videoSrc, setVideoSrc] = useState<string>(SAMPLE_VIDEO_URL);
  const [videoName, setVideoName] = useState<string>('TRAX-19a2224e-corridor-scan.mp4 (Sample)');
  const [isCustomVideo, setIsCustomVideo] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const [aiEnabled, setAiEnabled] = useState(true);
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [modelError, setModelError] = useState<string | null>(null);
  const [threshold, setThreshold] = useState(0.45);
  const [detections, setDetections] = useState<DetectionItem[]>([]);
  const [roomInference, setRoomInference] = useState<RoomInference>({
    room: 'Press Play to start live room & object detection',
    confidence: 0,
    matchedObjects: [],
  });
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);

  // Load COCO-SSD in-browser when AI is enabled
  useEffect(() => {
    if (!aiEnabled || modelRef.current) return;
    let cancelled = false;
    const loadModel = async () => {
      try {
        setModelStatus('loading');
        setModelError(null);
        const tf = await import('@tensorflow/tfjs');
        await tf.ready();
        const coco = await import('@tensorflow-models/coco-ssd');
        const loaded = await coco.load({ base: 'lite_mobilenet_v2' });
        if (!cancelled) {
          modelRef.current = loaded;
          setModelStatus('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setModelStatus('error');
          setModelError(
            err instanceof Error
              ? err.message
              : 'Could not initialize browser AI model (check network or WebGL support).'
          );
        }
      }
    };
    loadModel();
    return () => {
      cancelled = true;
    };
  }, [aiEnabled]);

  // Real-time detection loop on video frames
  useEffect(() => {
    let rafId = 0;
    let lastInferMs = 0;
    let lastTimelineMs = 0;
    let active = true;

    const clearCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    const drawBoxes = (items: DetectionItem[], vw: number, vh: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw;
        canvas.height = vh;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, vw, vh);

      for (const item of items) {
        const [x, y, w, h] = item.bbox;
        // Blue box with Yellow corner accents matching TRAX chassis
        ctx.strokeStyle = '#1450e8';
        ctx.lineWidth = Math.max(2, vw * 0.0035);
        ctx.strokeRect(x, y, w, h);

        // Corner brackets in Safety Yellow
        const cLen = Math.min(18, w * 0.25, h * 0.25);
        ctx.strokeStyle = '#f5c400';
        ctx.lineWidth = Math.max(3, vw * 0.005);
        ctx.beginPath();
        // top-left
        ctx.moveTo(x, y + cLen);
        ctx.lineTo(x, y);
        ctx.lineTo(x + cLen, y);
        // top-right
        ctx.moveTo(x + w - cLen, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w, y + cLen);
        // bottom-left
        ctx.moveTo(x, y + h - cLen);
        ctx.lineTo(x, y + h);
        ctx.lineTo(x + cLen, y + h);
        // bottom-right
        ctx.moveTo(x + w - cLen, y + h);
        ctx.lineTo(x + w, y + h);
        ctx.lineTo(x + w, y + h - cLen);
        ctx.stroke();

        // Label badge
        const label = `${item.class.toUpperCase()} ${Math.round(item.score * 100)}%`;
        const fontSize = Math.max(12, Math.round(vw * 0.018));
        ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
        const textW = ctx.measureText(label).width;
        const padX = 6;
        const boxH = fontSize + 8;
        const labelY = y > boxH + 4 ? y - boxH - 2 : y + 4;

        ctx.fillStyle = '#0c1424';
        ctx.fillRect(x, labelY, textW + padX * 2, boxH);
        ctx.fillStyle = '#f5c400';
        ctx.fillText(label, x + padX, labelY + fontSize + 1);
      }
    };

    const loop = async (now: number) => {
      if (!active) return;
      const video = videoRef.current;
      const model = modelRef.current;

      if (!aiEnabled) {
        clearCanvas();
        return;
      }

      if (
        video &&
        model &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        !video.paused &&
        !video.ended &&
        now - lastInferMs >= 160
      ) {
        lastInferMs = now;
        try {
          const preds = await model.detect(video, 12, threshold);
          if (!active) return;
          const mapped: DetectionItem[] = preds.map((p) => ({
            class: p.class,
            score: p.score,
            bbox: p.bbox,
          }));
          setDetections(mapped);
          drawBoxes(mapped, video.videoWidth, video.videoHeight);

          const inferred = inferRoomFromDetections(mapped);
          setRoomInference(inferred);

          if (mapped.length > 0 && now - lastTimelineMs >= 2000) {
            lastTimelineMs = now;
            const uniqueObjs = Array.from(new Set(mapped.map((m) => m.class)));
            setTimeline((prev) => [
              { timeSec: video.currentTime, room: inferred.room, objects: uniqueObjs },
              ...prev.slice(0, 14),
            ]);
          }
        } catch {
          // ignore transient frame errors during seek
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
    };
  }, [aiEnabled, threshold, modelStatus]);

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setModelError('Please upload a valid video file (MP4, WebM, or MOV).');
      return;
    }
    if (isCustomVideo && videoSrc.startsWith('blob:')) {
      URL.revokeObjectURL(videoSrc);
    }
    const url = URL.createObjectURL(file);
    setVideoSrc(url);
    setVideoName(file.name);
    setIsCustomVideo(true);
    setDetections([]);
    setTimeline([]);
    setModelError(null);
  };

  const resetToSample = () => {
    if (isCustomVideo && videoSrc.startsWith('blob:')) {
      URL.revokeObjectURL(videoSrc);
    }
    setVideoSrc(SAMPLE_VIDEO_URL);
    setVideoName('TRAX-19a2224e-corridor-scan.mp4 (Sample)');
    setIsCustomVideo(false);
    setDetections([]);
    setTimeline([]);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <div className="section-header">
        <div>
          <h1 className="section-title">Object &amp; Room Detection Video Demo Lab</h1>
          <p className="section-lead">
            Upload any room or object detection video (or run the pre-loaded TRAX capture) to test
            real-time 100% in-browser AI object bounding boxes and markerless indoor room
            classification—zero backend required.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`pill ${modelStatus === 'ready' ? 'pill-pass' : modelStatus === 'loading' ? 'pill-yellow' : 'pill-blue'}`}>
            {modelStatus === 'loading' && <Loader2 size={13} />}
            {modelStatus === 'ready'
              ? 'Browser AI Ready (COCO-SSD)'
              : modelStatus === 'loading'
                ? 'Loading In-Browser AI...'
                : modelStatus === 'error'
                  ? 'Playback-Only Mode'
                  : 'AI Standby'}
          </span>
        </div>
      </div>

      {/* Drag & Drop Upload Bar */}
      <div
        className={`dropzone ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          style={{ display: 'none' }}
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 9,
              background: 'var(--trax-blue)',
              color: 'var(--trax-yellow)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            <Upload size={20} />
          </div>
          <div>
            <strong style={{ display: 'block', color: 'var(--trax-ink)', fontSize: '0.94rem' }}>
              Upload Object or Room Detection Video (MP4, WebM, MOV)
            </strong>
            <span style={{ fontSize: '0.82rem', color: 'var(--trax-ink-muted)' }}>
              Drag &amp; drop a video file here or click to browse. Video stays 100% local in your browser.
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }} onClick={(e) => e.stopPropagation()}>
          <button className="btn btn-blue" onClick={() => fileInputRef.current?.click()}>
            <Film size={15} />
            Choose Video
          </button>
          {isCustomVideo && (
            <button className="btn btn-yellow" onClick={resetToSample}>
              <RotateCcw size={15} />
              Load TRAX Sample
            </button>
          )}
        </div>
      </div>

      {modelError && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: 8,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: '0.85rem',
          }}
        >
          {modelError}
        </div>
      )}

      {/* Main Vision Stage + Telemetry Sidebar */}
      <div className="vision-layout">
        <div className="panel-dark" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ScanEye size={18} color="var(--trax-yellow)" />
              <strong className="mono" style={{ fontSize: '0.84rem' }}>{videoName}</strong>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
              <button className="btn btn-yellow" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={togglePlay}>
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                className={`btn ${aiEnabled ? 'btn-blue' : 'btn-dark'}`}
                style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                onClick={() => setAiEnabled((v) => !v)}
              >
                <Cpu size={14} />
                {aiEnabled ? 'AI Overlay: ON' : 'AI Overlay: OFF'}
              </button>
            </div>
          </div>

          <div className="video-stage">
            <video
              ref={videoRef}
              src={videoSrc}
              controls
              playsInline
              loop
              crossOrigin="anonymous"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
            />
            <canvas ref={canvasRef} />
          </div>

          {/* Confidence Slider */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.82rem', flex: 1 }}>
              <span>Detection Confidence Threshold:</span>
              <input
                type="range"
                min={0.2}
                max={0.85}
                step={0.05}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="slider-input"
                style={{ maxWidth: 220 }}
              />
              <span className="mono" style={{ color: 'var(--trax-yellow)', fontWeight: 700 }}>
                {Math.round(threshold * 100)}%
              </span>
            </label>
            <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--trax-console-muted)' }}>
              {detections.length} objects in current frame
            </span>
          </div>
        </div>

        {/* Right Column: Room Inference + Live Objects + Timeline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Inferred Room / Landmark Card */}
          <div className="panel" style={{ padding: '1.1rem', border: '2px solid var(--trax-blue)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Home size={18} color="var(--trax-blue)" />
                <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1rem' }}>
                  Room / Landmark Estimate
                </strong>
              </div>
              {roomInference.confidence > 0 && (
                <span className="pill pill-yellow mono">{roomInference.confidence}%</span>
              )}
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--trax-blue-deep)', marginBottom: '0.45rem' }}>
              {roomInference.room}
            </div>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {roomInference.matchedObjects.length > 0 ? (
                roomInference.matchedObjects.map((obj) => (
                  <span key={obj} className="pill pill-blue mono">
                    {obj}
                  </span>
                ))
              ) : (
                <span style={{ fontSize: '0.8rem', color: 'var(--trax-ink-muted)' }}>
                  Play the video to classify objects and infer room identity.
                </span>
              )}
            </div>
          </div>

          {/* Active Frame Detections */}
          <div className="panel" style={{ padding: '1.1rem' }}>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.98rem', display: 'block', marginBottom: '0.6rem' }}>
              Live Frame Objects ({detections.length})
            </strong>
            {detections.length === 0 ? (
              <div style={{ fontSize: '0.83rem', color: 'var(--trax-ink-muted)' }}>
                No objects above {Math.round(threshold * 100)}% confidence yet. Press Play or lower the threshold.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {detections.map((d, i) => (
                  <div
                    key={`${d.class}-${i}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.4rem 0.6rem',
                      borderRadius: 7,
                      background: 'var(--trax-chassis)',
                      border: '1px solid var(--trax-seam)',
                      fontSize: '0.82rem',
                    }}
                  >
                    <strong style={{ textTransform: 'capitalize' }}>{d.class}</strong>
                    <span className="mono" style={{ color: 'var(--trax-blue-deep)', fontWeight: 700 }}>
                      {Math.round(d.score * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Detection Timeline Log */}
          <div className="panel" style={{ padding: '1.1rem' }}>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.98rem', display: 'block', marginBottom: '0.6rem' }}>
              Room &amp; Landmark Event Timeline
            </strong>
            {timeline.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--trax-ink-muted)' }}>
                Timestamped room and object recognition events appear here as the video plays.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: 210, overflowY: 'auto' }}>
                {timeline.map((t, idx) => (
                  <div
                    key={idx}
                    style={{
                      fontSize: '0.79rem',
                      padding: '0.45rem 0.6rem',
                      borderRadius: 7,
                      background: 'var(--trax-chassis)',
                      border: '1px solid var(--trax-seam)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.15rem' }}>
                      <strong style={{ color: 'var(--trax-blue-deep)' }}>{t.room}</strong>
                      <span className="mono" style={{ color: 'var(--trax-ink-muted)' }}>
                        {formatTime(t.timeSec)}
                      </span>
                    </div>
                    <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--trax-ink-muted)' }}>
                      {t.objects.join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
