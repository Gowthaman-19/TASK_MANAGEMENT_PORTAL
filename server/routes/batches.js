const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { snapshotBatchSettings, getBatchSettings } = require('../utils/settings');
const { logAudit } = require('../utils/audit');

// GET /api/batches
router.get('/', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const batches = await db.all(`
      SELECT b.*, COUNT(sp.user_id) AS student_count
      FROM batches b
      LEFT JOIN student_profiles sp ON b.id = sp.batch_id
      GROUP BY b.id
      ORDER BY b.created_at DESC
    `);
    res.json(batches);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/batches - Admin creates batch and snapshots default/custom settings
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { name, description, start_date, end_date, settings } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const db = await getDb();
    const id = uuidv4();
    await db.run(
      'INSERT INTO batches (id, name, description, start_date, end_date) VALUES (?, ?, ?, ?, ?)',
      [id, name.trim(), description || null, start_date || null, end_date || null]
    );

    await snapshotBatchSettings(db, id, settings || {});
    await logAudit(db, {
      actorId: req.user.id,
      action: 'BATCH_CREATED',
      entity: 'batch',
      entityId: id,
      details: { name },
    });

    res.status(201).json({ message: 'Batch created', id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/batches/:id
router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { name, description, start_date, end_date, is_active } = req.body;
    const db = await getDb();
    await db.run(
      `UPDATE batches
       SET name = COALESCE(?, name),
           description = COALESCE(?, description),
           start_date = COALESCE(?, start_date),
           end_date = COALESCE(?, end_date),
           is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [name || null, description || null, start_date || null, end_date || null, is_active !== undefined ? is_active : null, req.params.id]
    );
    await logAudit(db, {
      actorId: req.user.id,
      action: 'BATCH_UPDATED',
      entity: 'batch',
      entityId: req.params.id,
    });
    res.json({ message: 'Batch updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/batches/:id - Soft deactivate
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('UPDATE batches SET is_active = 0 WHERE id = ?', [req.params.id]);
    await logAudit(db, {
      actorId: req.user.id,
      action: 'BATCH_DEACTIVATED',
      entity: 'batch',
      entityId: req.params.id,
    });
    res.json({ message: 'Batch deactivated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/batches/:id/settings
router.get('/:id/settings', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    const settings = await getBatchSettings(db, req.params.id);
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/batches/:id/settings
router.put('/:id/settings', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    const batch = await db.get('SELECT id FROM batches WHERE id = ?', [req.params.id]);
    if (!batch) return res.status(404).json({ error: 'Batch not found' });

    for (const [key, value] of Object.entries(req.body || {})) {
      if (value === undefined || value === null) continue;
      await db.run(
        `INSERT INTO settings (id, batch_id, key, value)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(batch_id, key) DO UPDATE SET value = excluded.value`,
        [uuidv4(), req.params.id, key, String(value)]
      );
    }

    await logAudit(db, {
      actorId: req.user.id,
      action: 'BATCH_SETTINGS_UPDATED',
      entity: 'batch',
      entityId: req.params.id,
      details: req.body,
    });

    res.json(await getBatchSettings(db, req.params.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
