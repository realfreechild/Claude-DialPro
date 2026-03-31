const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DB_PATH = path.join(__dirname, '..', 'data', 'dialer.db');
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

let db = null;

// Wrapper that mimics better-sqlite3 API using sql.js
class DBWrapper {
  constructor(sqlDb) {
    this.sqlDb = sqlDb;
  }

  save() {
    const data = this.sqlDb.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  }

  exec(sql) {
    this.sqlDb.run(sql);
    this.save();
  }

  prepare(sql) {
    const self = this;
    // Normalize params: convert BigInts to Numbers, flatten if needed
    const normalize = (params) => params.map(p => typeof p === 'bigint' ? Number(p) : p);

    return {
      run(...params) {
        const p = normalize(params);
        self.sqlDb.run(sql, p);
        const lastId = self.sqlDb.exec('SELECT last_insert_rowid() as id')[0]?.values[0][0];
        const changes = self.sqlDb.getRowsModified();
        self.save();
        return { lastInsertRowid: lastId, changes };
      },
      get(...params) {
        const p = normalize(params);
        try {
          const stmt = self.sqlDb.prepare(sql);
          if (p.length > 0) stmt.bind(p);
          let result = null;
          if (stmt.step()) {
            const cols = stmt.getColumnNames();
            const vals = stmt.get();
            result = {};
            cols.forEach((col, i) => { result[col] = vals[i]; });
          }
          stmt.free();
          return result;
        } catch(e) {
          console.error('DB get error:', e.message, 'SQL:', sql, 'Params:', p);
          return null;
        }
      },
      all(...params) {
        const p = normalize(params);
        try {
          const stmt = self.sqlDb.prepare(sql);
          if (p.length > 0) stmt.bind(p);
          const results = [];
          const cols = stmt.getColumnNames();
          while (stmt.step()) {
            const vals = stmt.get();
            const row = {};
            cols.forEach((col, i) => { row[col] = vals[i]; });
            results.push(row);
          }
          stmt.free();
          return results;
        } catch(e) {
          console.error('DB all error:', e.message, 'SQL:', sql, 'Params:', p);
          return [];
        }
      }
    };
  }

  transaction(fn) {
    const self = this;
    return function(...args) {
      self.sqlDb.run('BEGIN TRANSACTION');
      try {
        const result = fn(...args);
        self.sqlDb.run('COMMIT');
        self.save();
        return result;
      } catch (err) {
        self.sqlDb.run('ROLLBACK');
        throw err;
      }
    };
  }

  pragma(str) {
    try { this.sqlDb.run(`PRAGMA ${str}`); } catch(e) {}
  }
}

async function initDB() {
  const SQL = await initSqlJs();

  let sqlDb;
  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    sqlDb = new SQL.Database(buffer);
  } else {
    sqlDb = new SQL.Database();
  }

  db = new DBWrapper(sqlDb);

  db.exec(`
    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      phone2 TEXT,
      email TEXT,
      address TEXT,
      city TEXT,
      state TEXT,
      zip TEXT,
      dob TEXT,
      age INTEGER,
      gender TEXT,
      source TEXT,
      pipeline_stage TEXT DEFAULT 'New',
      priority TEXT DEFAULT 'Normal',
      assigned_to TEXT,
      tags TEXT DEFAULT '[]',
      custom_fields TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS dial_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      status TEXT DEFAULT 'active',
      filter_criteria TEXT DEFAULT '{}',
      total_leads INTEGER DEFAULT 0,
      leads_completed INTEGER DEFAULT 0,
      calls_made INTEGER DEFAULT 0,
      current_lead_id INTEGER,
      current_lead_index INTEGER DEFAULT 0,
      lead_ids TEXT DEFAULT '[]',
      started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      ended_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS calls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      session_id INTEGER,
      call_number INTEGER DEFAULT 1,
      disposition TEXT,
      duration_seconds INTEGER DEFAULT 0,
      started_at DATETIME,
      ended_at DATETIME,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      call_id INTEGER,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS callbacks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      callback_time DATETIME NOT NULL,
      notes TEXT,
      completed INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  return db;
}

// Synchronous getter - will be set after init
function getDB() {
  if (!db) throw new Error('Database not initialized');
  return db;
}

module.exports = { initDB, getDB };
