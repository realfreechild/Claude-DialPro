const express = require('express');
const router = express.Router();
const { getDB } = require('../db');

router.post('/', (req, res) => {
  try {
    const { lead_id, call_id, content } = req.body;
    if (!lead_id || !content) return res.status(400).json({ error: 'lead_id and content required' });

    const result = getDB().prepare('INSERT INTO notes (lead_id, call_id, content) VALUES (?, ?, ?)')
      .run(lead_id, call_id || null, content);
    const note = getDB().prepare('SELECT * FROM notes WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(note);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', (req, res) => {
  try {
    const { lead_id } = req.query;
    if (!lead_id) return res.status(400).json({ error: 'lead_id query param required' });
    const notes = getDB().prepare('SELECT * FROM notes WHERE lead_id = ? ORDER BY created_at DESC').all(lead_id);
    res.json(notes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const { content } = req.body;
    getDB().prepare('UPDATE notes SET content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(content, req.params.id);
    const note = getDB().prepare('SELECT * FROM notes WHERE id = ?').get(req.params.id);
    res.json(note);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    getDB().prepare('DELETE FROM notes WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
