import React, { useState, useEffect, useRef } from 'react';
import { Phone, Wifi, WifiOff, Monitor, MinusSquare, X, RefreshCw, Check, AlertTriangle } from 'lucide-react';
import { api } from '../../api/client';

const METHOD_INFO = {
  googlevoice: {
    label: 'Google Voice (Recommended)',
    desc: 'Free calling via Google Voice in a browser window. Works on any computer — no phone connection needed.',
    badge: 'FREE',
    badgeColor: 'var(--green)',
  },
  tel: {
    label: 'Phone Link / tel: links',
    desc: 'Uses Windows Phone Link or your default phone handler. Requires Phone Link to be set up with your Android phone.',
    badge: 'WINDOWS',
    badgeColor: 'var(--accent)',
  },
  adb: {
    label: 'ADB (Android Debug Bridge)',
    desc: 'Direct USB control of an Android phone. Requires Developer Mode and USB debugging enabled.',
    badge: 'ADVANCED',
    badgeColor: 'var(--purple)',
  },
};

export default function PhoneSettingsPage() {
  const [phoneStatus, setPhoneStatus] = useState(null);
  const [gvStatus, setGvStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const pollRef = useRef(null);

  const fetchStatus = async () => {
    try {
      const s = await api.getPhoneStatus();
      setPhoneStatus(s);
      if (s.googlevoice_details) setGvStatus(s.googlevoice_details);
    } catch (err) {
      console.error('Status fetch failed:', err);
    }
  };

  useEffect(() => {
    fetchStatus();
    return () => clearInterval(pollRef.current);
  }, []);

  const launchGV = async () => {
    setLoading(true);
    setError(null);
    try {
      await api.launchGoogleVoice();
      // Start polling for login status
      pollRef.current = setInterval(async () => {
        try {
          const s = await api.getGoogleVoiceStatus();
          setGvStatus(s);
          if (s.loggedIn) {
            clearInterval(pollRef.current);
            // Auto-minimize once logged in
            try { await api.minimizeGoogleVoice(); } catch {}
          }
        } catch {}
      }, 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const closeGV = async () => {
    clearInterval(pollRef.current);
    try {
      await api.closeGoogleVoice();
      setGvStatus(null);
    } catch (err) {
      setError(err.message);
    }
    fetchStatus();
  };

  const minimizeGV = async () => {
    try { await api.minimizeGoogleVoice(); } catch {}
  };

  const isGVRunning = gvStatus?.browserRunning;
  const isGVLoggedIn = gvStatus?.loggedIn;

  return (
    <>
      <div className="page-header">
        <h1>Phone Setup</h1>
        <button className="btn btn-sm btn-secondary" onClick={fetchStatus}>
          <RefreshCw size={14} /> Refresh Status
        </button>
      </div>
      <div className="page-body" style={{ maxWidth: 700 }}>
        {/* Status Banner */}
        {isGVRunning && (
          <div className="card mb-4" style={{
            borderColor: isGVLoggedIn ? 'var(--green)' : 'var(--yellow)',
            background: isGVLoggedIn ? 'var(--green-bg)' : 'var(--yellow-bg)'
          }}>
            <div className="flex items-center gap-3">
              {isGVLoggedIn ? (
                <>
                  <Check size={20} style={{ color: 'var(--green)' }} />
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--green)' }}>Google Voice Connected</div>
                    <div className="text-xs text-muted">Ready to make calls. The browser window has been minimized.</div>
                  </div>
                </>
              ) : (
                <>
                  <AlertTriangle size={20} style={{ color: 'var(--yellow)' }} />
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--yellow)' }}>Google Voice Browser Open</div>
                    <div className="text-xs text-muted">Please sign into your Google account in the browser window that opened.</div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="card mb-4" style={{ borderColor: 'var(--red)', background: 'var(--red-bg)' }}>
            <div className="text-sm" style={{ color: 'var(--red)' }}>{error}</div>
          </div>
        )}

        {/* Google Voice Section */}
        <div className="card mb-4">
          <div className="flex items-center gap-3 mb-4">
            <Phone size={20} style={{ color: 'var(--green)' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600 }}>{METHOD_INFO.googlevoice.label}</div>
              <div className="text-xs text-muted">{METHOD_INFO.googlevoice.desc}</div>
            </div>
            <span className="badge" style={{ background: 'var(--green-bg)', color: 'var(--green)' }}>
              {METHOD_INFO.googlevoice.badge}
            </span>
          </div>

          <div className="flex gap-2" style={{ flexWrap: 'wrap' }}>
            {!isGVRunning ? (
              <button className="btn btn-primary" onClick={launchGV} disabled={loading}>
                <Monitor size={14} /> {loading ? 'Launching...' : 'Launch Google Voice'}
              </button>
            ) : (
              <>
                <button className="btn btn-secondary" onClick={minimizeGV}>
                  <MinusSquare size={14} /> Minimize
                </button>
                <button className="btn btn-danger" onClick={closeGV}>
                  <X size={14} /> Close Browser
                </button>
              </>
            )}
          </div>

          <div style={{ marginTop: 16, padding: 12, background: 'var(--bg-tertiary)', borderRadius: 'var(--radius)', fontSize: 12, color: 'var(--text-secondary)' }}>
            <strong>How it works:</strong> DialPro opens Google Voice in a small browser window. Sign in once, and it stays logged in between sessions.
            When you click "Call" in the dialer, DialPro automatically enters the number and initiates the call through Google Voice.
          </div>
        </div>

        {/* Phone Link Section */}
        <div className="card mb-4" style={{ opacity: 0.8 }}>
          <div className="flex items-center gap-3 mb-2">
            <Wifi size={20} style={{ color: 'var(--accent)' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600 }}>{METHOD_INFO.tel.label}</div>
              <div className="text-xs text-muted">{METHOD_INFO.tel.desc}</div>
            </div>
            <span className="badge badge-new">{METHOD_INFO.tel.badge}</span>
          </div>
          <div className="text-xs text-muted">
            Status: {phoneStatus?.phonelink_installed ? 'Phone Link installed' : 'Phone Link not detected'}
          </div>
        </div>

        {/* ADB Section */}
        <div className="card mb-4" style={{ opacity: 0.8 }}>
          <div className="flex items-center gap-3 mb-2">
            <Monitor size={20} style={{ color: 'var(--purple)' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600 }}>{METHOD_INFO.adb.label}</div>
              <div className="text-xs text-muted">{METHOD_INFO.adb.desc}</div>
            </div>
            <span className="badge" style={{ background: 'var(--purple-bg)', color: 'var(--purple)' }}>
              {METHOD_INFO.adb.badge}
            </span>
          </div>
          <div className="text-xs text-muted">
            Status: {phoneStatus?.adb ? `Connected (${phoneStatus.adb_devices?.join(', ')})` : 'No device detected'}
          </div>
        </div>

        {/* iOS tip */}
        <div className="card" style={{ background: 'var(--accent-bg)', borderColor: 'var(--accent)' }}>
          <div className="text-sm" style={{ color: 'var(--accent)' }}>
            <strong>iPhone users:</strong> Google Voice is the recommended method. It works entirely through the browser — no phone connection needed. Just sign up for a free Google Voice number at voice.google.com.
          </div>
        </div>
      </div>
    </>
  );
}
