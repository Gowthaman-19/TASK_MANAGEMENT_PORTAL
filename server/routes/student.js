const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { getBatchSettings } = require('../utils/settings');

// GET /api/student/profile - Strictly scoped to req.user.id from JWT
router.get('/profile', authenticate, requireRole('student'), async (req, res) => {
  try {
    const db = await getDb();
    const profile = await db.get(
      `SELECT u.id, u.name, u.email, u.role, u.user_type, u.created_at, u.last_login,
              sp.intern_id, sp.batch_id, sp.mentor_id, sp.internship_start, sp.internship_end,
              b.name AS batch_name, b.start_date AS batch_start, b.end_date AS batch_end,
              m.name AS mentor_name, m.email AS mentor_email
       FROM users u
       LEFT JOIN student_profiles sp ON u.id = sp.user_id
       LEFT JOIN batches b ON sp.batch_id = b.id
       LEFT JOIN users m ON sp.mentor_id = m.id
       WHERE u.id = ?`,
      [req.user.id]
    );

    const settings = profile?.batch_id ? await getBatchSettings(db, profile.batch_id) : null;
    res.json({ profile, batch_settings: settings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
