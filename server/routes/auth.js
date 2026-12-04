const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDb } = require('../db');
const { authenticate } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');

// Simple in-memory login rate limiter (5 failed attempts -> 15 min lockout per email)
const failedLogins = new Map();
const MAX_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

function getLockStatus(key) {
  const entry = failedLogins.get(key);
  if (!entry) return null;
  if (Date.now() - entry.firstAttempt > LOCK_WINDOW_MS) {
    failedLogins.delete(key);
    return null;
  }
  return entry.count >= MAX_ATTEMPTS ? entry : null;
}

function recordFailure(key) {
  const entry = failedLogins.get(key);
  if (!entry || Date.now() - entry.firstAttempt > LOCK_WINDOW_MS) {
    failedLogins.set(key, { count: 1, firstAttempt: Date.now() });
  } else {
    entry.count += 1;
  }
}

async function fetchUserWithProfile(db, userId) {
  const user = await db.get(
    `SELECT id, name, email, role, user_type, department, is_active, created_at, last_login
     FROM users WHERE id = ?`,
    [userId]
  );
  if (!user) return null;

  if (user.role === 'student') {
    const profile = await db.get(
      `SELECT sp.intern_id, sp.batch_id, sp.mentor_id, sp.internship_start, sp.internship_end,
              b.name AS batch_name, m.name AS mentor_name, m.email AS mentor_email
       FROM student_profiles sp
       LEFT JOIN batches b ON sp.batch_id = b.id
       LEFT JOIN users m ON sp.mentor_id = m.id
       WHERE sp.user_id = ?`,
      [userId]
    );
    user.student_profile = profile || null;
  }
  return user;
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const lock = getLockStatus(normalizedEmail);
    if (lock) {
      return res.status(429).json({
        error: 'Too many failed login attempts. Please try again in 15 minutes.',
      });
    }

    const db = await getDb();
    const user = await db.get(
      'SELECT * FROM users WHERE email = ? AND is_active = 1',
      [normalizedEmail]
    );

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      recordFailure(normalizedEmail);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    failedLogins.delete(normalizedEmail);
    await db.run('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [user.id]);

    const secret = process.env.JWT_SECRET || 'spirex-dev-secret';
    const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
    const token = jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn });

    await logAudit(db, {
      actorId: user.id,
      action: 'LOGIN',
      entity: 'user',
      entityId: user.id,
    });

    const fullUser = await fetchUserWithProfile(db, user.id);
    res.json({ token, user: fullUser });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const fullUser = await fetchUserWithProfile(db, req.user.id);
    res.json(fullUser);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/change-password (authenticated — uses req.user.id)
router.post('/change-password', authenticate, async (req, res) => {
  try {
    const { old_password, new_password } = req.body;
    if (!old_password || !new_password || new_password.length < 6) {
      return res.status(400).json({ error: 'Valid old_password and new_password (min 6 chars) required' });
    }

    const db = await getDb();
    const user = await db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (!user || !bcrypt.compareSync(old_password, user.password_hash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    await db.run(
      'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [bcrypt.hashSync(new_password, 10), req.user.id]
    );
    await logAudit(db, {
      actorId: req.user.id,
      action: 'PASSWORD_CHANGED',
      entity: 'user',
      entityId: req.user.id,
    });
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    await logAudit(db, {
      actorId: req.user.id,
      action: 'LOGOUT',
      entity: 'user',
      entityId: req.user.id,
    });
    res.json({ message: 'Logged out' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
