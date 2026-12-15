import React from 'react';

export type DriveMode = 'car' | 'crawl' | 'wheels' | 'setup';
export type GaitMode = 'single' | 'walk' | 'ripple' | 'trot';
export type DirectionCmd =
  | 'stop'
  | 'fwd'
  | 'back'
  | 'left'
  | 'right'
  | 'fwd-left'
  | 'fwd-right'
  | 'back-left'
  | 'back-right';

export interface IrState {
  front: boolean;
  left: boolean;
  right: boolean;
}

interface CrabLegRobotSvgProps {
  mode: DriveMode;
  armed: boolean;
  gait: GaitMode;
  rideHeight: 'low' | 'mid' | 'high';
  steeringDeg: number;
  direction: DirectionCmd;
  phase: number; // 0..1 animation phase
  ir: IrState;
  irLaneAssistDeg: number;
  highlightChannel?: string | null; // e.g. 'CH0'..'CH11'
  compact?: boolean;
}

const GAIT_OFFSETS: Record<GaitMode, { fr: number; br: number; bl: number; fl: number; swing: number }> = {
  single: { fr: 0, br: 0.25, bl: 0.5, fl: 0.75, swing: 0.25 },
  walk: { fr: 0, br: 0.25, bl: 0.5, fl: 0.75, swing: 0.25 },
  ripple: { fr: 0, br: 0.75, bl: 0.5, fl: 0.25, swing: 0.25 },
  trot: { fr: 0, br: 0.5, bl: 0, fl: 0.5, swing: 0.5 },
};

function computeLegKinematics(
  leg: 'fl' | 'fr' | 'bl' | 'br',
  mode: DriveMode,
  gait: GaitMode,
  rideHeight: 'low' | 'mid' | 'high',
  steeringDeg: number,
  direction: DirectionCmd,
  phase: number,
  armed: boolean
) {
  const isMoving = armed && direction !== 'stop';
  const baseOut = mode === 'crawl' ? 1.16 : rideHeight === 'low' ? 1.04 : rideHeight === 'high' ? 0.84 : 0.94;
  let yawDelta = 0;
  let liftAmount = 0;

  if (mode === 'car') {
    const front = leg === 'fl' || leg === 'fr';
    yawDelta = front ? steeringDeg : -steeringDeg;
    if (direction === 'fwd-left' || direction === 'left') yawDelta += front ? -12 : 12;
    if (direction === 'fwd-right' || direction === 'right') yawDelta += front ? 12 : -12;
  } else if (mode === 'crawl' && isMoving) {
    const spec = GAIT_OFFSETS[gait];
    const p = (phase + spec[leg]) % 1;
    if (p < spec.swing) {
      const t = p / spec.swing;
      liftAmount = Math.sin(t * Math.PI); // smooth cosine/sine lift
      yawDelta = (t - 0.5) * 28;
    } else {
      const t = (p - spec.swing) / (1 - spec.swing);
      yawDelta = (0.5 - t) * 28;
    }
    if (direction === 'back' || direction === 'back-left' || direction === 'back-right') {
      yawDelta = -yawDelta;
    }
  }

  return { reach: baseOut, yawDelta, liftAmount };
}

export const CrabLegRobotSvg: React.FC<CrabLegRobotSvgProps> = ({
  mode,
  armed,
  gait,
  rideHeight,
  steeringDeg,
  direction,
  phase,
  ir,
  irLaneAssistDeg,
  highlightChannel = null,
  compact = false,
}) => {
  const effectiveSteering = Math.max(-15, Math.min(15, steeringDeg + irLaneAssistDeg));
  const isMoving = armed && direction !== 'stop' && !(mode === 'car' && (ir.front || (ir.left && ir.right)) && direction.startsWith('fwd'));
  const wheelSpinOffset = isMoving ? (phase * 40) % 12 : 0;

  const legs: Array<{
    key: 'fl' | 'fr' | 'bl' | 'br';
    cx: number;
    cy: number;
    baseAngle: number;
    yawCh: string;
    liftCh: string;
    wheelCh: string;
  }> = [
    { key: 'fl', cx: 148, cy: 118, baseAngle: -140, yawCh: 'CH1', liftCh: 'CH5', wheelCh: 'CH9' },
    { key: 'fr', cx: 252, cy: 118, baseAngle: -40, yawCh: 'CH2', liftCh: 'CH6', wheelCh: 'CH10' },
    { key: 'bl', cx: 148, cy: 202, baseAngle: 140, yawCh: 'CH0', liftCh: 'CH4', wheelCh: 'CH8' },
    { key: 'br', cx: 252, cy: 202, baseAngle: 40, yawCh: 'CH3', liftCh: 'CH7', wheelCh: 'CH11' },
  ];

  return (
    <svg
      viewBox="0 0 400 320"
      role="img"
      aria-label="Animated TRAX blue and yellow mechanical crab-leg robot diagram"
      style={{
        width: '100%',
        maxHeight: compact ? 220 : 320,
        display: 'block',
        background: '#0a1220',
        borderRadius: 10,
        border: '1px solid #233659',
      }}
    >
      <defs>
        <pattern id="trax-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#182742" strokeWidth="0.8" />
        </pattern>
      </defs>

      <rect width="400" height="320" fill="url(#trax-grid)" />

      {/* IR Sensor Cones */}
      {/* Front IR (GPIO15) */}
      <path
        d="M 200 72 L 168 18 L 232 18 Z"
        fill={ir.front ? 'rgba(220, 38, 38, 0.36)' : 'rgba(20, 80, 232, 0.14)'}
        stroke={ir.front ? '#f87171' : '#3b82f6'}
        strokeWidth="1.2"
        strokeDasharray="4 3"
      />
      <text x="200" y="14" textAnchor="middle" fill={ir.front ? '#fca5a5' : '#93c5fd'} fontSize="9" fontFamily="JetBrains Mono">
        FRONT IR {ir.front ? 'LOW · OBSTACLE' : 'HIGH · CLEAR'}
      </text>

      {/* Left IR (GPIO3) */}
      <path
        d="M 122 160 L 42 132 L 42 188 Z"
        fill={ir.left ? 'rgba(220, 38, 38, 0.36)' : 'rgba(20, 80, 232, 0.12)'}
        stroke={ir.left ? '#f87171' : '#3b82f6'}
        strokeWidth="1.1"
        strokeDasharray="4 3"
      />
      <text x="36" y="124" textAnchor="start" fill={ir.left ? '#fca5a5' : '#93c5fd'} fontSize="8.5" fontFamily="JetBrains Mono">
        L-IR {ir.left ? 'LOW' : 'OK'}
      </text>

      {/* Right IR (GPIO2) */}
      <path
        d="M 278 160 L 358 132 L 358 188 Z"
        fill={ir.right ? 'rgba(220, 38, 38, 0.36)' : 'rgba(20, 80, 232, 0.12)'}
        stroke={ir.right ? '#f87171' : '#3b82f6'}
        strokeWidth="1.1"
        strokeDasharray="4 3"
      />
      <text x="364" y="124" textAnchor="end" fill={ir.right ? '#fca5a5' : '#93c5fd'} fontSize="8.5" fontFamily="JetBrains Mono">
        R-IR {ir.right ? 'LOW' : 'OK'}
      </text>

      {/* Four Articulated Mechanical Crab-Leg Assemblies */}
      {legs.map((leg) => {
        const kin = computeLegKinematics(
          leg.key,
          mode,
          gait,
          rideHeight,
          effectiveSteering,
          direction,
          phase,
          armed
        );
        const rad = ((leg.baseAngle + kin.yawDelta) * Math.PI) / 180;
        const armLen = 46 * kin.reach;
        const kneeX = leg.cx + Math.cos(rad) * armLen;
        const kneeY = leg.cy + Math.sin(rad) * armLen;
        const wheelLen = 28 * kin.reach;
        const footX = kneeX + Math.cos(rad) * wheelLen;
        const footY = kneeY + Math.sin(rad) * wheelLen;

        const yawLit = highlightChannel === leg.yawCh;
        const liftLit = highlightChannel === leg.liftCh;
        const wheelLit = highlightChannel === leg.wheelCh;

        // Wheel orientation: aligned vertical in Car mode + steering, outward in Crawl mode
        const wheelAngle =
          mode === 'car'
            ? (leg.key === 'fl' || leg.key === 'fr' ? effectiveSteering : -effectiveSteering)
            : leg.baseAngle + kin.yawDelta + 90;

        return (
          <g key={leg.key}>
            {/* Shadow offset when lifted in Crawl mode */}
            {kin.liftAmount > 0.05 && (
              <circle
                cx={footX}
                cy={footY + 8}
                r={12}
                fill="rgba(0,0,0,0.45)"
              />
            )}

            {/* Yellow Upper Linkage Bar (Plate 7) */}
            <line
              x1={leg.cx}
              y1={leg.cy}
              x2={kneeX}
              y2={kneeY}
              stroke={liftLit ? '#ffffff' : '#f5c400'}
              strokeWidth="13"
              strokeLinecap="round"
            />
            <line
              x1={leg.cx}
              y1={leg.cy}
              x2={kneeX}
              y2={kneeY}
              stroke="#0a35a8"
              strokeWidth="4"
              strokeLinecap="round"
            />

            {/* Blue Wheel-Leg Upright Frame (Plate 5) */}
            <line
              x1={kneeX}
              y1={kneeY}
              x2={footX}
              y2={footY}
              stroke={liftLit ? '#f5c400' : '#1450e8'}
              strokeWidth={16 + kin.liftAmount * 4}
              strokeLinecap="round"
            />
            <line
              x1={kneeX}
              y1={kneeY}
              x2={footX}
              y2={footY}
              stroke="#5b8cff"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Yaw Joint Servo Hub (CH0-CH3) */}
            <circle
              cx={leg.cx}
              cy={leg.cy}
              r={yawLit ? 11 : 8.5}
              fill={yawLit ? '#f5c400' : '#0a35a8'}
              stroke="#f5c400"
              strokeWidth="2.2"
            />

            {/* Knee Lift Joint Pivot (CH4-CH7) */}
            <circle
              cx={kneeX}
              cy={kneeY}
              r={liftLit ? 9 : 6.5}
              fill={liftLit ? '#ffffff' : '#f5c400'}
              stroke="#0e1626"
              strokeWidth="2"
            />

            {/* Continuous-Rotation Driven Wheel (CH8-CH11) */}
            <g transform={`translate(${footX}, ${footY - kin.liftAmount * 7}) rotate(${wheelAngle})`}>
              <rect
                x="-8"
                y="-17"
                width="16"
                height="34"
                rx="4"
                fill="#111827"
                stroke={wheelLit ? '#f5c400' : '#64748b'}
                strokeWidth={wheelLit ? 2.5 : 1.4}
              />
              {/* Animated tire treads */}
              <line x1="-6" y1={-10 + (wheelSpinOffset % 8)} x2="6" y2={-10 + (wheelSpinOffset % 8)} stroke="#475569" strokeWidth="1.5" />
              <line x1="-6" y1={-2 + (wheelSpinOffset % 8)} x2="6" y2={-2 + (wheelSpinOffset % 8)} stroke="#475569" strokeWidth="1.5" />
              <line x1="-6" y1={6 + (wheelSpinOffset % 8)} x2="6" y2={6 + (wheelSpinOffset % 8)} stroke="#475569" strokeWidth="1.5" />
              {/* White PLA Wheel Hub Cap */}
              <rect x="-2.5" y="-6" width="5" height="12" rx="1.5" fill="#e2e8f0" />
            </g>

            {/* Corner label */}
            <text
              x={footX + (leg.key.endsWith('l') ? -24 : 24)}
              y={footY + (leg.key.startsWith('f') ? -16 : 22)}
              textAnchor="middle"
              fill={yawLit || liftLit || wheelLit ? '#f5c400' : '#96aacb'}
              fontSize="9"
              fontWeight="700"
              fontFamily="JetBrains Mono"
            >
              {leg.key.toUpperCase()}
            </text>
          </g>
        );
      })}

      {/* Central Lower White PLA Base (Plate 1) */}
      <polygon
        points="158,98 242,98 264,122 264,198 242,222 158,222 136,198 136,122"
        fill="#eef3fb"
        stroke="#94a3b8"
        strokeWidth="2"
      />

      {/* Upper Yellow PLA Main Frame (Plate 6) */}
      <polygon
        points="164,104 236,104 256,126 256,194 236,216 164,216 144,194 144,126"
        fill="#f5c400"
        stroke="#c99b00"
        strokeWidth="2.5"
      />

      {/* Blue Electronics / Battery Cradle */}
      <rect x="158" y="124" width="84" height="72" rx="8" fill="#1450e8" stroke="#0a35a8" strokeWidth="2" />

      {/* Dual Purple 18650 Li-ion Cells (2S Pack) */}
      <rect x="166" y="133" width="68" height="22" rx="6" fill="#8462e8" stroke="#c4b5fd" strokeWidth="1.2" />
      <rect x="166" y="163" width="68" height="22" rx="6" fill="#8462e8" stroke="#c4b5fd" strokeWidth="1.2" />
      <text x="200" y="147" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="700" fontFamily="JetBrains Mono">
        18650 · 2S
      </text>
      <text x="200" y="177" textAnchor="middle" fill="#ffffff" fontSize="8" fontWeight="700" fontFamily="JetBrains Mono">
        7.4V PACK
      </text>

      {/* White Front ESP32-CAM Bracket & Lens */}
      <rect x="180" y="84" width="40" height="18" rx="4" fill="#ffffff" stroke="#1450e8" strokeWidth="2" />
      <circle cx="200" cy="93" r="5" fill="#0e1626" stroke="#f5c400" strokeWidth="1.5" />

      {/* Status HUD Strip */}
      <rect x="12" y="284" width="376" height="24" rx="5" fill="#132038" stroke="#233659" />
      <circle cx="26" cy="296" r="4.5" fill={armed ? '#10b981' : '#f5c400'} />
      <text x="38" y="299" fill="#eaf0fb" fontSize="9.5" fontFamily="JetBrains Mono" fontWeight="600">
        {armed ? 'ARMED' : 'DISARMED'} · {mode.toUpperCase()} {mode === 'crawl' ? `(${gait.toUpperCase()})` : mode === 'car' ? `(${rideHeight.toUpperCase()})` : ''}
      </text>
      <text x="378" y="299" textAnchor="end" fill="#f5c400" fontSize="9.5" fontFamily="JetBrains Mono">
        STEER {effectiveSteering > 0 ? `+${effectiveSteering}` : effectiveSteering}°
      </text>
    </svg>
  );
};
