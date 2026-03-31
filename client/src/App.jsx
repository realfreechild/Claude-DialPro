import React, { useState, useEffect, useCallback } from 'react';
import { Phone, Users, BarChart3, PhoneCall, Upload, Settings, Calendar, Layout } from 'lucide-react';
import DialerPage from './components/Dialer/DialerPage';
import LeadsPage from './components/Leads/LeadsPage';
import PipelinePage from './components/CRM/PipelinePage';
import ImportPage from './components/Import/ImportPage';
import DashboardPage from './components/Dashboard/DashboardPage';
import CallbacksPage from './components/Callbacks/CallbacksPage';
import PhoneSettingsPage from './components/Settings/PhoneSettingsPage';
import { api } from './api/client';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'dialer', label: 'Dialer', icon: PhoneCall },
  { id: 'leads', label: 'Leads', icon: Users },
  { id: 'pipeline', label: 'Pipeline', icon: Layout },
  { id: 'callbacks', label: 'Callbacks', icon: Calendar },
  { id: 'import', label: 'Import', icon: Upload },
  { id: 'settings', label: 'Phone Setup', icon: Settings },
];

const METHOD_LABELS = {
  googlevoice: 'Google Voice',
  adb: 'ADB (USB)',
  tel: 'Phone Link',
};

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [phoneStatus, setPhoneStatus] = useState(null);

  useEffect(() => {
    api.getPhoneStatus().then(setPhoneStatus).catch(() => {});
  }, []);

  const isConnected = phoneStatus?.googlevoice || phoneStatus?.adb;
  const activeMethod = phoneStatus?.googlevoice ? 'googlevoice' : phoneStatus?.adb ? 'adb' : 'tel';

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard': return <DashboardPage onNavigate={setActivePage} />;
      case 'dialer': return <DialerPage phoneStatus={phoneStatus} />;
      case 'leads': return <LeadsPage />;
      case 'pipeline': return <PipelinePage />;
      case 'callbacks': return <CallbacksPage />;
      case 'import': return <ImportPage onComplete={() => setActivePage('leads')} />;
      case 'settings': return <PhoneSettingsPage />;
      default: return <DashboardPage onNavigate={setActivePage} />;
    }
  };

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          Dial<span>Pro</span>
        </div>
        <nav className="sidebar-nav">
          {NAV_ITEMS.map(item => (
            <button
              key={item.id}
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              onClick={() => setActivePage(item.id)}
            >
              <item.icon />
              {item.label}
            </button>
          ))}
        </nav>
        <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', fontSize: 11, color: 'var(--text-muted)' }}>
          {isConnected ? (
            <span style={{ color: 'var(--green)' }}>{METHOD_LABELS[activeMethod]} Connected</span>
          ) : (
            <span>Phone: tel: links</span>
          )}
        </div>
      </aside>
      <main className="main-content">
        {renderPage()}
      </main>
    </div>
  );
}
