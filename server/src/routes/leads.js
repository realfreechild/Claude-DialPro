const express = require('express');
const router = express.Router();
const { getDB } = require('../db');

// GET /api/leads - List leads with search, filter, pagination
router.get('/', (req, res) => {
  try {
    const { search, pipeline_stage, priority, sort_by, sort_dir, page, per_page } = req.query;
    let sql = 'SELECT * FROM leads WHERE 1=1';
    const params = [];

    if (search) {
      sql += ' AND (first_name LIKE ? OR last_name LIKE ? OR phone LIKE ? OR email LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }
    if (pipeline_stage && pipeline_stage !== 'All') {
      sql += ' AND pipeline_stage = ?';
      params.push(pipeline_stage);
    }
    if (priority && priority !== 'All') {
      sql += ' AND priority = ?';
      params.push(priority);
    }

    // Count total
    const countSql = sql.replace('SELECT *', 'SELECT COUNT(*) as total');
    const { total } = getDB().prepare(countSql).get(...params) || { total: 0 };

    // Sort
    const validSorts = ['first_name', 'last_name', 'created_at', 'updated_at', 'pipeline_stage', 'priority'];
    const sortField = validSorts.includes(sort_by) ? sort_by : 'created_at';
    const sortDirection = sort_dir === 'asc' ? 'ASC' : 'DESC';
    sql += ` ORDER BY ${sortField} ${sortDirection}`;

    // Paginate
    const limit = Math.min(parseInt(per_page) || 50, 200);
    const offset = ((parseInt(page) || 1) - 1) * limit;
    sql += ' LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const leads = getDB().prepare(sql).all(...params);

    res.json({
      leads,
      pagination: { total, page: parseInt(page) || 1, per_page: limit, total_pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/leads/:id - Get single lead with call history
router.get('/:id', (req, res) => {
  try {
    const lead = getDB().prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found' });

    const calls = getDB().prepare('SELECT * FROM calls WHERE lead_id = ? ORDER BY created_at DESC').all(req.params.id);
    const notes = getDB().prepare('SELECT * FROM notes WHERE lead_id = ? ORDER BY created_at DESC').all(req.params.id);
    const callbacks = getDB().prepare('SELECT * FROM callbacks WHERE lead_id = ? AND completed = 0 ORDER BY callback_time ASC').all(req.params.id);

    res.json({ ...lead, calls, notes, callbacks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/leads - Create new lead
router.post('/', (req, res) => {
  try {
    const { first_name, last_name, phone, phone2, email, address, city, state, zip, dob, age, gender, source, pipeline_stage, priority, tags, custom_fields } = req.body;

    if (!first_name || !last_name || !phone) {
      return res.status(400).json({ error: 'first_name, last_name, and phone are required' });
    }

    const result = getDB().prepare(`
      INSERT INTO leads (first_name, last_name, phone, phone2, email, address, city, state, zip, dob, age, gender, source, pipeline_stage, priority, tags, custom_fields)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      first_name, last_name, phone, phone2 || null, email || null,
      address || null, city || null, state || null, zip || null,
      dob || null, age || null, gender || null, source || null,
      pipeline_stage || 'New', priority || 'Normal',
      JSON.stringify(tags || []), JSON.stringify(custom_fields || {})
    );

    const lead = getDB().prepare('SELECT * FROM leads WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(lead);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/leads/:id - Update lead
router.put('/:id', (req, res) => {
  try {
    const existing = getDB().prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Lead not found' });

    const fields = ['first_name', 'last_name', 'phone', 'phone2', 'email', 'address', 'city', 'state', 'zip', 'dob', 'age', 'gender', 'source', 'pipeline_stage', 'priority', 'tags', 'custom_fields'];
    const updates = [];
    const params = [];

    for (const field of fields) {
      if (req.body[field] !== undefined) {
        updates.push(`${field} = ?`);
        const val = (field === 'tags' || field === 'custom_fields') ? JSON.stringify(req.body[field]) : req.body[field];
        params.push(val);
      }
    }

    if (updates.length === 0) return res.status(400).json({ error: 'No fields to update' });

    updates.push('updated_at = CURRENT_TIMESTAMP');
    params.push(req.params.id);

    getDB().prepare(`UPDATE leads SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    const lead = getDB().prepare('SELECT * FROM leads WHERE id = ?').get(req.params.id);
    res.json(lead);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/leads/:id
router.delete('/:id', (req, res) => {
  try {
    const result = getDB().prepare('DELETE FROM leads WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Lead not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/leads/bulk-update - Bulk update pipeline stage
router.post('/bulk-update', (req, res) => {
  try {
    const { lead_ids, updates } = req.body;
    if (!lead_ids || !lead_ids.length) return res.status(400).json({ error: 'lead_ids required' });

    const placeholders = lead_ids.map(() => '?').join(',');
    const setClauses = [];
    const params = [];

    if (updates.pipeline_stage) {
      setClauses.push('pipeline_stage = ?');
      params.push(updates.pipeline_stage);
    }
    if (updates.priority) {
      setClauses.push('priority = ?');
      params.push(updates.priority);
    }

    setClauses.push('updated_at = CURRENT_TIMESTAMP');
    params.push(...lead_ids);

    getDB().prepare(`UPDATE leads SET ${setClauses.join(', ')} WHERE id IN (${placeholders})`).run(...params);
    res.json({ success: true, updated: lead_ids.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
