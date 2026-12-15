import React, { useState } from 'react';
import { BatteryCharging, Cpu, Radio, ShieldAlert, Zap } from 'lucide-react';
import { BOM_ITEMS, PIN_MAPPINGS, SERVO_CHANNELS } from '../data/traxData';
import { CrabLegRobotSvg } from './CrabLegRobotSvg';

export const HardwareTab: React.FC = () => {
  const [selectedChannel, setSelectedChannel] = useState<string | null>('CH1');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="section-header">
        <div>
          <h1 className="section-title">Hardware Architecture, Wiring &amp; Pinout Explorer</h1>
          <p className="section-lead">
            Inspect the ESP32-CAM GPIO allocation, shared I²C0 bus (PCA9685 + MPU6050), dual-branch
            power distribution with physical actuator cutoff, and 12-channel servo map.
          </p>
        </div>
        <span className="pill pill-blue mono">PCA9685 @ 0x40 · 50 Hz · 12-bit PWM</span>
      </div>

      {/* Interactive Servo Channel Map + Robot Visualizer */}
      <section className="grid-2" style={{ alignItems: 'start' }}>
        <div className="panel" style={{ padding: '1.3rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.65rem' }}>
            <Cpu size={19} color="var(--trax-blue)" />
            <h2 className="section-title" style={{ fontSize: '1.2rem' }}>
              PCA9685 Channel Allocation (Click to Highlight)
            </h2>
          </div>
          <p className="section-lead" style={{ marginBottom: '1rem' }}>
            Positional formula: <span className="mono">pulse (µs) = 1500 + (angle − 90) × 1978 / 180</span>.
            Calibrated limits: 20°–160° yaw, 30°–150° lift. Channels 12–15 remain unused.
          </p>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Corner</th>
                  <th>Yaw Joint</th>
                  <th>Lift Joint</th>
                  <th>Driven Wheel</th>
                </tr>
              </thead>
              <tbody>
                {SERVO_CHANNELS.map((row) => (
                  <tr key={row.short}>
                    <td>
                      <strong>{row.corner}</strong>{' '}
                      <span className="mono" style={{ color: 'var(--trax-ink-muted)' }}>
                        ({row.short})
                      </span>
                    </td>
                    {[row.yawCh, row.liftCh, row.wheelCh].map((ch) => {
                      const active = selectedChannel === ch;
                      return (
                        <td key={ch}>
                          <button
                            className={`btn mono ${active ? 'btn-yellow' : ''}`}
                            style={{ padding: '0.28rem 0.65rem', fontSize: '0.8rem' }}
                            onClick={() => setSelectedChannel(active ? null : ch)}
                          >
                            {ch}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Power Architecture Flow */}
          <div
            style={{
              marginTop: '1.25rem',
              padding: '1rem',
              borderRadius: 10,
              background: 'var(--trax-console-bg)',
              color: 'var(--trax-console-text)',
              border: '1px solid var(--trax-console-border)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.7rem' }}>
              <BatteryCharging size={18} color="var(--trax-yellow)" />
              <strong style={{ fontFamily: 'var(--font-display)' }}>
                Dual-Branch Power &amp; Physical Cutoff Path
              </strong>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                gap: '0.5rem',
                fontSize: '0.78rem',
              }}
            >
              <div style={{ background: '#172540', padding: '0.6rem', borderRadius: 7, border: '1px solid #2b416c' }}>
                <div className="mono" style={{ color: 'var(--trax-yellow)', fontWeight: 700 }}>2S 18650</div>
                <div style={{ color: '#c2d1ea' }}>7.4 V nom / 8.4 V full</div>
              </div>
              <div style={{ background: '#172540', padding: '0.6rem', borderRadius: 7, border: '1px solid #2b416c' }}>
                <div className="mono" style={{ color: '#93c5fd', fontWeight: 700 }}>LM2596 Buck</div>
                <div style={{ color: '#c2d1ea' }}>Separate 5V logic &amp; actuator rails</div>
              </div>
              <div style={{ background: '#3b1522', padding: '0.6rem', borderRadius: 7, border: '1px solid #dc2626' }}>
                <div className="mono" style={{ color: '#fca5a5', fontWeight: 700 }}>Physical Cutoff</div>
                <div style={{ color: '#fecaca' }}>Interrupts servo V+ rail directly</div>
              </div>
              <div style={{ background: '#172540', padding: '0.6rem', borderRadius: 7, border: '1px solid #2b416c' }}>
                <div className="mono" style={{ color: 'var(--trax-yellow)', fontWeight: 700 }}>12 Servos</div>
                <div style={{ color: '#c2d1ea' }}>Common GND with ESP32-CAM</div>
              </div>
            </div>
          </div>
        </div>

        <div className="panel-dark" style={{ padding: '1.2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <div>
              <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem' }}>
                Actuator Locator Diagram
              </strong>
              <div style={{ fontSize: '0.8rem', color: 'var(--trax-console-muted)' }}>
                {selectedChannel
                  ? `Highlighting PCA9685 ${selectedChannel} on the articulated chassis`
                  : 'Select any channel (CH0–CH11) to locate its joint or wheel'}
              </div>
            </div>
            {selectedChannel && (
              <span className="pill pill-yellow mono">{selectedChannel} ACTIVE</span>
            )}
          </div>
          <CrabLegRobotSvg
            mode="setup"
            armed={false}
            gait="walk"
            rideHeight="mid"
            steeringDeg={0}
            direction="stop"
            phase={0}
            ir={{ front: false, left: false, right: false }}
            irLaneAssistDeg={0}
            highlightChannel={selectedChannel}
          />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '0.5rem',
              marginTop: '0.85rem',
              fontSize: '0.78rem',
            }}
          >
            <div style={{ background: '#132038', padding: '0.55rem 0.7rem', borderRadius: 7, border: '1px solid #233659' }}>
              <Radio size={14} color="var(--trax-yellow)" /> <strong>Port 80 HTTP</strong>
              <div style={{ color: 'var(--trax-console-muted)' }}>Dashboard &amp; REST API</div>
            </div>
            <div style={{ background: '#132038', padding: '0.55rem 0.7rem', borderRadius: 7, border: '1px solid #233659' }}>
              <Zap size={14} color="var(--trax-yellow)" /> <strong>Port 81 / 82</strong>
              <div style={{ color: 'var(--trax-console-muted)' }}>JPEG Stream &amp; Car-Pose WS</div>
            </div>
            <div style={{ background: '#132038', padding: '0.55rem 0.7rem', borderRadius: 7, border: '1px solid #233659' }}>
              <ShieldAlert size={14} color="#f87171" /> <strong>Port 3232 OTA</strong>
              <div style={{ color: 'var(--trax-console-muted)' }}>Authenticated Wi-Fi OTA</div>
            </div>
          </div>
        </div>
      </section>

      {/* Pin Connection Summary */}
      <section className="panel" style={{ padding: '1.3rem' }}>
        <h2 className="section-title" style={{ fontSize: '1.2rem', marginBottom: '0.75rem' }}>
          ESP32-CAM Signal Wiring &amp; Pin Mapping
        </h2>
        <p className="section-lead" style={{ marginBottom: '1rem' }}>
          GPIO13 and GPIO14 are reserved for I²C0 (100 kHz), so SD/SD_MMC is intentionally left
          uninitialized. UART0 RX is released at boot via <span className="mono">gpio_reset_pin(GPIO_NUM_3)</span> for the Left IR sensor.
        </p>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Peripheral</th>
                <th>Module Signal</th>
                <th>ESP32-CAM Pin</th>
                <th>Bus / Notes</th>
              </tr>
            </thead>
            <tbody>
              {PIN_MAPPINGS.map((p) => (
                <tr key={p.peripheral}>
                  <td><strong>{p.peripheral}</strong></td>
                  <td>{p.signal}</td>
                  <td className="mono" style={{ color: 'var(--trax-blue-deep)', fontWeight: 600 }}>
                    {p.espPin}
                  </td>
                  <td className="mono" style={{ fontSize: '0.8rem', color: 'var(--trax-ink-muted)' }}>
                    {p.bus}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bill of Materials */}
      <section className="panel" style={{ padding: '1.3rem' }}>
        <h2 className="section-title" style={{ fontSize: '1.2rem', marginBottom: '0.85rem' }}>
          Hardware Bill of Materials (12 Core Items)
        </h2>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Component / Model</th>
                <th>Qty</th>
                <th>System Role</th>
              </tr>
            </thead>
            <tbody>
              {BOM_ITEMS.map((item) => (
                <tr key={item.id}>
                  <td className="mono">{item.id}</td>
                  <td><strong>{item.component}</strong></td>
                  <td className="mono">{item.qty}</td>
                  <td style={{ color: 'var(--trax-ink-muted)' }}>{item.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
