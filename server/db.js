const { open } = require('sqlite');
const sqlite3 = require('sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { generateInternId } = require('./utils/internId');
const { snapshotBatchSettings } = require('./utils/settings');

const DB_PATH = path.join(__dirname, 'intern_portal.db');
let db;

async function getDb() {
  if (!db) {
    db = await open({ filename: DB_PATH, driver: sqlite3.Database });
    await db.run('PRAGMA journal_mode = WAL');
    await db.run('PRAGMA foreign_keys = ON');
  }
  return db;
}

async function migrateLegacySchema(db) {
  const usersTable = await db.get(
    `SELECT sql FROM sqlite_master WHERE type='table' AND name='users'`
  );

  // Migrate legacy 'member' role constraint to 'student' and move student fields to student_profiles
  if (usersTable && usersTable.sql && usersTable.sql.includes("'member'")) {
    await db.exec('PRAGMA foreign_keys = OFF;');
    await db.exec(`
      CREATE TABLE users_new (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('admin','mentor','student')),
        user_type TEXT NOT NULL DEFAULT 'intern' CHECK(user_type IN ('intern','employee')),
        department TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_login DATETIME
      );

      INSERT INTO users_new (id, name, email, password_hash, role, user_type, department, is_active, created_at, updated_at)
      SELECT
        id, name, email, password_hash,
        CASE WHEN role = 'member' THEN 'student' ELSE role END,
        user_type, department, is_active, created_at, updated_at
      FROM users;
    `);

    const legacyStudents = await db.all(
      `SELECT id, batch_id, mentor_id, internship_start, internship_end
       FROM users WHERE role = 'member'`
    );

    await db.exec(`DROP TABLE users; ALTER TABLE users_new RENAME TO users;`);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS student_profiles (
        user_id TEXT PRIMARY KEY,
        intern_id TEXT UNIQUE NOT NULL,
        batch_id TEXT,
        mentor_id TEXT,
        internship_start DATE,
        internship_end DATE,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (batch_id) REFERENCES batches(id),
        FOREIGN KEY (mentor_id) REFERENCES users(id)
      );
    `);

    for (const s of legacyStudents) {
      const internId = await generateInternId(db);
      await db.run(
        `INSERT OR IGNORE INTO student_profiles (user_id, intern_id, batch_id, mentor_id, internship_start, internship_end)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [s.id, internId, s.batch_id || null, s.mentor_id || null, s.internship_start || null, s.internship_end || null]
      );
    }

    await db.exec('PRAGMA foreign_keys = ON;');
  }

  // Migrate legacy audit_logs if it still uses user_id / entity_type / created_at
  const auditTable = await db.get(
    `SELECT sql FROM sqlite_master WHERE type='table' AND name='audit_logs'`
  );
  if (auditTable && auditTable.sql && auditTable.sql.includes('entity_type')) {
    await db.exec(`
      CREATE TABLE audit_logs_new (
        id TEXT PRIMARY KEY,
        actor_id TEXT,
        action TEXT NOT NULL,
        entity TEXT,
        entity_id TEXT,
        details TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO audit_logs_new (id, actor_id, action, entity, entity_id, details, timestamp)
      SELECT id, user_id, action, entity_type, entity_id, details, created_at FROM audit_logs;
      DROP TABLE audit_logs;
      ALTER TABLE audit_logs_new RENAME TO audit_logs;
    `);
  }
}

async function initDb() {
  const db = await getDb();

  await migrateLegacySchema(db);

  await db.exec(`
    CREATE TABLE IF NOT EXISTS batches (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      start_date DATE,
      end_date DATE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','mentor','student')),
      user_type TEXT NOT NULL DEFAULT 'intern' CHECK(user_type IN ('intern','employee')),
      department TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_login DATETIME
    );

    CREATE TABLE IF NOT EXISTS student_profiles (
      user_id TEXT PRIMARY KEY,
      intern_id TEXT UNIQUE NOT NULL,
      batch_id TEXT,
      mentor_id TEXT,
      internship_start DATE,
      internship_end DATE,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (batch_id) REFERENCES batches(id),
      FOREIGN KEY (mentor_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      id TEXT PRIMARY KEY,
      batch_id TEXT NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      UNIQUE(batch_id, key),
      FOREIGN KEY (batch_id) REFERENCES batches(id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      action TEXT NOT NULL,
      entity TEXT,
      entity_id TEXT,
      details TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Legacy MVP tables preserved for backward compatibility until Phase 2+
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high')),
      due_date DATETIME,
      assigned_to TEXT,
      assigned_batch TEXT,
      assigned_by TEXT NOT NULL,
      department TEXT,
      status TEXT NOT NULL DEFAULT 'assigned' CHECK(status IN ('assigned','in_progress','submitted','approved','sent_back')),
      submission_type TEXT CHECK(submission_type IN ('file','link','note')),
      submission_content TEXT,
      submission_file_path TEXT,
      feedback TEXT,
      rating INTEGER,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS weekly_reports (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      week_start DATE NOT NULL,
      content TEXT NOT NULL,
      submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      uploaded_by TEXT NOT NULL,
      uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS task_comments (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (task_id) REFERENCES tasks(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  // Ensure any existing batches have snapshotted settings
  const batches = await db.all('SELECT id FROM batches');
  for (const b of batches) {
    await snapshotBatchSettings(db, b.id);
  }

  // Seed default admin if none exists
  const existingAdmin = await db.get("SELECT id FROM users WHERE role='admin' LIMIT 1");
  if (!existingAdmin) {
    const hash = bcrypt.hashSync('Admin@123', 10);
    await db.run(
      `INSERT INTO users (id, name, email, password_hash, role, user_type) VALUES (?, ?, ?, ?, ?, ?)`,
      [uuidv4(), 'SpireX Admin', 'admin@internportal.com', hash, 'admin', 'employee']
    );
    console.log('✅ Default admin created: admin@internportal.com / Admin@123');
  }
}

module.exports = { getDb, initDb };
