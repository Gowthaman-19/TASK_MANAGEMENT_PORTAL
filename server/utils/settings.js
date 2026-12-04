const { v4: uuidv4 } = require('uuid');

/**
 * Default batch-level settings snapshotted when a batch is created.
 * All values are stored as strings in the settings table.
 */
const DEFAULT_BATCH_SETTINGS = {
  required_task_completion_pct: '100',
  count_late_approved_tasks: 'true',
  required_ppt_rule: 'all', // one per 5 assigned tasks
  min_attendance_pct: '75',
  late_attendance_weight: '1', // 1 = full present, 0.5 = half
  certificate_approval_mode: 'automatic', // 'automatic' | 'manual'
  meeting_grace_minutes: '10',
  allow_late_submissions: 'true',
};

async function snapshotBatchSettings(db, batchId, overrides = {}) {
  const merged = { ...DEFAULT_BATCH_SETTINGS, ...overrides };
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === null) continue;
    await db.run(
      `INSERT OR IGNORE INTO settings (id, batch_id, key, value) VALUES (?, ?, ?, ?)`,
      [uuidv4(), batchId, key, String(value)]
    );
  }
}

async function getBatchSettings(db, batchId) {
  const rows = await db.all('SELECT key, value FROM settings WHERE batch_id = ?', [batchId]);
  const result = { ...DEFAULT_BATCH_SETTINGS };
  for (const row of rows) {
    result[row.key] = row.value;
  }
  return result;
}

module.exports = { DEFAULT_BATCH_SETTINGS, snapshotBatchSettings, getBatchSettings };
