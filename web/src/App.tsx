import React, { useState } from 'react';
import {
  Cpu,
  ExternalLink,
  Gamepad2,
  LayoutDashboard,
  ScanEye,
  ShieldCheck,
} from 'lucide-react';
import { OverviewTab } from './components/OverviewTab';
import { ControlsStudioTab } from './components/ControlsStudioTab';
import { VisionLabTab } from './components/VisionLabTab';
import { HardwareTab } from './components/HardwareTab';
import { VerificationTab } from './components/VerificationTab';
import { PROJECT_META } from './data/traxData';

export type TabId = 'overview' | 'controls' | 'vision' | 'hardware' | 'verification';

const TABS: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Overview & Gallery', icon: <LayoutDashboard size={16} /> },
  { id: 'controls', label: 'Demo Controls & Editor', icon: <Gamepad2 size={16} /> },
  { id: 'vision', label: 'Vision Detection Lab', icon: <ScanEye size={16} /> },
  { id: 'hardware', label: 'Hardware & Wiring', icon: <Cpu size={16} /> },
  { id: 'verification', label: 'Verification & Team', icon: <ShieldCheck size={16} /> },
];

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button
            className="brand-mark"
            onClick={() => setActiveTab('overview')}
            style={{ background: 'transparent', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left' }}
          >
            <span className="brand-badge" aria-hidden="true">
              {/* Custom Mechanical Crab-Leg Emblem SVG */}
              <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
                <polygon points="10,7 18,7 21,10 21,18 18,21 10,21 7,18 7,10" fill="#F5C400" />
                <line x1="8" y1="10" x2="3" y2="5" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="20" y1="10" x2="25" y2="5" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="8" y1="18" x2="3" y2="23" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="20" y1="18" x2="25" y2="23" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="14" cy="14" r="3" fill="#0E1626" />
              </svg>
            </span>
            <div>
              <div className="brand-title">TRAX</div>
              <div className="brand-sub">Transformable Adaptive Robotic eXplorer</div>
            </div>
          </button>

          <nav className="nav-tabs" aria-label="Dashboard sections">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
                aria-current={activeTab === tab.id ? 'page' : undefined}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>

          <a
            href={PROJECT_META.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="topbar-repo"
          >
            GitHub
            <ExternalLink size={14} />
          </a>
        </div>
      </header>

      <main className="main-content">
        {activeTab === 'overview' && <OverviewTab onNavigate={setActiveTab} />}
        {activeTab === 'controls' && <ControlsStudioTab />}
        {activeTab === 'vision' && <VisionLabTab />}
        {activeTab === 'hardware' && <HardwareTab />}
        {activeTab === 'verification' && <VerificationTab />}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <div>
            <strong style={{ color: '#fff' }}>TRAX</strong> · {PROJECT_META.course} · Section {PROJECT_META.section} · Supervised by <strong style={{ color: 'var(--trax-yellow)' }}>{PROJECT_META.supervisor}</strong>
          </div>
          <div>
            Omar Hossam · Mohamed Ahmed Ezzat ElSayed · Julie Emad · Mechanical ref: CyberCrawler (TeraE)
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
