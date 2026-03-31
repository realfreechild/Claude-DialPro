const express = require('express');
const router = express.Router();
const { getDB } = require('../db');

// POST /api/sessions - Start new dialing session
router.post('/', (req, res) => {
  try {
    const { name, filter_criteria } = req.body;

    // Build lead query based on filter
    const filter = filter_criteria || {};
    let leadSql = 'SELECT id FROM leads WHERE 1=1';
    const leadParams = [];

    if (filter.pipeline_stage && filter.pipeline_stage !== 'All') {
      leadSql += ' AND pipeline_stage = ?';
      leadParams.push(filter.pipeline_stage);
    }
    if (filter.priority && filter.priority !== 'All') {
      leadSql += ' AND priority = ?';
      leadParams.push(filter.priority);
    }
    if (filter.source) {
      leadSql += ' AND source = ?';
      leadParams.push(filter.source);
    }
    // Exclude Do Not Call leads
    leadSql += ` AND id NOT IN (
      SELECT DISTINCT lead_id FROM calls WHERE disposition = 'Do Not Call'
    )`;
    leadSql += ' ORDER BY priority DESC, created_at ASC';

    const leads = getDB().prepare(leadSql).all(...leadParams);
    const leadIds = leads.map(l => l.id);

    if (leadIds.length === 0) {
      return res.status(400).json({ error: 'No leads match the filter criteria' });
    }

    const result = getDB().prepare(`
      INSERT INTO dial_sessions (name, status, filter_criteria, total_leads, current_lead_id, current_lead_index, lead_ids)
      VALUES (?, 'active', ?, ?, ?, 0, ?)
    `).run(
      name || `Session ${new Date().toLocaleString()}`,
      JSON.stringify(filter),
      leadIds.length,
      leadIds[0],
      JSON.stringify(leadIds)
    );

    const session = getDB().prepare('SELECT * FROM dial_sessions WHERE id = ?').get(result.lastInsertRowid);
    const currentLead = getDB().prepare('SELECT * FROM leads WHERE id = ?').get(leadIds[0]);

    res.status(201).json({
      ...session,
      lead_ids: leadIds,
      current_lead: currentLead,
      calls_to_current: 0
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/sessions/:id - Get session details
router.get('/:id', (req, res) => {
  try {
    const session = getDB().prepare('SELECT * FROM dial_sessions WHERE id = ?').get(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const leadIds = JSON.parse(session.lead_ids || '[]');
    const currentLead = session.current_lead_id
      ? getDB().prepare('SELECT * FROM leads WHERE id = ?').get(session.current_lead_id)
      : null;

    // Count calls to current lead in this session
    const callsToCurrentCount = session.current_lead_id
      ? getDB().prepare('SELECT COUNT(*) as count FROM calls WHERE lead_id = ? AND session_id = ?')
          .get(session.current_lead_id, session.id)?.count || 0
      : 0;

    // Get recent calls for current lead
    const recentCalls = session.current_lead_id
      ? getDB().prepare('SELECT * FROM calls WHERE lead_id = ? ORDER BY created_at DESC LIMIT 10')
          .all(session.current_lead_id)
      : [];

    // Get notes for current lead
    const leadNotes = session.current_lead_id
      ? getDB().prepare('SELECT * FROM notes WHERE lead_id = ? ORDER BY created_at DESC LIMIT 5')
          .all(session.current_lead_id)
      : [];

    res.json({
      ...session,
      lead_ids: leadIds,
      current_lead: currentLead,
      calls_to_current: callsToCurrentCount,
      recent_calls: recentCalls,
      lead_notes: leadNotes
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/sessions/:id - Update session (pause/resume/end)
router.put('/:id', (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['active', 'paused', 'completed'];
    if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const updates = ['status = ?'];
    const params = [status];

    if (status === 'completed') {
      updates.push('ended_at = CURRENT_TIMESTAMP');
    }

    params.push(req.params.id);
    getDB().prepare(`UPDATE dial_sessions SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    const session = getDB().prepare('SELECT * FROM dial_sessions WHERE id = ?').get(req.params.id);
    res.json(session);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sessions/:id/next-lead - Advance to next lead (respecting double-dial)
router.post('/:id/next-lead', (req, res) => {
  try {
    const session = getDB().prepare('SELECT * FROM dial_sessions WHERE id = ?').get(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (session.status !== 'active') return res.status(400).json({ error: 'Session is not active' });

    const leadIds = JSON.parse(session.lead_ids || '[]');
    const currentIndex = session.current_lead_index;

    // Check how many calls made to current lead in this session
    const callsToCurrentCount = getDB().prepare(
      'SELECT COUNT(*) as count FROM calls WHERE lead_id = ? AND session_id = ?'
    ).get(session.current_lead_id, session.id)?.count || 0;

    let nextIndex = currentIndex;
    let nextLeadId = session.current_lead_id;
    let callNumber = callsToCurrentCount + 1;

    // If we've made 2+ calls to current lead, move to next
    if (callsToCurrentCount >= 2) {
      nextIndex = currentIndex + 1;
      if (nextIndex >= leadIds.length) {
        // Session complete
        getDB().prepare('UPDATE dial_sessions SET status = ?, ended_at = CURRENT_TIMESTAMP, leads_completed = ? WHERE id = ?')
          .run('completed', leadIds.length, session.id);
        return res.json({ completed: true, message: 'All leads have been dialed' });
      }
      nextLeadId = leadIds[nextIndex];
      callNumber = 1;

      // Update session
      getDB().prepare('UPDATE dial_sessions SET current_lead_id = ?, current_lead_index = ?, leads_completed = ? WHERE id = ?')
        .run(nextLeadId, nextIndex, nextIndex, session.id);
    }

    const currentLead = getDB().prepare('SELECT * FROM leads WHERE id = ?').get(nextLeadId);
    const recentCalls = getDB().prepare('SELECT * FROM calls WHERE lead_id = ? ORDER BY created_at DESC LIMIT 10').all(nextLeadId);
    const leadNotes = getDB().prepare('SELECT * FROM notes WHERE lead_id = ? ORDER BY created_at DESC LIMIT 5').all(nextLeadId);

    res.json({
      current_lead: currentLead,
      current_lead_index: nextIndex,
      total_leads: leadIds.length,
      call_number: callNumber,
      calls_to_current: callsToCurrentCount >= 2 ? 0 : callsToCurrentCount,
      recent_calls: recentCalls,
      lead_notes: leadNotes,
      completed: false
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sessions/:id/skip-lead - Skip current lead entirely
router.post('/:id/skip-lead', (req, res) => {
  try {
    const session = getDB().prepare('SELECT * FROM dial_sessions WHERE id = ?').get(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const leadIds = JSON.parse(session.lead_ids || '[]');
    const nextIndex = session.current_lead_index + 1;

    if (nextIndex >= leadIds.length) {
      getDB().prepare('UPDATE dial_sessions SET status = ?, ended_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run('completed', session.id);
      return res.json({ completed: true });
    }

    const nextLeadId = leadIds[nextIndex];
    getDB().prepare('UPDATE dial_sessions SET current_lead_id = ?, current_lead_index = ?, leads_completed = ? WHERE id = ?')
      .run(nextLeadId, nextIndex, nextIndex, session.id);

    const currentLead = getDB().prepare('SELECT * FROM leads WHERE id = ?').get(nextLeadId);
    res.json({ current_lead: currentLead, current_lead_index: nextIndex, total_leads: leadIds.length, call_number: 1, completed: false });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/sessions - List all sessions
router.get('/', (req, res) => {
  try {
    const sessions = getDB().prepare('SELECT * FROM dial_sessions ORDER BY started_at DESC LIMIT 50').all();
    res.json(sessions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
