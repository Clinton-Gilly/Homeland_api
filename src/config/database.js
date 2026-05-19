const { DatabaseSync } = require('node:sqlite');

let db;

function getDb() {
  if (!db) {
    const dbPath = process.env.DB_PATH || './homeland.db';
    db = new DatabaseSync(dbPath);
    initSchema(db);
  }
  return db;
}

function resetDb() {
  if (db) { try { db.close(); } catch {} }
  db = null;
}

function initSchema(db) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      email       TEXT UNIQUE NOT NULL,
      phone       TEXT NOT NULL,
      password    TEXT NOT NULL,
      role        TEXT NOT NULL CHECK(role IN ('freelancer','employer')),
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL,
      token       TEXT NOT NULL,
      expires_at  TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id           TEXT PRIMARY KEY,
      employer_id  TEXT NOT NULL,
      title        TEXT NOT NULL,
      description  TEXT NOT NULL,
      category     TEXT NOT NULL,
      location     TEXT NOT NULL,
      budget       REAL NOT NULL,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS proposals (
      id               TEXT PRIMARY KEY,
      job_id           TEXT NOT NULL,
      freelancer_id    TEXT NOT NULL,
      cover_letter     TEXT NOT NULL,
      proposed_budget  REAL NOT NULL,
      timeline_days    INTEGER NOT NULL,
      status           TEXT NOT NULL DEFAULT 'pending',
      created_at       TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(job_id, freelancer_id)
    );

    CREATE TABLE IF NOT EXISTS contracts (
      id             TEXT PRIMARY KEY,
      job_id         TEXT NOT NULL,
      proposal_id    TEXT NOT NULL,
      employer_id    TEXT NOT NULL,
      freelancer_id  TEXT NOT NULL,
      amount         REAL NOT NULL,
      status         TEXT NOT NULL DEFAULT 'created',
      delivered_at   TEXT,
      created_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS escrows (
      id              TEXT PRIMARY KEY,
      contract_id     TEXT NOT NULL,
      mpesa_receipt   TEXT NOT NULL,
      amount          REAL NOT NULL,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id           TEXT PRIMARY KEY,
      contract_id  TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      amount       REAL NOT NULL,
      type         TEXT NOT NULL,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS disputes (
      id          TEXT PRIMARY KEY,
      contract_id TEXT NOT NULL,
      raised_by   TEXT NOT NULL,
      reason      TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

module.exports = { getDb, resetDb };
