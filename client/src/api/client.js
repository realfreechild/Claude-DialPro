const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

export const api = {
  // Leads
  getLeads: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/leads?${q}`);
  },
  getLead: (id) => request(`/leads/${id}`),
  createLead: (data) => request('/leads', { method: 'POST', body: JSON.stringify(data) }),
  updateLead: (id, data) => request(`/leads/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteLead: (id) => request(`/leads/${id}`, { method: 'DELETE' }),
  bulkUpdateLeads: (lead_ids, updates) => request('/leads/bulk-update', { method: 'POST', body: JSON.stringify({ lead_ids, updates }) }),

  // Calls
  logCall: (data) => request('/calls', { method: 'POST', body: JSON.stringify(data) }),
  getCalls: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/calls?${q}`);
  },

  // Sessions
  startSession: (data) => request('/sessions', { method: 'POST', body: JSON.stringify(data) }),
  getSession: (id) => request(`/sessions/${id}`),
  updateSession: (id, data) => request(`/sessions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  nextLead: (id) => request(`/sessions/${id}/next-lead`, { method: 'POST' }),
  skipLead: (id) => request(`/sessions/${id}/skip-lead`, { method: 'POST' }),
  getSessions: () => request('/sessions'),

  // Notes
  addNote: (data) => request('/notes', { method: 'POST', body: JSON.stringify(data) }),
  getNotes: (lead_id) => request(`/notes?lead_id=${lead_id}`),
  updateNote: (id, content) => request(`/notes/${id}`, { method: 'PUT', body: JSON.stringify({ content }) }),
  deleteNote: (id) => request(`/notes/${id}`, { method: 'DELETE' }),

  // Import
  uploadFile: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${BASE}/import/upload`, { method: 'POST', body: formData });
    if (!res.ok) throw new Error((await res.json()).error);
    return res.json();
  },
  confirmImport: (data, mapping) => request('/import/confirm', { method: 'POST', body: JSON.stringify({ data, mapping }) }),

  // Phone
  makeCall: (phone_number, method = 'googlevoice') => request('/phone/call', { method: 'POST', body: JSON.stringify({ phone_number, method }) }),
  getPhoneStatus: () => request('/phone/status'),

  // Google Voice
  launchGoogleVoice: () => request('/phone/google-voice/launch', { method: 'POST' }),
  closeGoogleVoice: () => request('/phone/google-voice/close', { method: 'POST' }),
  minimizeGoogleVoice: () => request('/phone/google-voice/minimize', { method: 'POST' }),
  getGoogleVoiceStatus: () => request('/phone/google-voice/status'),

  // Callbacks
  getCallbacks: (upcoming = true) => request(`/callbacks?upcoming=${upcoming}`),
  createCallback: (data) => request('/callbacks', { method: 'POST', body: JSON.stringify(data) }),
  completeCallback: (id) => request(`/callbacks/${id}/complete`, { method: 'PUT' }),

  // Stats
  getStats: () => request('/stats'),
};
