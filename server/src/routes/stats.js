const express = require('express');
const router = express.Router();
const { getDB } = require('../db');

router.get('/', (req, res) => {
  try {
    const totalLeads = getDB().prepare('SELECT COUNT(*) as count FROM leads').get().count;
    const byStage = getDB().prepare('SELECT pipeline_stage, COUNT(*) as count FROM leads GROUP BY pipeline_stage').all();
    const totalCalls = getDB().prepare('SELECT COUNT(*) as count FROM calls').get().count;
    const byDisposition = getDB().prepare('SELECT disposition, COUNT(*) as count FROM calls WHERE disposition IS NOT NULL GROUP BY disposition').all();
    const todayCalls = getDB().prepare("SELECT COUNT(*) as count FROM calls WHERE date(created_at) = date('now')").get().count;
    const upcomingCallbacks = getDB().prepare("SELECT COUNT(*) as count FROM callbacks WHERE completed = 0 AND callback_time >= datetime('now')").get().count;

    res.json({
      total_leads: totalLeads,
      leads_by_stage: byStage,
      total_calls: totalCalls,
      calls_by_disposition: byDisposition,
      today_calls: todayCalls,
      upcoming_callbacks: upcomingCallbacks
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
