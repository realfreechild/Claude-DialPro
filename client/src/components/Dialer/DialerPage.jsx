import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Phone, PhoneCall, PhoneOff, Pause, Play, SkipForward, Clock, User, MapPin, Mail, Hash, FileText, ChevronRight, Zap, Hand } from 'lucide-react';
import { api } from '../../api/client';

const DISPOSITIONS = [
  { id: 'No Answer', label: 'No Answer', color: 'var(--text-muted)' },
  { id: 'Voicemail', label: 'Voicemail', color: 'var(--yellow)' },
  { id: 'Callback', label: 'Callback', color: 'var(--accent)' },
  { id: 'Interested', label: 'Interested', color: 'var(--green)' },
  { id: 'Not Interested', label: 'Not Interested', color: 'var(--orange)' },
  { id: 'Do Not Call', label: 'Do Not Call', color: 'var(--red)' },
];

const PIPELINE_STAGES = ['New', 'Contacted', 'Quoted', 'Application', 'Closed', 'Lost'];
const RING_TIMEOUT = 30;    // seconds before auto-ending unanswered call
const AUTO_DIAL_DELAY = 4;  // seconds countdown before next auto-dial

export default function DialerPage({ phoneStatus }) {
  const [session, setSession] = useState(null);
  const [currentLead, setCurrentLead] = useState(null);
  const [callNumber, setCallNumber] = useState(1);
  const [callsToCurrentLead, setCallsToCurrentLead] = useState(0);
  const [isCalling, setIsCalling] = useState(false);
  const [callTimer, setCallTimer] = useState(0);
  const [selectedDispo, setSelectedDispo] = useState(null);
  const [callNotes, setCallNotes] = useState('');
  const [showDispoForm, setShowDispoForm] = useState(false);
  const [recentCalls, setRecentCalls] = useState([]);
  const [leadNotes, setLeadNotes] = useState([]);
  const [sessionFilter, setSessionFilter] = useState({ pipeline_stage: 'All' });
  const [showStartModal, setShowStartModal] = useState(false);
  const [callbackDate, setCallbackDate] = useState('');
  const [callbackNotes, setCallbackNotes] = useState('');
  const [autoMode, setAutoMode] = useState(true);
  const [answered, setAnswered] = useState(false);
  const [autoCountdown, setAutoCountdown] = useState(null);
  const timerRef = useRef(null);
  const ringTimeoutRef = useRef(null);
  const autoCountdownRef = useRef(null);

  // Call timer
  useEffect(() => {
    if (isCalling) {
      timerRef.current = setInterval(() => setCallTimer(t => t + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [isCalling]);

  // Auto-end call after RING_TIMEOUT if not answered (auto mode)
  useEffect(() => {
    if (isCalling && autoMode && !answered) {
      ringTimeoutRef.current = setTimeout(() => {
        autoEndCall();
      }, RING_TIMEOUT * 1000);
    }
    return () => clearTimeout(ringTimeoutRef.current);
  }, [isCalling, autoMode, answered]);

  const formatTime = (s) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  const getCallMethod = () => {
    if (phoneStatus?.googlevoice && phoneStatus?.googlevoice_details?.loggedIn) return 'googlevoice';
    if (phoneStatus?.adb) return 'adb';
    return 'tel';
  };

  const refreshSessionData = useCallback(async (sessionId) => {
    try {
      const data = await api.getSession(sessionId);
      setSession(data);
      setCurrentLead(data.current_lead);
      setCallsToCurrentLead(data.calls_to_current || 0);
      setCallNumber((data.calls_to_current || 0) + 1);
      setRecentCalls(data.recent_calls || []);
      setLeadNotes(data.lead_notes || []);
    } catch (err) {
      console.error('Failed to refresh session:', err);
    }
  }, []);

  const startSession = async () => {
    try {
      const data = await api.startSession({
        name: `Dial Session - ${new Date().toLocaleString()}`,
        filter_criteria: sessionFilter
      });
      setSession(data);
      setCurrentLead(data.current_lead);
      setCallNumber(1);
      setCallsToCurrentLead(0);
      setShowStartModal(false);
      setShowDispoForm(false);
      setSelectedDispo(null);
      setCallNotes('');
    } catch (err) {
      alert(err.message);
    }
  };

  const makeCall = async () => {
    if (!currentLead) return;
    setIsCalling(true);
    setCallTimer(0);
    setAnswered(false);

    try {
      const method = getCallMethod();
      await api.makeCall(currentLead.phone, method);
    } catch (err) {
      console.error('Call failed:', err);
    }
  };

  const markAnswered = () => {
    clearTimeout(ringTimeoutRef.current);
    setAnswered(true);
  };

  const autoEndCall = async () => {
    clearTimeout(ringTimeoutRef.current);
    setIsCalling(false);
    setAnswered(false);

    // Auto-log as No Answer
    try {
      await api.logCall({
        lead_id: currentLead.id,
        session_id: session?.id,
        call_number: callNumber,
        disposition: 'No Answer',
        duration_seconds: callTimer,
        notes: ''
      });
    } catch (err) {
      console.error('Failed to log auto-call:', err);
    }

    // Auto-advance: if call 1, redial; if call 2, next lead
    if (autoMode && session) {
      startAutoDialCountdown();
    }
  };

  const startAutoDialCountdown = () => {
    setAutoCountdown(AUTO_DIAL_DELAY);
    let count = AUTO_DIAL_DELAY;
    autoCountdownRef.current = setInterval(async () => {
      count--;
      setAutoCountdown(count);
      if (count <= 0) {
        clearInterval(autoCountdownRef.current);
        setAutoCountdown(null);

        // Advance
        try {
          const next = await api.nextLead(session.id);
          if (next.completed) {
            alert('Session complete! All leads have been dialed.');
            setSession(null);
            setCurrentLead(null);
            return;
          }
          setCurrentLead(next.current_lead);
          setCallNumber(next.call_number);
          setCallsToCurrentLead(next.calls_to_current);
          setRecentCalls(next.recent_calls || []);
          setLeadNotes(next.lead_notes || []);
          setShowDispoForm(false);
          setSelectedDispo(null);
          setCallNotes('');

          // Auto-dial after a brief pause
          setTimeout(() => makeCall(), 500);
        } catch (err) {
          console.error('Auto-advance failed:', err);
        }
      }
    }, 1000);
  };

  const cancelAutoCountdown = () => {
    clearInterval(autoCountdownRef.current);
    setAutoCountdown(null);
  };

  const endCall = () => {
    clearTimeout(ringTimeoutRef.current);
    setIsCalling(false);
    setAnswered(false);
    setShowDispoForm(true);
  };

  const submitDisposition = async () => {
    if (!selectedDispo) return;

    try {
      await api.logCall({
        lead_id: currentLead.id,
        session_id: session?.id,
        call_number: callNumber,
        disposition: selectedDispo,
        duration_seconds: callTimer,
        notes: callNotes
      });

      if (callNotes.trim()) {
        await api.addNote({ lead_id: currentLead.id, content: callNotes });
      }

      if (selectedDispo === 'Callback' && callbackDate) {
        await api.createCallback({
          lead_id: currentLead.id,
          callback_time: callbackDate,
          notes: callbackNotes || callNotes
        });
      }

      setShowDispoForm(false);
      setSelectedDispo(null);
      setCallNotes('');
      setCallbackDate('');
      setCallbackNotes('');
      setCallTimer(0);

      if (session) {
        const next = await api.nextLead(session.id);
        if (next.completed) {
          alert('Session complete! All leads have been dialed.');
          setSession(null);
          setCurrentLead(null);
          return;
        }
        setCurrentLead(next.current_lead);
        setCallNumber(next.call_number);
        setCallsToCurrentLead(next.calls_to_current);
        setRecentCalls(next.recent_calls || []);
        setLeadNotes(next.lead_notes || []);
      }
    } catch (err) {
      console.error('Failed to log call:', err);
    }
  };

  const pauseSession = async () => {
    if (!session) return;
    cancelAutoCountdown();
    const newStatus = session.status === 'paused' ? 'active' : 'paused';
    await api.updateSession(session.id, { status: newStatus });
    setSession(prev => ({ ...prev, status: newStatus }));
  };

  const skipLead = async () => {
    if (!session) return;
    cancelAutoCountdown();
    try {
      const next = await api.skipLead(session.id);
      if (next.completed) {
        alert('Session complete!');
        setSession(null);
        setCurrentLead(null);
        return;
      }
      setCurrentLead(next.current_lead);
      setCallNumber(1);
      setCallsToCurrentLead(0);
      setShowDispoForm(false);
      setSelectedDispo(null);
      setCallNotes('');
      setIsCalling(false);
      setCallTimer(0);
      setAnswered(false);
    } catch (err) {
      console.error(err);
    }
  };

  const endSession = async () => {
    if (!session) return;
    cancelAutoCountdown();
    await api.updateSession(session.id, { status: 'completed' });
    setSession(null);
    setCurrentLead(null);
    setShowDispoForm(false);
    setIsCalling(false);
    setAnswered(false);
  };

  // No active session - show start screen
  if (!session) {
    return (
      <>
        <div className="page-header">
          <h1>Auto Dialer</h1>
        </div>
        <div className="page-body">
          <div className="empty-state">
            <Phone size={48} style={{ margin: '0 auto 16px', color: 'var(--accent)', display: 'block' }} />
            <h3>Ready to Dial</h3>
            <p className="text-muted mb-4">Start a new dialing session to begin calling your leads.</p>
            <button className="btn btn-primary btn-lg" onClick={() => setShowStartModal(true)}>
              <PhoneCall size={18} /> Start Dialing Session
            </button>
          </div>

          {showStartModal && (
            <div className="modal-overlay" onClick={() => setShowStartModal(false)}>
              <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                  <h2>Start Dialing Session</h2>
                  <button className="btn btn-icon btn-secondary" onClick={() => setShowStartModal(false)}>&times;</button>
                </div>

                <div className="form-group mb-4">
                  <label>Filter by Pipeline Stage</label>
                  <select className="select" value={sessionFilter.pipeline_stage} onChange={e => setSessionFilter(f => ({ ...f, pipeline_stage: e.target.value }))}>
                    <option value="All">All Stages</option>
                    {PIPELINE_STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>

                <div className="form-group mb-4">
                  <label>Filter by Priority</label>
                  <select className="select" value={sessionFilter.priority || 'All'} onChange={e => setSessionFilter(f => ({ ...f, priority: e.target.value }))}>
                    <option value="All">All Priorities</option>
                    <option value="High">High</option>
                    <option value="Normal">Normal</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div className="form-group mb-4">
                  <label>Dialing Mode</label>
                  <div className="flex gap-2">
                    <button
                      className={`btn ${autoMode ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setAutoMode(true)}
                    >
                      <Zap size={14} /> Auto-Dial
                    </button>
                    <button
                      className={`btn ${!autoMode ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setAutoMode(false)}
                    >
                      <Hand size={14} /> Manual
                    </button>
                  </div>
                  <span className="text-xs text-muted" style={{ marginTop: 4 }}>
                    {autoMode
                      ? 'Auto mode: Calls ring for 30s, auto-logs "No Answer" and advances to next call.'
                      : 'Manual mode: You control when each call starts and ends.'}
                  </span>
                </div>

                <p className="text-sm text-muted mb-4">
                  Each lead will be called twice (double-dial) before moving to the next. Leads marked "Do Not Call" are automatically excluded.
                </p>

                <div className="modal-footer">
                  <button className="btn btn-secondary" onClick={() => setShowStartModal(false)}>Cancel</button>
                  <button className="btn btn-primary" onClick={startSession}>
                    <Phone size={16} /> Start Session
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </>
    );
  }

  // Active session
  const progressPct = session.total_leads > 0 ? ((session.current_lead_index || 0) / session.total_leads) * 100 : 0;

  return (
    <div className="dialer-container">
      {/* Auto-dial countdown overlay */}
      {autoCountdown !== null && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex',
          alignItems: 'center', justifyContent: 'center', zIndex: 2000, flexDirection: 'column', gap: 16
        }}>
          <div style={{ fontSize: 64, fontWeight: 800, color: 'var(--accent)' }}>{autoCountdown}</div>
          <div style={{ fontSize: 18, color: 'var(--text-secondary)' }}>
            {callNumber >= 2 ? 'Advancing to next lead...' : 'Re-dialing...'}
          </div>
          <button className="btn btn-secondary" onClick={() => { cancelAutoCountdown(); setShowDispoForm(true); }}>
            Cancel &mdash; Log Manually
          </button>
        </div>
      )}

      {/* Main Dialer Area */}
      <div className="dialer-main">
        {/* Session bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted">{session.name}</span>
            <span className={`badge ${session.status === 'active' ? 'badge-application' : 'badge-contacted'}`}>
              {session.status}
            </span>
            <button
              className={`btn btn-sm ${autoMode ? 'btn-success' : 'btn-secondary'}`}
              onClick={() => setAutoMode(!autoMode)}
              title={autoMode ? 'Switch to manual mode' : 'Switch to auto mode'}
            >
              {autoMode ? <><Zap size={12} /> Auto</> : <><Hand size={12} /> Manual</>}
            </button>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-sm btn-secondary" onClick={pauseSession}>
              {session.status === 'paused' ? <><Play size={14} /> Resume</> : <><Pause size={14} /> Pause</>}
            </button>
            <button className="btn btn-sm btn-danger" onClick={endSession}>End Session</button>
          </div>
        </div>

        {/* Progress */}
        <div className="session-progress">
          <span className="text-xs text-muted">Lead {(session.current_lead_index || 0) + 1} of {session.total_leads}</span>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
          <span className="text-xs text-muted">{Math.round(progressPct)}%</span>
        </div>

        {/* Lead Card */}
        {currentLead && (
          <div className="lead-card-large">
            <div className="flex items-center gap-3 mb-2">
              <span className={`badge badge-${currentLead.pipeline_stage?.toLowerCase()}`}>{currentLead.pipeline_stage}</span>
              {currentLead.priority === 'High' && <span className="badge badge-high">HIGH</span>}
            </div>
            <div className="lead-name">{currentLead.first_name} {currentLead.last_name}</div>
            <div className="lead-phone">{formatPhone(currentLead.phone)}</div>
            <div className="lead-details">
              {currentLead.email && <div className="lead-detail"><span className="lead-detail-label">Email</span><span className="lead-detail-value">{currentLead.email}</span></div>}
              {currentLead.address && <div className="lead-detail"><span className="lead-detail-label">Address</span><span className="lead-detail-value">{currentLead.address}</span></div>}
              {(currentLead.city || currentLead.state || currentLead.zip) && (
                <div className="lead-detail"><span className="lead-detail-label">City/State</span><span className="lead-detail-value">{[currentLead.city, currentLead.state, currentLead.zip].filter(Boolean).join(', ')}</span></div>
              )}
              {currentLead.dob && <div className="lead-detail"><span className="lead-detail-label">DOB</span><span className="lead-detail-value">{currentLead.dob}</span></div>}
              {currentLead.age && <div className="lead-detail"><span className="lead-detail-label">Age</span><span className="lead-detail-value">{currentLead.age}</span></div>}
              {currentLead.gender && <div className="lead-detail"><span className="lead-detail-label">Gender</span><span className="lead-detail-value">{currentLead.gender}</span></div>}
              {currentLead.source && <div className="lead-detail"><span className="lead-detail-label">Source</span><span className="lead-detail-value">{currentLead.source}</span></div>}
            </div>
          </div>
        )}

        {/* Call Controls */}
        <div className="call-controls">
          <div className="call-indicator">
            Call <span>{callNumber}</span> of 2
            {autoMode && <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--green)' }}>(AUTO)</span>}
            {isCalling && <span style={{ marginLeft: 12, color: 'var(--red)' }}>{formatTime(callTimer)}</span>}
            {isCalling && autoMode && !answered && (
              <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-muted)' }}>
                (auto-end in {Math.max(0, RING_TIMEOUT - callTimer)}s)
              </span>
            )}
          </div>

          {!showDispoForm ? (
            <div className="flex gap-3 items-center" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
              {!isCalling ? (
                <>
                  <button className="btn-call" onClick={makeCall} disabled={session.status === 'paused'}>
                    <Phone size={20} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />
                    CALL {formatPhone(currentLead?.phone)}
                  </button>
                  <button className="btn btn-secondary" onClick={skipLead} title="Skip this lead">
                    <SkipForward size={16} /> Skip
                  </button>
                </>
              ) : (
                <div className="flex gap-3 items-center" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
                  {/* THEY ANSWERED button */}
                  {autoMode && !answered && (
                    <button
                      className="btn-call"
                      onClick={markAnswered}
                      style={{
                        background: 'var(--green)',
                        animation: 'pulse-green 1.5s infinite',
                        fontSize: 14,
                        padding: '12px 28px'
                      }}
                    >
                      <Phone size={18} style={{ display: 'inline', marginRight: 6, verticalAlign: 'middle' }} />
                      THEY ANSWERED
                    </button>
                  )}
                  {answered && (
                    <span className="badge badge-application" style={{ padding: '6px 14px', fontSize: 13 }}>
                      Connected - Timer running
                    </span>
                  )}
                  <button className="btn-call calling" onClick={endCall}>
                    <PhoneOff size={20} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />
                    END CALL ({formatTime(callTimer)})
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Disposition Form */
            <div className="card w-full" style={{ maxWidth: 500 }}>
              <h3 style={{ fontSize: 15, marginBottom: 12 }}>Call Disposition</h3>
              <div className="disposition-grid mb-4">
                {DISPOSITIONS.map(d => (
                  <button
                    key={d.id}
                    className={`dispo-btn ${selectedDispo === d.id ? 'selected' : ''}`}
                    onClick={() => setSelectedDispo(d.id)}
                    style={selectedDispo === d.id ? { borderColor: d.color, color: d.color } : {}}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              {selectedDispo === 'Callback' && (
                <div className="form-group mb-4">
                  <label>Callback Date/Time</label>
                  <input type="datetime-local" className="input" value={callbackDate} onChange={e => setCallbackDate(e.target.value)} />
                </div>
              )}

              <div className="form-group mb-4">
                <label>Notes</label>
                <textarea className="textarea" value={callNotes} onChange={e => setCallNotes(e.target.value)} placeholder="Add notes about this call..." />
              </div>

              <div className="flex gap-2 justify-between">
                <button className="btn btn-secondary" onClick={() => { setShowDispoForm(false); setSelectedDispo(null); }}>Cancel</button>
                <button className="btn btn-primary" onClick={submitDisposition} disabled={!selectedDispo}>
                  Save & Next <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Sidebar */}
      <div className="dialer-sidebar">
        <h3 style={{ fontSize: 14, marginBottom: 12, color: 'var(--text-secondary)' }}>Call History</h3>
        {recentCalls.length > 0 ? (
          <div className="flex flex-col gap-2">
            {recentCalls.map(call => (
              <div key={call.id} style={{ padding: '8px 10px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius)', fontSize: 12 }}>
                <div className="flex justify-between items-center">
                  <span style={{ color: 'var(--text-primary)' }}>{call.disposition || 'In Progress'}</span>
                  <span className="text-muted">{call.duration_seconds ? formatTime(call.duration_seconds) : '-'}</span>
                </div>
                {call.notes && <div className="text-muted mt-2" style={{ fontSize: 11 }}>{call.notes}</div>}
                <div className="text-muted" style={{ fontSize: 10, marginTop: 4 }}>{new Date(call.created_at).toLocaleString()}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted text-xs">No call history for this lead.</p>
        )}

        <h3 style={{ fontSize: 14, marginBottom: 12, marginTop: 24, color: 'var(--text-secondary)' }}>Lead Notes</h3>
        {leadNotes.length > 0 ? (
          <div className="flex flex-col gap-2">
            {leadNotes.map(note => (
              <div key={note.id} style={{ padding: '8px 10px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius)', fontSize: 12 }}>
                <div style={{ color: 'var(--text-primary)' }}>{note.content}</div>
                <div className="text-muted" style={{ fontSize: 10, marginTop: 4 }}>{new Date(note.created_at).toLocaleString()}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted text-xs">No notes for this lead.</p>
        )}
      </div>
    </div>
  );
}

function formatPhone(phone) {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `(${digits.slice(0,3)}) ${digits.slice(3,6)}-${digits.slice(6)}`;
  if (digits.length === 11) return `+${digits[0]} (${digits.slice(1,4)}) ${digits.slice(4,7)}-${digits.slice(7)}`;
  return phone;
}
