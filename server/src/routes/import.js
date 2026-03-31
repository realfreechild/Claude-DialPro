const express = require('express');
const router = express.Router();
const multer = require('multer');
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');
const { getDB } = require('../db');

const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({ dest: uploadsDir, limits: { fileSize: 50 * 1024 * 1024 } });

// POST /api/import/upload - Upload and parse CSV/Excel file
router.post('/upload', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const workbook = XLSX.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const data = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });

    if (data.length === 0) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: 'File is empty or has no readable data' });
    }

    const columns = Object.keys(data[0]);
    const preview = data.slice(0, 5);

    // Clean up temp file
    fs.unlinkSync(req.file.path);

    res.json({
      columns,
      preview,
      total_rows: data.length,
      all_data: data
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/import/confirm - Import leads with column mapping
router.post('/confirm', (req, res) => {
  try {
    const { data, mapping } = req.body;
    if (!data || !mapping) return res.status(400).json({ error: 'data and mapping required' });

    const insert = getDB().prepare(`
      INSERT INTO leads (first_name, last_name, phone, phone2, email, address, city, state, zip, dob, age, gender, source, pipeline_stage, priority)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', 'Normal')
    `);

    const importMany = getDB().transaction((rows) => {
      let imported = 0;
      let skipped = 0;
      for (const row of rows) {
        const firstName = row[mapping.first_name] || '';
        const lastName = row[mapping.last_name] || '';
        const phone = String(row[mapping.phone] || '').replace(/[^\d+]/g, '');

        if (!firstName && !lastName) { skipped++; continue; }
        if (!phone || phone.length < 7) { skipped++; continue; }

        // Check for duplicate phone
        const existing = getDB().prepare('SELECT id FROM leads WHERE phone = ?').get(phone);
        if (existing) { skipped++; continue; }

        insert.run(
          firstName, lastName, phone,
          mapping.phone2 ? String(row[mapping.phone2] || '').replace(/[^\d+]/g, '') || null : null,
          row[mapping.email] || null,
          row[mapping.address] || null,
          row[mapping.city] || null,
          row[mapping.state] || null,
          row[mapping.zip] || null,
          row[mapping.dob] || null,
          row[mapping.age] ? parseInt(row[mapping.age]) || null : null,
          row[mapping.gender] || null,
          row[mapping.source] || null
        );
        imported++;
      }
      return { imported, skipped };
    });

    const result = importMany(data);
    res.json({ success: true, ...result, total: data.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
