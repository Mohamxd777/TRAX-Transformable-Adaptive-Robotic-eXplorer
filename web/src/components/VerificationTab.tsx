import React from 'react';
import { CheckCircle2, Code2, ExternalLink, ShieldCheck, Users } from 'lucide-react';
import {
  FIRMWARE_MODULES,
  PROJECT_META,
  REGRESSION_SUITES,
  TEAM_MEMBERS,
  VERIFICATION_EVIDENCE,
} from '../data/traxData';

export const VerificationTab: React.FC = () => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="section-header">
        <div>
          <h1 className="section-title">Firmware, Verification Evidence &amp; Team</h1>
          <p className="section-lead">
            Documented verification results from the Embedded Systems Final Project Report
            ({PROJECT_META.submissionDate}), automated regression suites, and the CS2 engineering team.
          </p>
        </div>
        <a
          href={PROJECT_META.repoUrl}
          target="_blank"
          rel="noreferrer"
          className="btn btn-blue"
        >
          View GitHub Repository
          <ExternalLink size={15} />
        </a>
      </div>

      {/* Team Credits */}
      <section className="panel" style={{ padding: '1.3rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.6rem',
            marginBottom: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={19} color="var(--trax-blue)" />
            <h2 className="section-title" style={{ fontSize: '1.2rem' }}>
              Project Team — Section {PROJECT_META.section}
            </h2>
          </div>
          <span className="pill pill-yellow">Supervised by {PROJECT_META.supervisor}</span>
        </div>
        <div className="grid-3">
          {TEAM_MEMBERS.map((member) => (
            <div
              key={member.id}
              className="mech-chamfer-sm"
              style={{
                background: 'var(--trax-chassis)',
                border: '1px solid var(--trax-seam)',
                padding: '1rem 1.1rem',
              }}
            >
              <div className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--trax-blue-deep)', marginBottom: '0.2rem' }}>
                ID · {member.id}
              </div>
              <h3 style={{ fontSize: '1.05rem', color: 'var(--trax-ink)', marginBottom: '0.3rem' }}>
                {member.name}
              </h3>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--trax-ink-muted)' }}>
                {member.role}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Verification Evidence & Regression Suites */}
      <section className="grid-2">
        <div className="panel" style={{ padding: '1.3rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <ShieldCheck size={19} color="var(--trax-blue)" />
            <h2 className="section-title" style={{ fontSize: '1.2rem' }}>
              Physical &amp; Bench Verification
            </h2>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Requirement</th>
                  <th>Status</th>
                  <th>Evidence</th>
                </tr>
              </thead>
              <tbody>
                {VERIFICATION_EVIDENCE.map((row) => (
                  <tr key={row.requirement}>
                    <td><strong>{row.requirement}</strong></td>
                    <td>
                      <span
                        className={`pill ${
                          row.status === 'PARTIAL' ? 'pill-warn' : 'pill-pass'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td style={{ color: 'var(--trax-ink-muted)' }}>{row.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel" style={{ padding: '1.3rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <CheckCircle2 size={19} color="var(--trax-armed)" />
            <h2 className="section-title" style={{ fontSize: '1.2rem' }}>
              Automated Regression Suites (6 / 6 Passing)
            </h2>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Suite</th>
                  <th>Result</th>
                  <th>Coverage</th>
                </tr>
              </thead>
              <tbody>
                {REGRESSION_SUITES.map((s) => (
                  <tr key={s.suite}>
                    <td className="mono" style={{ fontWeight: 600, color: 'var(--trax-blue-deep)' }}>
                      {s.suite}
                    </td>
                    <td>
                      <span className="pill pill-pass">{s.result}</span>
                    </td>
                    <td style={{ color: 'var(--trax-ink-muted)' }}>{s.coverage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Firmware Modules & Authentic Excerpt */}
      <section className="grid-2">
        <div className="panel" style={{ padding: '1.3rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <Code2 size={19} color="var(--trax-blue)" />
            <h2 className="section-title" style={{ fontSize: '1.2rem' }}>
              Embedded Firmware Architecture
            </h2>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Responsibility</th>
                </tr>
              </thead>
              <tbody>
                {FIRMWARE_MODULES.map((m) => (
                  <tr key={m.file}>
                    <td className="mono" style={{ fontWeight: 600, color: 'var(--trax-blue-deep)' }}>
                      {m.file}
                    </td>
                    <td style={{ color: 'var(--trax-ink-muted)' }}>{m.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel-dark" style={{ padding: '1.3rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <h2 style={{ fontSize: '1.15rem', color: '#fff' }}>
            Authentic Firmware Excerpt — IR Lane-Assist
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--trax-console-muted)' }}>
            From <span className="mono" style={{ color: 'var(--trax-yellow)' }}>TRAX_HTTP_Starter.ino</span>:
            applies a signed ±8° steering correction in Car mode when exactly one lateral IR sensor
            detects an obstacle (active LOW), while yielding if the front IR triggers.
          </p>
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: '1rem',
              borderRadius: 9,
              background: '#080e1a',
              border: '1px solid var(--trax-console-border)',
              color: '#dbeafe',
              fontSize: '0.78rem',
              overflowX: 'auto',
              lineHeight: 1.55,
            }}
          >
{`int carLaneAssist() {
  if (!armed || !carArmed || !carDriveReady()
      || throttle <= 0 || digitalRead(15) == LOW)
    return 0;
  const bool leftDetected  = digitalRead(3) == LOW;
  const bool rightDetected = digitalRead(2) == LOW;
  constexpr int correctionDegrees = 8;
  return leftDetected == rightDetected
    ? 0
    : leftDetected ? correctionDegrees : -correctionDegrees;
}`}
          </pre>
          <div style={{ fontSize: '0.8rem', color: 'var(--trax-console-muted)' }}>
            Protected by a dedicated 10 ms FreeRTOS <span className="mono" style={{ color: 'var(--trax-yellow)' }}>motorSafety</span> task,
            recursive I²C mutex, 600 ms command lease, and physical actuator-power cutoff switch.
          </div>
        </div>
      </section>
    </div>
  );
};
