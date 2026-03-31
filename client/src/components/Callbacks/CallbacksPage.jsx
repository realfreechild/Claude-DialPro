import React, { useState, useEffect } from 'react';
import { Check, Phone } from 'lucide-react';
import { api } from '../../api/client';

export default function CallbacksPage() {
  const [callbacks, setCallbacks] = useState([]);

  useEffect(() => {
    api.getCallbacks(false).then(setCallbacks).catch(console.error);
  }, []);

  const markComplete = async (id) => {
    await api.completeCallback(id);
    setCallbacks(cbs => cbs.filter(c => c.id !== id));
  };

  const callNow = (phone) => {
    window.open(`tel:${phone}`, '_self');
  };

  const now = new Date();

  return (
    <>
      <div className="page-header">
        <h1>Callbacks ({callbacks.length})</h1>
      </div>
      <div className="page-body">
        {callbacks.length > 0 ? (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Callback Time</th>
                <th>Notes</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {callbacks.map(cb => {
                const cbTime = new Date(cb.callback_time);
                const isPast = cbTime < now;
                return (
                  <tr key={cb.id}>
                    <td style={{ fontWeight: 500 }}>{cb.first_name} {cb.last_name}</td>
                    <td style={{ color: 'var(--accent)' }}>{cb.phone}</td>
                    <td style={{ color: isPast ? 'var(--red)' : 'var(--text-primary)' }}>
                      {cbTime.toLocaleString()}
                    </td>
                    <td className="text-muted">{cb.notes || '-'}</td>
                    <td>
                      {isPast ? <span className="badge badge-lost">Overdue</span> : <span className="badge badge-new">Upcoming</span>}
                    </td>
                    <td>
                      <div className="flex gap-2">
                        <button className="btn btn-sm btn-success" onClick={() => callNow(cb.phone)}><Phone size={14} /> Call</button>
                        <button className="btn btn-sm btn-secondary" onClick={() => markComplete(cb.id)}><Check size={14} /> Done</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <h3>No Callbacks Scheduled</h3>
            <p className="text-muted">Callbacks will appear here when you set them during calls.</p>
          </div>
        )}
      </div>
    </>
  );
}
