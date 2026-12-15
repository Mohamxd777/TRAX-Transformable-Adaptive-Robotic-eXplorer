import React, { useState } from 'react';
import {
  ArrowRight,
  Cpu,
  Gamepad2,
  Layers,
  ScanEye,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  GAIT_SPECS,
  GALLERY_PHOTOS,
  PRINT_PLATES,
  PROJECT_META,
} from '../data/traxData';
import type { TabId } from '../App';

interface OverviewTabProps {
  onNavigate: (tab: TabId) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ onNavigate }) => {
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [plateFilter, setPlateFilter] = useState<'ALL' | 'Blue PLA' | 'Yellow PLA' | 'White PLA'>('ALL');

  const activePhoto = GALLERY_PHOTOS[selectedPhotoIdx];
  const visiblePlates =
    plateFilter === 'ALL'
      ? PRINT_PLATES
      : PRINT_PLATES.filter((p) => p.filament === plateFilter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
      {/* Hero Banner */}
      <section className="hero-grid">
        <div className="hero-main">
          <div>
            <h1>TRAX — Transformable Adaptive Robotic eXplorer</h1>
            <p>
              An ESP32-CAM wheeled-legged exploration platform that transforms between compact
              rolling Car mode and wide-stance articulated Crawl gaits. Four mirrored blue-and-yellow
              crab-leg assemblies combine 8 positional joint servos, 4 continuous-rotation wheels,
              3 IR proximity sensors, an MPU6050 IMU, and markerless environmental vision.
            </p>
            <div className="hero-actions">
              <button className="btn btn-yellow" onClick={() => onNavigate('controls')}>
                <Gamepad2 size={17} />
                Open Demo Controls &amp; UI Editor
                <ArrowRight size={16} />
              </button>
              <button className="btn btn-blue" onClick={() => onNavigate('vision')}>
                <ScanEye size={17} />
                Launch Vision Detection Lab
              </button>
              <button className="btn btn-dark" onClick={() => onNavigate('hardware')}>
                <Cpu size={17} />
                Inspect Wiring &amp; Pinout
              </button>
            </div>
          </div>

          <div className="hero-spec-strip">
            <div>
              <div className="spec-cell-label">Actuators</div>
              <div className="spec-cell-value">12 Servos (8J+4W)</div>
            </div>
            <div>
              <div className="spec-cell-label">Controller</div>
              <div className="spec-cell-value">ESP32-CAM + PCA9685</div>
            </div>
            <div>
              <div className="spec-cell-label">Safety Watchdog</div>
              <div className="spec-cell-value">10 ms FreeRTOS</div>
            </div>
            <div>
              <div className="spec-cell-label">Power Supply</div>
              <div className="spec-cell-value">2S 18650 · 5V Buck</div>
            </div>
          </div>
        </div>

        <div className="hero-photo-frame">
          <img src={activePhoto.src} alt={activePhoto.title} />
          <div className="hero-photo-caption">
            <div>
              <strong style={{ color: 'var(--trax-ink)', display: 'block' }}>{activePhoto.title}</strong>
              <span>{activePhoto.caption}</span>
            </div>
            <span className="pill pill-blue">{activePhoto.stance}</span>
          </div>
        </div>
      </section>

      {/* Prototype Photo Strip */}
      <section className="panel" style={{ padding: '1.25rem' }}>
        <div className="section-header" style={{ marginBottom: '0.9rem' }}>
          <div>
            <h2 className="section-title" style={{ fontSize: '1.25rem' }}>
              Physical Prototype Gallery
            </h2>
            <p className="section-lead">
              Click any hardware photograph to inspect the articulated crab-leg geometry, camera
              bracket, and wide-vs-narrow stance transformation.
            </p>
          </div>
          <span className="pill pill-yellow">Real As-Built Prototype</span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))',
            gap: '0.75rem',
          }}
        >
          {GALLERY_PHOTOS.map((photo, idx) => {
            const active = idx === selectedPhotoIdx;
            return (
              <button
                key={photo.src}
                onClick={() => setSelectedPhotoIdx(idx)}
                style={{
                  padding: 0,
                  borderRadius: 10,
                  overflow: 'hidden',
                  border: active ? '3px solid var(--trax-blue)' : '1px solid var(--trax-seam)',
                  background: 'var(--trax-white)',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <img
                  src={photo.src}
                  alt={photo.title}
                  style={{ width: '100%', height: 112, objectFit: 'cover', display: 'block' }}
                />
                <div style={{ padding: '0.45rem 0.6rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--trax-ink)' }}>
                    {photo.title}
                  </div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--trax-ink-muted)' }}>
                    {photo.stance}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Locomotion Modes & Crawl Gait Table */}
      <section className="grid-2">
        <div className="panel" style={{ padding: '1.35rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.75rem' }}>
            <Wrench size={19} color="var(--trax-blue)" />
            <h2 className="section-title" style={{ fontSize: '1.25rem' }}>
              Locomotion &amp; Transformation Modes
            </h2>
          </div>
          <p className="section-lead" style={{ marginBottom: '1rem' }}>
            Each limb combines two positional joint axes (yaw + lift) with one continuous-rotation
            wheel axis, delivering eight articulated joint axes plus four driven wheel axes.
          </p>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mode</th>
                  <th>Actuators &amp; Behavior</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <span className="pill pill-blue">Car</span>
                  </td>
                  <td>
                    12-step transformation establishes stance; 4 wheels roll with ±15° front/rear
                    counter-steering, pivots, and 3 ride heights.
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="pill pill-yellow">Crawl</span>
                  </td>
                  <td>
                    8 positional joints execute cosine lift, swing, plant, and stance trajectories
                    with MPU6050 yaw-drift correction.
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="pill pill-white">Wheels Only</span>
                  </td>
                  <td>
                    Direct calibrated wheel rotation without running the articulated Car sequence.
                  </td>
                </tr>
                <tr>
                  <td>
                    <span className="pill pill-warn">Servo Setup</span>
                  </td>
                  <td>
                    Exclusive diagnostic and calibration workbench with raised wheels and register
                    readback.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel" style={{ padding: '1.35rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.75rem' }}>
            <ShieldCheck size={19} color="var(--trax-blue)" />
            <h2 className="section-title" style={{ fontSize: '1.25rem' }}>
              Crawl Gait Phase Offsets
            </h2>
          </div>
          <p className="section-lead" style={{ marginBottom: '1rem' }}>
            Phase-based gait generation uses slew-limited inputs, differential stride, and 48
            stationary MPU6050 readings at 25 ms intervals for relative yaw calibration.
          </p>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Gait</th>
                  <th>Phase (FR, BR, BL, FL)</th>
                  <th>Swing</th>
                  <th>Profile</th>
                </tr>
              </thead>
              <tbody>
                {GAIT_SPECS.map((g) => (
                  <tr key={g.id}>
                    <td>
                      <strong>{g.name}</strong>
                    </td>
                    <td className="mono">{g.offsets.join(', ')}</td>
                    <td className="mono">{g.swingFraction.toFixed(2)}</td>
                    <td style={{ color: 'var(--trax-ink-muted)' }}>{g.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 7-Plate 3D Fabrication Breakdown */}
      <section className="panel" style={{ padding: '1.35rem' }}>
        <div className="section-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Layers size={19} color="var(--trax-blue)" />
              <h2 className="section-title" style={{ fontSize: '1.25rem' }}>
                3D-Printed Mechanical Architecture (7 PLA Plates)
              </h2>
            </div>
            <p className="section-lead">
              Adapted from {PROJECT_META.mechanicalRef} into an ESP32-CAM platform with custom front
              camera bracket, electronics mounting, and physical power cutoff access.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {(['ALL', 'Blue PLA', 'Yellow PLA', 'White PLA'] as const).map((f) => (
              <button
                key={f}
                className={`btn ${plateFilter === f ? 'btn-blue' : ''}`}
                style={{ padding: '0.38rem 0.72rem', fontSize: '0.8rem' }}
                onClick={() => setPlateFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-3">
          {visiblePlates.map((plate) => {
            const pillClass =
              plate.filament === 'Blue PLA'
                ? 'pill-blue'
                : plate.filament === 'Yellow PLA'
                  ? 'pill-yellow'
                  : 'pill-white';
            return (
              <div
                key={plate.id}
                className="mech-chamfer-sm"
                style={{
                  background: 'var(--trax-chassis)',
                  border: '1px solid var(--trax-seam)',
                  padding: '1rem 1.05rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--trax-blue-deep)' }}>
                    PLATE {plate.id}
                  </span>
                  <span className={`pill ${pillClass}`}>
                    {plate.filament} · {plate.weight}
                  </span>
                </div>
                <h3 style={{ fontSize: '1rem', color: 'var(--trax-ink)' }}>{plate.title}</h3>
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--trax-ink-muted)' }}>
                  {plate.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
