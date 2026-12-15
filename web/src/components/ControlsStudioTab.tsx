import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Monitor,
  OctagonAlert,
  RotateCcw,
  Sliders,
  Smartphone,
  Wrench,
} from 'lucide-react';
import {
  CrabLegRobotSvg,
  type DirectionCmd,
  type DriveMode,
  type GaitMode,
  type IrState,
} from './CrabLegRobotSvg';

type ControlModuleId =
  | 'driveSetup'
  | 'dpad'
  | 'sliders'
  | 'irSim'
  | 'telemetry';

interface ControlsUiConfig {
  viewport: 'desktop' | 'mobile';
  accent: 'blue-yellow' | 'yellow-high' | 'blue-steel';
  maxSteeringDeg: number;
  irCorrectionDeg: number;
  maxSpeedPct: number;
  moduleOrder: ControlModuleId[];
  visibleModules: Record<ControlModuleId, boolean>;
}

const DEFAULT_UI_CONFIG: ControlsUiConfig = {
  viewport: 'desktop',
  accent: 'blue-yellow',
  maxSteeringDeg: 15,
  irCorrectionDeg: 8,
  maxSpeedPct: 100,
  moduleOrder: ['driveSetup', 'dpad', 'sliders', 'irSim', 'telemetry'],
  visibleModules: {
    driveSetup: true,
    dpad: true,
    sliders: true,
    irSim: true,
    telemetry: true,
  },
};

const MODULE_LABELS: Record<ControlModuleId, string> = {
  driveSetup: 'Drive Mode & Arming',
  dpad: '8-Way Direction D-Pad',
  sliders: 'Speed & Steering Sliders',
  irSim: 'IR Obstacle Simulator',
  telemetry: 'Live Telemetry Readout',
};

const STORAGE_KEY = 'trax-controls-ui-config-v1';

const JOINT_CHANNELS = [
  { ch: 'CH0', label: 'CH0 · Back-Left Yaw (20°–160°)', min: 20, max: 160 },
  { ch: 'CH1', label: 'CH1 · Front-Left Yaw (20°–160°)', min: 20, max: 160 },
  { ch: 'CH2', label: 'CH2 · Front-Right Yaw (20°–160°)', min: 20, max: 160 },
  { ch: 'CH3', label: 'CH3 · Back-Right Yaw (20°–160°)', min: 20, max: 160 },
  { ch: 'CH4', label: 'CH4 · Back-Left Lift (30°–150°)', min: 30, max: 150 },
  { ch: 'CH5', label: 'CH5 · Front-Left Lift (30°–150°)', min: 30, max: 150 },
  { ch: 'CH6', label: 'CH6 · Front-Right Lift (30°–150°)', min: 30, max: 150 },
  { ch: 'CH7', label: 'CH7 · Back-Right Lift (30°–150°)', min: 30, max: 150 },
];

export const ControlsStudioTab: React.FC = () => {
  const [consoleView, setConsoleView] = useState<'controller' | 'calibration'>('controller');
  const [editMode, setEditMode] = useState(false);
  const [uiConfig, setUiConfig] = useState<ControlsUiConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return { ...DEFAULT_UI_CONFIG, ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_UI_CONFIG;
  });

  // Live Robot Simulation State
  const [mode, setMode] = useState<DriveMode>('car');
  const [gait, setGait] = useState<GaitMode>('walk');
  const [rideHeight, setRideHeight] = useState<'low' | 'mid' | 'high'>('mid');
  const [armed, setArmed] = useState(true);
  const [direction, setDirection] = useState<DirectionCmd>('stop');
  const [speed, setSpeed] = useState(65);
  const [steering, setSteering] = useState(0);
  const [ir, setIr] = useState<IrState>({ front: false, left: false, right: false });
  const [phase, setPhase] = useState(0);
  const [commandLog, setCommandLog] = useState<string[]>([
    'POST /api/status -> armed=true, pca=0x40, imu=MPU6050 ready',
  ]);

  // Calibration / Servo Setup State
  const [chassisSupported, setChassisSupported] = useState(false);
  const [calSessionActive, setCalSessionActive] = useState(false);
  const [selectedJointCh, setSelectedJointCh] = useState('CH1');
  const [jointAngle, setJointAngle] = useState(90);
  const [wheelPulses, setWheelPulses] = useState({
    CH8: { neutral: 1500, fwd: 1680, rev: 1320 },
    CH9: { neutral: 1505, fwd: 1685, rev: 1325 },
    CH10: { neutral: 1495, fwd: 1315, rev: 1675 },
    CH11: { neutral: 1500, fwd: 1320, rev: 1680 },
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(uiConfig));
    } catch {
      // ignore
    }
  }, [uiConfig]);

  // Animation loop when robot is armed and moving
  useEffect(() => {
    if (!armed || direction === 'stop') return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const rate = (speed / 100) * (mode === 'crawl' ? 1.15 : 1.8);
      setPhase((p) => (p + dt * rate) % 1);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [armed, direction, speed, mode]);

  // Exact carLaneAssist() logic from TRAX_HTTP_Starter.ino
  const irLaneAssistDeg = useMemo(() => {
    if (!armed || mode !== 'car' || !direction.startsWith('fwd') || ir.front) return 0;
    if (ir.left === ir.right) return 0;
    return ir.left ? uiConfig.irCorrectionDeg : -uiConfig.irCorrectionDeg;
  }, [armed, mode, direction, ir, uiConfig.irCorrectionDeg]);

  const obstaclePaused =
    armed && mode === 'car' && direction.startsWith('fwd') && (ir.front || (ir.left && ir.right));

  const pushLog = (entry: string) => {
    const ts = new Date().toLocaleTimeString([], { hour12: false });
    setCommandLog((prev) => [`[${ts}] ${entry}`, ...prev.slice(0, 7)]);
  };

  const handleEmergencyStop = () => {
    setDirection('stop');
    setArmed(false);
    setCalSessionActive(false);
    pushLog('POST /api/stop -> ALL PWM FULL_OFF · disarmed');
  };

  const handleDirection = (dir: DirectionCmd) => {
    if (!armed) return;
    setDirection(dir);
    pushLog(`POST /api/drive?dir=${dir}&speed=${speed}&steer=${steering}`);
  };

  const handleModeSwitch = (next: DriveMode) => {
    setMode(next);
    setDirection('stop');
    pushLog(`WS /car-pose -> mode=${next.toUpperCase()} stance sequence complete`);
  };

  const moveModule = (id: ControlModuleId, delta: -1 | 1) => {
    setUiConfig((prev) => {
      const idx = prev.moduleOrder.indexOf(id);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= prev.moduleOrder.length) return prev;
      const next = [...prev.moduleOrder];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, moduleOrder: next };
    });
  };

  const toggleModule = (id: ControlModuleId) => {
    setUiConfig((prev) => ({
      ...prev,
      visibleModules: { ...prev.visibleModules, [id]: !prev.visibleModules[id] },
    }));
  };

  const exportUiJson = () => {
    const blob = new Blob([JSON.stringify(uiConfig, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'trax-controls-ui-config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const computedPulseUs = Math.round(1500 + ((jointAngle - 90) * 1978) / 180);
  const accentPrimary =
    uiConfig.accent === 'yellow-high'
      ? 'var(--trax-yellow)'
      : uiConfig.accent === 'blue-steel'
        ? '#3b82f6'
        : 'var(--trax-blue)';

  const renderControlModule = (id: ControlModuleId) => {
    if (!uiConfig.visibleModules[id]) return null;

    if (id === 'driveSetup') {
      return (
        <div
          key={id}
          style={{
            background: 'var(--trax-console-surface)',
            border: '1px solid var(--trax-console-border)',
            borderRadius: 10,
            padding: '0.9rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <strong style={{ fontSize: '0.86rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Drive Setup
            </strong>
            <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--trax-yellow)' }}>
              {mode === 'car' ? `12-STEP STANCE · ${rideHeight.toUpperCase()}` : mode === 'crawl' ? `GAIT · ${gait.toUpperCase()}` : 'DIRECT WHEELS'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem', marginBottom: '0.65rem' }}>
            {(['car', 'crawl', 'wheels'] as const).map((m) => (
              <button
                key={m}
                className="btn"
                style={{
                  background: mode === m ? accentPrimary : '#1a2a47',
                  color: mode === m && uiConfig.accent === 'yellow-high' ? 'var(--trax-ink)' : '#fff',
                  borderColor: mode === m ? 'var(--trax-yellow)' : 'var(--trax-console-border)',
                  padding: '0.45rem 0.5rem',
                  fontSize: '0.82rem',
                }}
                onClick={() => handleModeSwitch(m)}
              >
                {m === 'car' ? 'Car' : m === 'crawl' ? 'Crawl' : 'Wheels'}
              </button>
            ))}
          </div>

          {mode === 'car' && (
            <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.65rem' }}>
              {(['low', 'mid', 'high'] as const).map((h) => (
                <button
                  key={h}
                  className={`btn btn-dark ${rideHeight === h ? 'btn-yellow' : ''}`}
                  style={{ flex: 1, padding: '0.35rem', fontSize: '0.78rem' }}
                  onClick={() => {
                    setRideHeight(h);
                    pushLog(`Ride height -> ${h.toUpperCase()}`);
                  }}
                >
                  {h.charAt(0).toUpperCase() + h.slice(1)} Height
                </button>
              ))}
            </div>
          )}

          {mode === 'crawl' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.35rem', marginBottom: '0.65rem' }}>
              {(['single', 'walk', 'ripple', 'trot'] as const).map((g) => (
                <button
                  key={g}
                  className={`btn btn-dark ${gait === g ? 'btn-yellow' : ''}`}
                  style={{ padding: '0.35rem 0.25rem', fontSize: '0.76rem' }}
                  onClick={() => {
                    setGait(g);
                    pushLog(`Crawl gait -> ${g.toUpperCase()}`);
                  }}
                >
                  {g.charAt(0).toUpperCase() + g.slice(1)}
                </button>
              ))}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <button
              className="btn btn-armed"
              disabled={armed}
              onClick={() => {
                setArmed(true);
                pushLog(`POST /api/arm?mode=${mode} -> lease=600ms`);
              }}
            >
              ARM {mode.toUpperCase()}
            </button>
            <button
              className="btn btn-dark"
              disabled={!armed}
              onClick={() => {
                setArmed(false);
                setDirection('stop');
                pushLog('POST /api/disarm -> neutral park');
              }}
            >
              DISARM
            </button>
          </div>
        </div>
      );
    }

    if (id === 'dpad') {
      const cells: Array<{ cmd: DirectionCmd; icon: React.ReactNode; label: string }> = [
        { cmd: 'fwd-left', icon: <ArrowUpLeft size={18} />, label: 'Forward Left' },
        { cmd: 'fwd', icon: <ArrowUp size={18} />, label: 'Forward' },
        { cmd: 'fwd-right', icon: <ArrowUpRight size={18} />, label: 'Forward Right' },
        { cmd: 'left', icon: <ArrowLeft size={18} />, label: 'Pivot Left' },
        { cmd: 'stop', icon: <span>STOP</span>, label: 'Stop' },
        { cmd: 'right', icon: <ArrowRight size={18} />, label: 'Pivot Right' },
        { cmd: 'back-left', icon: <ArrowDownLeft size={18} />, label: 'Back Left' },
        { cmd: 'back', icon: <ArrowDown size={18} />, label: 'Reverse' },
        { cmd: 'back-right', icon: <ArrowDownRight size={18} />, label: 'Back Right' },
      ];

      return (
        <div
          key={id}
          style={{
            background: 'var(--trax-console-surface)',
            border: '1px solid var(--trax-console-border)',
            borderRadius: 10,
            padding: '0.9rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.65rem',
          }}
        >
          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.86rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Motion Control
            </strong>
            <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--trax-console-muted)' }}>
              CMD: {direction.toUpperCase()}
            </span>
          </div>

          <div className="dpad-grid" style={{ width: '100%' }}>
            {cells.map((c) => (
              <button
                key={c.cmd}
                aria-label={c.label}
                disabled={!armed && c.cmd !== 'stop'}
                className={`dpad-btn ${c.cmd === 'stop' ? 'stop-center' : ''} ${direction === c.cmd && c.cmd !== 'stop' ? 'active' : ''}`}
                onClick={() => (c.cmd === 'stop' ? setDirection('stop') : handleDirection(c.cmd))}
              >
                {c.icon}
              </button>
            ))}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--trax-console-muted)' }}>
            Click a direction to drive continuously; press STOP to park.
          </div>
        </div>
      );
    }

    if (id === 'sliders') {
      return (
        <div
          key={id}
          style={{
            background: 'var(--trax-console-surface)',
            border: '1px solid var(--trax-console-border)',
            borderRadius: 10,
            padding: '0.9rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.7rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '0.25rem' }}>
              <span>Speed Throttle</span>
              <span className="mono" style={{ color: 'var(--trax-yellow)' }}>{speed}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={uiConfig.maxSpeedPct}
              value={Math.min(speed, uiConfig.maxSpeedPct)}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="slider-input"
            />
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '0.25rem' }}>
              <span>Yaw Counter-Steering</span>
              <span className="mono" style={{ color: 'var(--trax-yellow)' }}>
                {steering > 0 ? `+${steering}°` : `${steering}°`}
              </span>
            </div>
            <input
              type="range"
              min={-uiConfig.maxSteeringDeg}
              max={uiConfig.maxSteeringDeg}
              value={Math.max(-uiConfig.maxSteeringDeg, Math.min(uiConfig.maxSteeringDeg, steering))}
              onChange={(e) => setSteering(Number(e.target.value))}
              className="slider-input"
            />
          </div>
        </div>
      );
    }

    if (id === 'irSim') {
      return (
        <div
          key={id}
          style={{
            background: 'var(--trax-console-surface)',
            border: '1px solid var(--trax-console-border)',
            borderRadius: 10,
            padding: '0.9rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem' }}>
            <strong style={{ fontSize: '0.84rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              IR Obstacle Simulator (Active LOW)
            </strong>
            <span className="mono" style={{ fontSize: '0.74rem', color: irLaneAssistDeg !== 0 ? 'var(--trax-yellow)' : 'var(--trax-console-muted)' }}>
              ASSIST {irLaneAssistDeg > 0 ? `+${irLaneAssistDeg}°` : `${irLaneAssistDeg}°`}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
            {([
              { key: 'left', label: 'Left · GPIO3' },
              { key: 'front', label: 'Front · GPIO15' },
              { key: 'right', label: 'Right · GPIO2' },
            ] as const).map((sensor) => {
              const active = ir[sensor.key];
              return (
                <button
                  key={sensor.key}
                  className={`btn ${active ? 'btn-stop' : 'btn-dark'}`}
                  style={{ padding: '0.42rem 0.35rem', fontSize: '0.76rem' }}
                  onClick={() => {
                    setIr((prev) => ({ ...prev, [sensor.key]: !prev[sensor.key] }));
                    pushLog(`IR ${sensor.key.toUpperCase()} -> ${!active ? 'LOW (obstacle)' : 'HIGH (clear)'}`);
                  }}
                >
                  {sensor.label}
                </button>
              );
            })}
          </div>
          {obstaclePaused && (
            <div style={{ marginTop: '0.55rem', fontSize: '0.78rem', color: '#fca5a5', fontWeight: 600 }}>
              Forward wheel motion paused by IR safety interlock (Front LOW or both sides LOW).
            </div>
          )}
        </div>
      );
    }

    // telemetry
    return (
      <div
        key={id}
        style={{
          background: '#09101d',
          border: '1px solid var(--trax-console-border)',
          borderRadius: 10,
          padding: '0.8rem',
          fontSize: '0.76rem',
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginBottom: '0.55rem' }}>
          <div>
            <div style={{ color: 'var(--trax-console-muted)' }}>MPU6050 YAW</div>
            <div className="mono" style={{ color: 'var(--trax-yellow)', fontWeight: 700 }}>
              {mode === 'crawl' && armed && direction !== 'stop' ? 'PID LOCKED ±0.4°' : 'READY (48 SAMPLES)'}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--trax-console-muted)' }}>LEASE RENEWAL</div>
            <div className="mono" style={{ color: '#93c5fd', fontWeight: 700 }}>150 ms / 600 ms</div>
          </div>
          <div>
            <div style={{ color: 'var(--trax-console-muted)' }}>I²C0 BUS</div>
            <div className="mono" style={{ color: '#34d399', fontWeight: 700 }}>PCA 0x40 · OK</div>
          </div>
        </div>
        <div className="mono" style={{ color: '#8ea4c8', fontSize: '0.72rem', lineHeight: 1.45 }}>
          {commandLog[0]}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Header + Edit Controls UI toggle */}
      <div className="section-header">
        <div>
          <h1 className="section-title">Interactive TRAX Demo Controls &amp; UI Editor</h1>
          <p className="section-lead">
            Test-drive TRAX in Car, Crawl, Wheels-only, and Servo Setup modes with real-time
            crab-leg kinematics and IR lane-assist—or toggle <strong>Edit Controls UI</strong> to
            customize, reorder, and preview desktop vs. smartphone layouts.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
          <button
            className={`btn ${editMode ? 'btn-yellow' : 'btn-blue'}`}
            onClick={() => setEditMode((v) => !v)}
          >
            <Sliders size={16} />
            {editMode ? 'Close Controls UI Editor' : 'Edit Controls UI'}
          </button>
          <button className="btn btn-stop" onClick={handleEmergencyStop}>
            <OctagonAlert size={16} />
            EMERGENCY STOP
          </button>
        </div>
      </div>

      {/* Live Controls UI Editor Drawer */}
      {editMode && (
        <section
          className="panel"
          style={{
            padding: '1.2rem',
            border: '2px solid var(--trax-yellow)',
            background: '#fffdf2',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.1rem', color: 'var(--trax-ink)' }}>
                Controls UI Customizer (Changes apply live &amp; save automatically)
              </h2>
              <div style={{ fontSize: '0.82rem', color: 'var(--trax-ink-muted)' }}>
                Toggle visibility, reorder panels, switch Desktop vs. Smartphone touch preview, or tune firmware limits.
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button className="btn" onClick={exportUiJson}>
                <Download size={15} />
                Export JSON
              </button>
              <button
                className="btn"
                onClick={() => setUiConfig(DEFAULT_UI_CONFIG)}
              >
                <RotateCcw size={15} />
                Reset Defaults
              </button>
            </div>
          </div>

          <div className="grid-3">
            {/* Viewport & Accent */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              <strong style={{ fontSize: '0.84rem' }}>Layout &amp; Color Accent</strong>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  className={`btn ${uiConfig.viewport === 'desktop' ? 'btn-blue' : ''}`}
                  style={{ flex: 1, padding: '0.4rem' }}
                  onClick={() => setUiConfig((c) => ({ ...c, viewport: 'desktop' }))}
                >
                  <Monitor size={15} /> Desktop
                </button>
                <button
                  className={`btn ${uiConfig.viewport === 'mobile' ? 'btn-blue' : ''}`}
                  style={{ flex: 1, padding: '0.4rem' }}
                  onClick={() => setUiConfig((c) => ({ ...c, viewport: 'mobile' }))}
                >
                  <Smartphone size={15} /> Smartphone
                </button>
              </div>
              <label style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                Active Control Accent
                <select
                  value={uiConfig.accent}
                  onChange={(e) =>
                    setUiConfig((c) => ({ ...c, accent: e.target.value as ControlsUiConfig['accent'] }))
                  }
                  style={{ padding: '0.42rem', borderRadius: 7, border: '1px solid var(--trax-seam)' }}
                >
                  <option value="blue-yellow">TRAX Cobalt Blue + Yellow</option>
                  <option value="yellow-high">High-Contrast Safety Yellow</option>
                  <option value="blue-steel">Electric Telemetry Blue</option>
                </select>
              </label>
            </div>

            {/* Parameter Tuning */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <strong style={{ fontSize: '0.84rem' }}>Control Parameter Limits</strong>
              <label style={{ fontSize: '0.78rem' }}>
                Max Steering Angle: <span className="mono">±{uiConfig.maxSteeringDeg}°</span>
                <input
                  type="range"
                  min={10}
                  max={25}
                  value={uiConfig.maxSteeringDeg}
                  onChange={(e) => setUiConfig((c) => ({ ...c, maxSteeringDeg: Number(e.target.value) }))}
                  className="slider-input"
                />
              </label>
              <label style={{ fontSize: '0.78rem' }}>
                IR Lane-Assist Correction: <span className="mono">±{uiConfig.irCorrectionDeg}°</span>
                <input
                  type="range"
                  min={4}
                  max={15}
                  value={uiConfig.irCorrectionDeg}
                  onChange={(e) => setUiConfig((c) => ({ ...c, irCorrectionDeg: Number(e.target.value) }))}
                  className="slider-input"
                />
              </label>
              <label style={{ fontSize: '0.78rem' }}>
                Max Speed Cap: <span className="mono">{uiConfig.maxSpeedPct}%</span>
                <input
                  type="range"
                  min={40}
                  max={100}
                  step={5}
                  value={uiConfig.maxSpeedPct}
                  onChange={(e) => setUiConfig((c) => ({ ...c, maxSpeedPct: Number(e.target.value) }))}
                  className="slider-input"
                />
              </label>
            </div>

            {/* Module Visibility & Order */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <strong style={{ fontSize: '0.84rem' }}>Show / Hide &amp; Reorder Modules</strong>
              {uiConfig.moduleOrder.map((modId, idx) => {
                const visible = uiConfig.visibleModules[modId];
                return (
                  <div
                    key={modId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.4rem',
                      padding: '0.32rem 0.55rem',
                      borderRadius: 7,
                      background: 'var(--trax-white)',
                      border: '1px solid var(--trax-seam)',
                      fontSize: '0.78rem',
                    }}
                  >
                    <button
                      onClick={() => toggleModule(modId)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        cursor: 'pointer',
                        color: visible ? 'var(--trax-ink)' : 'var(--trax-ink-muted)',
                        fontWeight: 600,
                      }}
                    >
                      {visible ? <Eye size={14} color="var(--trax-blue)" /> : <EyeOff size={14} />}
                      {MODULE_LABELS[modId]}
                    </button>
                    <div style={{ display: 'flex', gap: '0.2rem' }}>
                      <button
                        className="btn"
                        style={{ padding: '0.15rem 0.4rem', fontSize: '0.72rem' }}
                        disabled={idx === 0}
                        onClick={() => moveModule(modId, -1)}
                        aria-label={`Move ${MODULE_LABELS[modId]} up`}
                      >
                        Up
                      </button>
                      <button
                        className="btn"
                        style={{ padding: '0.15rem 0.4rem', fontSize: '0.72rem' }}
                        disabled={idx === uiConfig.moduleOrder.length - 1}
                        onClick={() => moveModule(modId, 1)}
                        aria-label={`Move ${MODULE_LABELS[modId]} down`}
                      >
                        Down
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Main Controls + Live Robot Stage */}
      <div className="controls-layout">
        {/* Left: Live Articulated TRAX Crab-Leg Visualizer + Console Sub-tabs */}
        <div className="panel-dark" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                className={`btn ${consoleView === 'controller' ? 'btn-blue' : 'btn-dark'}`}
                style={{ padding: '0.42rem 0.8rem', fontSize: '0.82rem' }}
                onClick={() => setConsoleView('controller')}
              >
                Operator Console
              </button>
              <button
                className={`btn ${consoleView === 'calibration' ? 'btn-blue' : 'btn-dark'}`}
                style={{ padding: '0.42rem 0.8rem', fontSize: '0.82rem' }}
                onClick={() => setConsoleView('calibration')}
              >
                <Wrench size={14} />
                Calibration / Servo Setup
              </button>
            </div>
            <span className="mono" style={{ fontSize: '0.76rem', color: armed ? '#34d399' : 'var(--trax-yellow)' }}>
              {consoleView === 'calibration'
                ? calSessionActive
                  ? 'CALIBRATION LEASE ACTIVE'
                  : 'CALIBRATION INACTIVE'
                : armed
                  ? 'ONLINE · ARMED'
                  : 'STANDBY · DISARMED'}
            </span>
          </div>

          <CrabLegRobotSvg
            mode={consoleView === 'calibration' ? 'setup' : mode}
            armed={armed}
            gait={gait}
            rideHeight={rideHeight}
            steeringDeg={steering}
            direction={direction}
            phase={phase}
            ir={ir}
            irLaneAssistDeg={irLaneAssistDeg}
            highlightChannel={consoleView === 'calibration' ? selectedJointCh : null}
          />

          {/* Command Stream Log */}
          <div
            style={{
              background: '#080e1a',
              border: '1px solid var(--trax-console-border)',
              borderRadius: 8,
              padding: '0.75rem',
            }}
          >
            <div style={{ fontSize: '0.74rem', color: 'var(--trax-yellow)', fontWeight: 700, marginBottom: '0.35rem', letterSpacing: '0.04em' }}>
              SIMULATED ESP32-CAM HTTP / WS COMMAND STREAM
            </div>
            <div className="mono" style={{ fontSize: '0.73rem', color: '#9eb4d6', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              {commandLog.slice(0, 4).map((line, i) => (
                <div key={i} style={{ opacity: i === 0 ? 1 : 0.72 }}>
                  {line}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Editable Operator Console OR Servo Setup Workbench */}
        {consoleView === 'controller' ? (
          <div className={uiConfig.viewport === 'mobile' ? 'mobile-frame' : 'panel-dark'} style={uiConfig.viewport === 'desktop' ? { padding: '1.15rem' } : undefined}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', paddingBottom: '0.6rem', borderBottom: '1px solid var(--trax-console-border)' }}>
              <div>
                <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1rem', color: '#fff' }}>
                  TRAX / CONSOLE
                </strong>
                <div style={{ fontSize: '0.73rem', color: 'var(--trax-console-muted)' }}>
                  {uiConfig.viewport === 'mobile' ? 'Smartphone Touch Layout' : 'Desktop Operator Layout'}
                </div>
              </div>
              <button
                className="btn btn-stop"
                style={{ padding: '0.32rem 0.7rem', fontSize: '0.76rem' }}
                onClick={handleEmergencyStop}
              >
                STOP
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {uiConfig.moduleOrder.map((modId) => renderControlModule(modId))}
            </div>
          </div>
        ) : (
          <div className="panel-dark" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1rem' }}>
                Calibration &amp; Servo Setup Workbench
              </strong>
              <button
                className={`btn ${calSessionActive ? 'btn-stop' : 'btn-yellow'}`}
                style={{ padding: '0.38rem 0.75rem', fontSize: '0.8rem' }}
                disabled={!chassisSupported && !calSessionActive}
                onClick={() => {
                  setCalSessionActive((v) => !v);
                  setArmed(false);
                  setDirection('stop');
                  pushLog(!calSessionActive ? 'POST /calibrate/begin -> exclusive session' : 'POST /calibrate/end');
                }}
              >
                {calSessionActive ? 'End Calibration' : 'Begin Calibration'}
              </button>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.55rem',
                fontSize: '0.83rem',
                padding: '0.65rem 0.75rem',
                borderRadius: 8,
                background: 'var(--trax-console-surface)',
                border: '1px solid var(--trax-console-border)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={chassisSupported}
                onChange={(e) => {
                  setChassisSupported(e.target.checked);
                  if (!e.target.checked) setCalSessionActive(false);
                }}
              />
              Chassis supported; all four wheels raised off ground and joints clear
            </label>

            {/* Leg Joint Setup (CH0-CH7) */}
            <div style={{ background: 'var(--trax-console-surface)', borderRadius: 9, padding: '0.85rem', border: '1px solid var(--trax-console-border)' }}>
              <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '0.55rem' }}>
                LEG JOINT SETUP (CH0–CH7)
              </strong>
              <select
                value={selectedJointCh}
                onChange={(e) => setSelectedJointCh(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.48rem',
                  borderRadius: 7,
                  background: '#0c1424',
                  color: '#fff',
                  border: '1px solid var(--trax-console-border)',
                  marginBottom: '0.65rem',
                }}
              >
                {JOINT_CHANNELS.map((j) => (
                  <option key={j.ch} value={j.ch}>
                    {j.label}
                  </option>
                ))}
              </select>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.25rem' }}>
                <span>Target Angle: <strong className="mono" style={{ color: 'var(--trax-yellow)' }}>{jointAngle}°</strong></span>
                <span className="mono" style={{ color: '#93c5fd' }}>{computedPulseUs} µs</span>
              </div>
              <input
                type="range"
                min={20}
                max={160}
                disabled={!calSessionActive}
                value={jointAngle}
                onChange={(e) => setJointAngle(Number(e.target.value))}
                className="slider-input"
              />
              <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.6rem' }}>
                <button
                  className="btn btn-dark"
                  disabled={!calSessionActive}
                  style={{ flex: 1, fontSize: '0.78rem' }}
                  onClick={() => {
                    setJointAngle(90);
                    pushLog(`PCA9685 ${selectedJointCh} -> center 90° (1500 µs)`);
                  }}
                >
                  Center Joint (90°)
                </button>
                <button
                  className="btn btn-blue"
                  disabled={!calSessionActive}
                  style={{ flex: 1, fontSize: '0.78rem' }}
                  onClick={() => {
                    setJointAngle((a) => (a === 125 ? 55 : 125));
                    pushLog(`PCA9685 ${selectedJointCh} -> sweep pulse readback verified`);
                  }}
                >
                  Sweep Range
                </button>
              </div>
            </div>

            {/* Car Wheel Pulse Calibration (CH8-CH11) */}
            <div style={{ background: 'var(--trax-console-surface)', borderRadius: 9, padding: '0.85rem', border: '1px solid var(--trax-console-border)' }}>
              <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: '0.55rem' }}>
                CAR DRIVE WHEEL CALIBRATION (CH8–CH11)
              </strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {(['CH8', 'CH9', 'CH10', 'CH11'] as const).map((ch) => (
                  <div
                    key={ch}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '0.9fr 1fr 1fr 1fr',
                      gap: '0.4rem',
                      alignItems: 'center',
                      fontSize: '0.78rem',
                    }}
                  >
                    <button
                      className="btn btn-dark mono"
                      style={{ padding: '0.25rem 0.4rem', fontSize: '0.75rem' }}
                      onClick={() => setSelectedJointCh(ch)}
                    >
                      {ch}
                    </button>
                    <input
                      type="number"
                      disabled={!calSessionActive}
                      value={wheelPulses[ch].neutral}
                      onChange={(e) =>
                        setWheelPulses((p) => ({
                          ...p,
                          [ch]: { ...p[ch], neutral: Number(e.target.value) },
                        }))
                      }
                      aria-label={`${ch} neutral pulse`}
                      className="mono"
                      style={{
                        width: '100%',
                        padding: '0.3rem',
                        borderRadius: 6,
                        background: '#0c1424',
                        color: '#fff',
                        border: '1px solid var(--trax-console-border)',
                      }}
                    />
                    <input
                      type="number"
                      disabled={!calSessionActive}
                      value={wheelPulses[ch].fwd}
                      onChange={(e) =>
                        setWheelPulses((p) => ({
                          ...p,
                          [ch]: { ...p[ch], fwd: Number(e.target.value) },
                        }))
                      }
                      aria-label={`${ch} forward pulse`}
                      className="mono"
                      style={{
                        width: '100%',
                        padding: '0.3rem',
                        borderRadius: 6,
                        background: '#0c1424',
                        color: '#fff',
                        border: '1px solid var(--trax-console-border)',
                      }}
                    />
                    <input
                      type="number"
                      disabled={!calSessionActive}
                      value={wheelPulses[ch].rev}
                      onChange={(e) =>
                        setWheelPulses((p) => ({
                          ...p,
                          [ch]: { ...p[ch], rev: Number(e.target.value) },
                        }))
                      }
                      aria-label={`${ch} reverse pulse`}
                      className="mono"
                      style={{
                        width: '100%',
                        padding: '0.3rem',
                        borderRadius: 6,
                        background: '#0c1424',
                        color: '#fff',
                        border: '1px solid var(--trax-console-border)',
                      }}
                    />
                  </div>
                ))}
              </div>
              <button
                className="btn btn-yellow"
                disabled={!calSessionActive}
                style={{ width: '100%', marginTop: '0.7rem', fontSize: '0.8rem' }}
                onClick={() => pushLog('POST /calibrate/save -> NVS wheel & Car profile persisted')}
              >
                <CheckCircle2 size={15} />
                Save Calibrated Car Pulses to NVS
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
