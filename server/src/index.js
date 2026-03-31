const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDB } = require('./db');

const leadsRouter = require('./routes/leads');
const callsRouter = require('./routes/calls');
const sessionsRouter = require('./routes/sessions');
const notesRouter = require('./routes/notes');
const importRouter = require('./routes/import');
const phoneRouter = require('./routes/phone');
const callbacksRouter = require('./routes/callbacks');
const statsRouter = require('./routes/stats');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// API Routes
app.use('/api/leads', leadsRouter);
app.use('/api/calls', callsRouter);
app.use('/api/sessions', sessionsRouter);
app.use('/api/notes', notesRouter);
app.use('/api/import', importRouter);
app.use('/api/phone', phoneRouter);
app.use('/api/callbacks', callbacksRouter);
app.use('/api/stats', statsRouter);

// Serve React build in production
const clientBuild = path.join(__dirname, '..', '..', 'client', 'dist');
app.use(express.static(clientBuild));
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(clientBuild, 'index.html'));
  }
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// Initialize database then start server
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n  DialPro CRM Server running on http://localhost:${PORT}`);
    console.log(`  API available at http://localhost:${PORT}/api\n`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
