import React, { useState, useEffect } from 'react';
import { Phone, Users, PhoneCall, Calendar, ArrowRight } from 'lucide-react';
import { api } from '../../api/client';

export default function DashboardPage({ onNavigate }) {
  const [stats, setStats] = useState(null);
  const [callbacks, setCallbacks] = useState([]);

  useEffect(() => {
    api.getStats().then(setStats).catch(console.error);
    api.getCallbacks(true).then(setCallbacks).catch(console.error);
  }, []);

  const stageColors = { New: 'var(--accent)', Contacted: 'var(--yellow)', Quoted: 'var(--purple)', Application: 'var(--green)', Closed: 'var(--green)', Lost: 'var(--red)' };

  return (
    <>
      <div className="page-header">
        <h1>Dashboard</h1>
        <button className="btn btn-primary" onClick={() => onNavigate('dialer')}>
          <PhoneCall size={16} /> Start Dialing
        </button>
      </div>
      <div className="page-body">
        <div className="stats-grid mb-4">
          <div className="stat-card">
            <div className="stat-value" style={{ color: 'var(--accent)' }}>{stats?.total_leads || 0}</div>
            <div className="stat-label">Total Leads</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{ color: 'var(--green)' }}>{stats?.today_calls || 0}</div>
            <div className="stat-label">Calls Today</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{ color: 'var(--purple)' }}>{stats?.total_calls || 0}</div>
            <div className="stat-label">Total Calls</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{ color: 'var(--yellow)' }}>{stats?.upcoming_callbacks || 0}</div>
            <div className="stat-label">Upcoming Callbacks</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div className="card">
            <h3 style={{ fontSize: 15, marginBottom: 16 }}>Pipeline Overview</h3>
            {stats?.leads_by_stage?.length > 0 ? (
              <div className="flex flex-col gap-2">
                {stats.leads_by_stage.map(s => (
                  <div key={s.pipeline_stage} className="flex items-center justify-between" style={{ padding: '8px 0' }}>
                    <span className="text-sm">{s.pipeline_stage}</span>
                    <div className="flex items-center gap-2">
                      <div style={{ width: 120, height: 6, background: 'var(--bg-tertiary)', borderRadius: 3 }}>
                        <div style={{ width: `${(s.count / stats.total_leads) * 100}%`, height: '100%', background: stageColors[s.pipeline_stage] || 'var(--accent)', borderRadius: 3 }} />
                      </div>
                      <span className="text-sm" style={{ width: 30, textAlign: 'right' }}>{s.count}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted text-sm">No leads yet. Import some to get started.</p>
            )}
          </div>

          <div className="card">
            <h3 style={{ fontSize: 15, marginBottom: 16 }}>Call Dispositions</h3>
            {stats?.calls_by_disposition?.length > 0 ? (
              <div className="flex flex-col gap-2">
                {stats.calls_by_disposition.map(d => (
                  <div key={d.disposition} className="flex items-center justify-between" style={{ padding: '8px 0' }}>
                    <span className="text-sm">{d.disposition}</span>
                    <span className="badge badge-normal">{d.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted text-sm">No calls logged yet.</p>
            )}
          </div>
        </div>

        {callbacks.length > 0 && (
          <div className="card mt-4">
            <div className="flex items-center justify-between mb-2">
              <h3 style={{ fontSize: 15 }}>Upcoming Callbacks</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => onNavigate('callbacks')}>
                View All <ArrowRight size={14} />
              </button>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Callback Time</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {callbacks.slice(0, 5).map(cb => (
                  <tr key={cb.id}>
                    <td>{cb.first_name} {cb.last_name}</td>
                    <td>{cb.phone}</td>
                    <td>{new Date(cb.callback_time).toLocaleString()}</td>
                    <td className="text-muted">{cb.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
