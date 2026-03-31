const express = require('express');
const router = express.Router();
const { getDB } = require('../db');

router.post('/', (req, res) => {
  try {
    const { lead_id, callback_time, notes } = req.body;
    if (!lead_id || !callback_time) return res.status(400).json({ error: 'lead_id and callback_time required' });

    const result = getDB().prepare('INSERT INTO callbacks (lead_id, callback_time, notes) VALUES (?, ?, ?)')
      .run(lead_id, callback_time, notes || null);
    const cb = getDB().prepare('SELECT c.*, l.first_name, l.last_name, l.phone FROM callbacks c JOIN leads l ON c.lead_id = l.id WHERE c.id = ?').get(result.lastInsertRowid);
    res.status(201).json(cb);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', (req, res) => {
  try {
    const { upcoming } = req.query;
    let sql = 'SELECT c.*, l.first_name, l.last_name, l.phone FROM callbacks c JOIN leads l ON c.lead_id = l.id WHERE c.completed = 0';
    if (upcoming === 'true') sql += ' AND c.callback_time >= datetime("now")';
    sql += ' ORDER BY c.callback_time ASC LIMIT 100';
    const callbacks = getDB().prepare(sql).all();
    res.json(callbacks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id/complete', (req, res) => {
  try {
    getDB().prepare('UPDATE callbacks SET completed = 1 WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
