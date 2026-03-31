import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Trash2, Edit3, Phone, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { api } from '../../api/client';

const STAGES = ['All', 'New', 'Contacted', 'Quoted', 'Application', 'Closed', 'Lost'];
const PRIORITIES = ['All', 'High', 'Normal', 'Low'];

export default function LeadsPage() {
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, per_page: 50, total_pages: 1 });
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [selectedLead, setSelectedLead] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [formData, setFormData] = useState({});

  const fetchLeads = useCallback(async (page = 1) => {
    try {
      const data = await api.getLeads({
        search, pipeline_stage: stageFilter, priority: priorityFilter,
        page, per_page: 50, sort_by: 'created_at', sort_dir: 'desc'
      });
      setLeads(data.leads);
      setPagination(data.pagination);
    } catch (err) {
      console.error(err);
    }
  }, [search, stageFilter, priorityFilter]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  const openDetail = async (lead) => {
    try {
      const full = await api.getLead(lead.id);
      setSelectedLead(full);
    } catch (err) { console.error(err); }
  };

  const openEditForm = (lead = null) => {
    if (lead) {
      setFormData({ ...lead });
      setEditingLead(lead);
    } else {
      setFormData({ first_name: '', last_name: '', phone: '', email: '', address: '', city: '', state: '', zip: '', dob: '', age: '', gender: '', source: '', pipeline_stage: 'New', priority: 'Normal' });
      setEditingLead(null);
    }
    setShowForm(true);
  };

  const saveLead = async () => {
    try {
      if (editingLead) {
        await api.updateLead(editingLead.id, formData);
      } else {
        await api.createLead(formData);
      }
      setShowForm(false);
      fetchLeads(pagination.page);
      if (selectedLead && editingLead?.id === selectedLead.id) {
        openDetail(selectedLead);
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const deleteLead = async (id) => {
    if (!confirm('Delete this lead? This cannot be undone.')) return;
    try {
      await api.deleteLead(id);
      fetchLeads(pagination.page);
      if (selectedLead?.id === id) setSelectedLead(null);
    } catch (err) { console.error(err); }
  };

  const stageClass = (stage) => `badge badge-${stage?.toLowerCase() || 'new'}`;

  return (
    <>
      <div className="page-header">
        <h1>Leads ({pagination.total})</h1>
        <button className="btn btn-primary" onClick={() => openEditForm()}>
          <Plus size={16} /> Add Lead
        </button>
      </div>

      <div className="page-body">
        {/* Filters */}
        <div className="flex gap-3 items-center mb-4">
          <div style={{ position: 'relative', flex: 1, maxWidth: 300 }}>
            <Search size={16} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input className="input" placeholder="Search leads..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 32 }} />
          </div>
          <select className="select" style={{ width: 140 }} value={stageFilter} onChange={e => setStageFilter(e.target.value)}>
            {STAGES.map(s => <option key={s} value={s}>{s === 'All' ? 'All Stages' : s}</option>)}
          </select>
          <select className="select" style={{ width: 130 }} value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)}>
            {PRIORITIES.map(p => <option key={p} value={p}>{p === 'All' ? 'All Priorities' : p}</option>)}
          </select>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: selectedLead ? '1fr 400px' : '1fr', gap: 0 }}>
          {/* Lead Table */}
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Stage</th>
                  <th>Priority</th>
                  <th>Source</th>
                  <th>Added</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {leads.map(lead => (
                  <tr key={lead.id} onClick={() => openDetail(lead)} style={selectedLead?.id === lead.id ? { background: 'var(--accent-bg)' } : {}}>
                    <td style={{ fontWeight: 500 }}>{lead.first_name} {lead.last_name}</td>
                    <td style={{ fontVariantNumeric: 'tabular-nums' }}>{lead.phone}</td>
                    <td className="text-muted">{lead.email || '-'}</td>
                    <td><span className={stageClass(lead.pipeline_stage)}>{lead.pipeline_stage}</span></td>
                    <td><span className={`badge badge-${lead.priority?.toLowerCase()}`}>{lead.priority}</span></td>
                    <td className="text-muted">{lead.source || '-'}</td>
                    <td className="text-muted text-xs">{new Date(lead.created_at).toLocaleDateString()}</td>
                    <td>
                      <div className="flex gap-2" onClick={e => e.stopPropagation()}>
                        <button className="btn btn-icon btn-sm btn-secondary" onClick={() => openEditForm(lead)} title="Edit"><Edit3 size={14} /></button>
                        <button className="btn btn-icon btn-sm btn-danger" onClick={() => deleteLead(lead.id)} title="Delete"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {leads.length === 0 && (
              <div className="empty-state">
                <h3>No leads found</h3>
                <p className="text-muted">Try adjusting your filters or import some leads.</p>
              </div>
            )}

            {/* Pagination */}
            {pagination.total_pages > 1 && (
              <div className="flex items-center justify-between mt-4">
                <span className="text-sm text-muted">
                  Showing {((pagination.page - 1) * pagination.per_page) + 1}-{Math.min(pagination.page * pagination.per_page, pagination.total)} of {pagination.total}
                </span>
                <div className="flex gap-2">
                  <button className="btn btn-sm btn-secondary" disabled={pagination.page <= 1} onClick={() => fetchLeads(pagination.page - 1)}>
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <button className="btn btn-sm btn-secondary" disabled={pagination.page >= pagination.total_pages} onClick={() => fetchLeads(pagination.page + 1)}>
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Detail Panel */}
          {selectedLead && (
            <div style={{ borderLeft: '1px solid var(--border)', padding: '16px 20px', background: 'var(--bg-secondary)', overflowY: 'auto' }}>
              <div className="flex justify-between items-center mb-4">
                <h3 style={{ fontSize: 16 }}>{selectedLead.first_name} {selectedLead.last_name}</h3>
                <button className="btn btn-icon btn-sm btn-secondary" onClick={() => setSelectedLead(null)}><X size={14} /></button>
              </div>
              <div className="flex flex-col gap-3">
                <div><span className="text-xs text-muted">Phone</span><div style={{ fontSize: 16, color: 'var(--accent)' }}>{selectedLead.phone}</div></div>
                {selectedLead.email && <div><span className="text-xs text-muted">Email</span><div>{selectedLead.email}</div></div>}
                <div className="flex gap-2">
                  <span className={stageClass(selectedLead.pipeline_stage)}>{selectedLead.pipeline_stage}</span>
                  <span className={`badge badge-${selectedLead.priority?.toLowerCase()}`}>{selectedLead.priority}</span>
                </div>
                {selectedLead.address && <div><span className="text-xs text-muted">Address</span><div>{selectedLead.address}, {selectedLead.city} {selectedLead.state} {selectedLead.zip}</div></div>}

                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 4 }}>
                  <h4 className="text-xs text-muted mb-2" style={{ textTransform: 'uppercase' }}>Recent Calls ({selectedLead.calls?.length || 0})</h4>
                  {selectedLead.calls?.slice(0, 5).map(call => (
                    <div key={call.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
                      <div className="flex justify-between">
                        <span>{call.disposition || 'N/A'}</span>
                        <span className="text-muted">{new Date(call.created_at).toLocaleDateString()}</span>
                      </div>
                      {call.notes && <div className="text-muted mt-2">{call.notes}</div>}
                    </div>
                  ))}
                  {(!selectedLead.calls || selectedLead.calls.length === 0) && <p className="text-muted text-xs">No calls yet</p>}
                </div>

                <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 4 }}>
                  <h4 className="text-xs text-muted mb-2" style={{ textTransform: 'uppercase' }}>Notes ({selectedLead.notes?.length || 0})</h4>
                  {selectedLead.notes?.slice(0, 5).map(note => (
                    <div key={note.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
                      <div>{note.content}</div>
                      <div className="text-muted" style={{ fontSize: 10 }}>{new Date(note.created_at).toLocaleString()}</div>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 mt-2">
                  <button className="btn btn-sm btn-secondary" onClick={() => openEditForm(selectedLead)}><Edit3 size={14} /> Edit</button>
                  <button className="btn btn-sm btn-danger" onClick={() => deleteLead(selectedLead.id)}><Trash2 size={14} /> Delete</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Form Modal */}
      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ minWidth: 560 }}>
            <div className="modal-header">
              <h2>{editingLead ? 'Edit Lead' : 'Add New Lead'}</h2>
              <button className="btn btn-icon btn-secondary" onClick={() => setShowForm(false)}>&times;</button>
            </div>
            <div className="flex flex-col gap-3">
              <div className="form-row">
                <div className="form-group">
                  <label>First Name *</label>
                  <input className="input" value={formData.first_name || ''} onChange={e => setFormData(f => ({ ...f, first_name: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label>Last Name *</label>
                  <input className="input" value={formData.last_name || ''} onChange={e => setFormData(f => ({ ...f, last_name: e.target.value }))} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Phone *</label>
                  <input className="input" value={formData.phone || ''} onChange={e => setFormData(f => ({ ...f, phone: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input className="input" type="email" value={formData.email || ''} onChange={e => setFormData(f => ({ ...f, email: e.target.value }))} />
                </div>
              </div>
              <div className="form-group">
                <label>Address</label>
                <input className="input" value={formData.address || ''} onChange={e => setFormData(f => ({ ...f, address: e.target.value }))} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>City</label>
                  <input className="input" value={formData.city || ''} onChange={e => setFormData(f => ({ ...f, city: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label>State</label>
                  <input className="input" value={formData.state || ''} onChange={e => setFormData(f => ({ ...f, state: e.target.value }))} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>ZIP</label>
                  <input className="input" value={formData.zip || ''} onChange={e => setFormData(f => ({ ...f, zip: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label>Date of Birth</label>
                  <input className="input" type="date" value={formData.dob || ''} onChange={e => setFormData(f => ({ ...f, dob: e.target.value }))} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Age</label>
                  <input className="input" type="number" value={formData.age || ''} onChange={e => setFormData(f => ({ ...f, age: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label>Gender</label>
                  <select className="select" value={formData.gender || ''} onChange={e => setFormData(f => ({ ...f, gender: e.target.value }))}>
                    <option value="">-</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Pipeline Stage</label>
                  <select className="select" value={formData.pipeline_stage || 'New'} onChange={e => setFormData(f => ({ ...f, pipeline_stage: e.target.value }))}>
                    {['New', 'Contacted', 'Quoted', 'Application', 'Closed', 'Lost'].map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Priority</label>
                  <select className="select" value={formData.priority || 'Normal'} onChange={e => setFormData(f => ({ ...f, priority: e.target.value }))}>
                    <option>High</option>
                    <option>Normal</option>
                    <option>Low</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>Source</label>
                <input className="input" value={formData.source || ''} onChange={e => setFormData(f => ({ ...f, source: e.target.value }))} placeholder="e.g., Facebook Ads, Referral, Cold List" />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={saveLead}>{editingLead ? 'Update' : 'Create'} Lead</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
