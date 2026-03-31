const express = require('express');
const router = express.Router();
const { getDB } = require('../db');

// POST /api/calls - Log a call
router.post('/', (req, res) => {
  try {
    const { lead_id, session_id, call_number, disposition, duration_seconds, notes } = req.body;
    if (!lead_id) return res.status(400).json({ error: 'lead_id is required' });

    const now = new Date().toISOString();
    const result = getDB().prepare(`
      INSERT INTO calls (lead_id, session_id, call_number, disposition, duration_seconds, started_at, ended_at, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(lead_id, session_id || null, call_number || 1, disposition || null, duration_seconds || 0, now, now, notes || null);

    // Update lead pipeline_stage based on disposition
    if (disposition) {
      let newStage = null;
      if (['Interested', 'Callback'].includes(disposition)) newStage = 'Contacted';
      else if (disposition === 'Not Interested') newStage = 'Lost';
      else if (disposition === 'Do Not Call') newStage = 'Lost';

      if (newStage) {
        const lead = getDB().prepare('SELECT pipeline_stage FROM leads WHERE id = ?').get(lead_id);
        // Only advance stage, never go backward (except to Lost)
        const stageOrder = ['New', 'Contacted', 'Quoted', 'Application', 'Closed', 'Lost'];
        const currentIdx = stageOrder.indexOf(lead?.pipeline_stage);
        const newIdx = stageOrder.indexOf(newStage);
        if (newStage === 'Lost' || newIdx > currentIdx) {
          getDB().prepare('UPDATE leads SET pipeline_stage = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(newStage, lead_id);
        }
      }
    }

    // Update session stats if part of a session
    if (session_id) {
      getDB().prepare('UPDATE dial_sessions SET calls_made = calls_made + 1 WHERE id = ?').run(session_id);
    }

    const call = getDB().prepare('SELECT * FROM calls WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(call);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/calls - Get calls with optional filter
router.get('/', (req, res) => {
  try {
    const { lead_id, session_id, disposition } = req.query;
    let sql = 'SELECT c.*, l.first_name, l.last_name, l.phone FROM calls c JOIN leads l ON c.lead_id = l.id WHERE 1=1';
    const params = [];

    if (lead_id) { sql += ' AND c.lead_id = ?'; params.push(lead_id); }
    if (session_id) { sql += ' AND c.session_id = ?'; params.push(session_id); }
    if (disposition) { sql += ' AND c.disposition = ?'; params.push(disposition); }

    sql += ' ORDER BY c.created_at DESC LIMIT 200';
    const calls = getDB().prepare(sql).all(...params);
    res.json(calls);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/calls/:id - Update call
router.put('/:id', (req, res) => {
  try {
    const { disposition, notes, duration_seconds } = req.body;
    const updates = [];
    const params = [];

    if (disposition !== undefined) { updates.push('disposition = ?'); params.push(disposition); }
    if (notes !== undefined) { updates.push('notes = ?'); params.push(notes); }
    if (duration_seconds !== undefined) { updates.push('duration_seconds = ?'); params.push(duration_seconds); }

    if (updates.length === 0) return res.status(400).json({ error: 'No fields to update' });
    params.push(req.params.id);

    getDB().prepare(`UPDATE calls SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    const call = getDB().prepare('SELECT * FROM calls WHERE id = ?').get(req.params.id);
    res.json(call);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
