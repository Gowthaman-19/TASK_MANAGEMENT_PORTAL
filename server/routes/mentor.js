const express = require('express');
const router = express.Router();
const { getDb } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');

// GET /api/mentor/students - Strictly scoped to students assigned to req.user.id
router.get('/students', authenticate, requireRole('mentor'), async (req, res) => {
  try {
    const db = await getDb();
    const students = await db.all(
      `SELECT u.id, u.name, u.email, u.is_active, u.last_login,
              sp.intern_id, sp.batch_id, sp.internship_start, sp.internship_end,
              b.name AS batch_name
       FROM users u
       INNER JOIN student_profiles sp ON u.id = sp.user_id
       LEFT JOIN batches b ON sp.batch_id = b.id
       WHERE u.role = 'student' AND sp.mentor_id = ? AND u.is_active = 1
       ORDER BY sp.intern_id ASC`,
      [req.user.id]
    );
    res.json(students);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
