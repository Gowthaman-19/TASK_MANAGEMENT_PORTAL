const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const PDFDocument = require('pdfkit');
const { getDb } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { generateInternId } = require('../utils/internId');
const { logAudit } = require('../utils/audit');

// GET /api/users - Admin sees all; Mentor sees only their assigned students
router.get('/', authenticate, requireRole('admin', 'mentor'), async (req, res) => {
  try {
    const db = await getDb();
    const { role, batch_id, is_active, user_type } = req.query;

    let query = `
      SELECT u.id, u.name, u.email, u.role, u.user_type, u.department, u.is_active,
             u.created_at, u.last_login,
             sp.intern_id, sp.batch_id, sp.mentor_id, sp.internship_start, sp.internship_end,
             b.name AS batch_name, m.name AS mentor_name
      FROM users u
      LEFT JOIN student_profiles sp ON u.id = sp.user_id
      LEFT JOIN batches b ON sp.batch_id = b.id
      LEFT JOIN users m ON sp.mentor_id = m.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'mentor') {
      query += ` AND u.role = 'student' AND sp.mentor_id = ?`;
      params.push(req.user.id);
    } else if (role) {
      query += ' AND u.role = ?';
      params.push(role);
    }

    if (batch_id) {
      query += ' AND sp.batch_id = ?';
      params.push(batch_id);
    }
    if (is_active !== undefined) {
      query += ' AND u.is_active = ?';
      params.push(is_active === 'true' || is_active === '1' ? 1 : 0);
    }
    if (user_type) {
      query += ' AND u.user_type = ?';
      params.push(user_type);
    }

    query += ' ORDER BY u.created_at DESC';
    res.json(await db.all(query, params));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/users - Admin only: create student, mentor, or admin
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      user_type,
      department,
      batch_id,
      mentor_id,
      internship_start,
      internship_end,
    } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'name, email, password, and role are required' });
    }
    if (!['admin', 'mentor', 'student'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be admin, mentor, or student' });
    }

    const db = await getDb();
    const normalizedEmail = email.toLowerCase().trim();
    const existing = await db.get('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'Email already in use' });
    }

    const id = uuidv4();
    const hash = bcrypt.hashSync(password, 10);
    const resolvedType = user_type || (role === 'student' ? 'intern' : 'employee');

    await db.run(
      `INSERT INTO users (id, name, email, password_hash, role, user_type, department)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, name.trim(), normalizedEmail, hash, role, resolvedType, department || null]
    );

    let internId = null;
    if (role === 'student') {
      internId = await generateInternId(db);
      await db.run(
        `INSERT INTO student_profiles (user_id, intern_id, batch_id, mentor_id, internship_start, internship_end)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, internId, batch_id || null, mentor_id || null, internship_start || null, internship_end || null]
      );
    }

    await logAudit(db, {
      actorId: req.user.id,
      action: 'USER_CREATED',
      entity: 'user',
      entityId: id,
      details: { role, intern_id: internId, batch_id: batch_id || null, mentor_id: mentor_id || null },
    });

    res.status(201).json({ message: 'User created', id, intern_id: internId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/users/me - Always uses authenticated user ID
router.get('/me', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const user = await db.get(
      `SELECT u.id, u.name, u.email, u.role, u.user_type, u.department, u.is_active,
              u.created_at, u.last_login,
              sp.intern_id, sp.batch_id, sp.mentor_id, sp.internship_start, sp.internship_end,
              b.name AS batch_name, m.name AS mentor_name
       FROM users u
       LEFT JOIN student_profiles sp ON u.id = sp.user_id
       LEFT JOIN batches b ON sp.batch_id = b.id
       LEFT JOIN users m ON sp.mentor_id = m.id
       WHERE u.id = ?`,
      [req.user.id]
    );
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/users/:id - Admin updates any user & student profile; others can update own name
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (req.user.role !== 'admin' && req.user.id !== id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const db = await getDb();
    const target = await db.get('SELECT * FROM users WHERE id = ?', [id]);
    if (!target) return res.status(404).json({ error: 'User not found' });

    const {
      name,
      department,
      batch_id,
      mentor_id,
      internship_start,
      internship_end,
      is_active,
      user_type,
      role,
    } = req.body;

    const userUpdates = { name, department };
    if (req.user.role === 'admin') {
      Object.assign(userUpdates, { is_active, user_type, role });
    }

    const fields = Object.entries(userUpdates).filter(([, v]) => v !== undefined);
    if (fields.length) {
      const setClause = fields.map(([k]) => `${k} = ?`).join(', ');
      await db.run(
        `UPDATE users SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [...fields.map(([, v]) => v), id]
      );
    }

    const effectiveRole = (req.user.role === 'admin' && role) ? role : target.role;
    if (req.user.role === 'admin' && effectiveRole === 'student') {
      const existingProfile = await db.get('SELECT * FROM student_profiles WHERE user_id = ?', [id]);
      if (!existingProfile) {
        const internId = await generateInternId(db);
        await db.run(
          `INSERT INTO student_profiles (user_id, intern_id, batch_id, mentor_id, internship_start, internship_end)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [id, internId, batch_id || null, mentor_id || null, internship_start || null, internship_end || null]
        );
      } else {
        const profileUpdates = { batch_id, mentor_id, internship_start, internship_end };
        const pFields = Object.entries(profileUpdates).filter(([, v]) => v !== undefined);
        if (pFields.length) {
          const pSet = pFields.map(([k]) => `${k} = ?`).join(', ');
          await db.run(
            `UPDATE student_profiles SET ${pSet} WHERE user_id = ?`,
            [...pFields.map(([, v]) => v), id]
          );
        }
      }
    }

    await logAudit(db, {
      actorId: req.user.id,
      action: 'USER_UPDATED',
      entity: 'user',
      entityId: id,
    });

    res.json({ message: 'User updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/users/:id - Admin only: soft deactivate
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('UPDATE users SET is_active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [req.params.id]);
    await logAudit(db, {
      actorId: req.user.id,
      action: 'USER_DEACTIVATED',
      entity: 'user',
      entityId: req.params.id,
    });
    res.json({ message: 'User deactivated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/users/:id/performance
router.get('/:id/performance', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (req.user.role === 'student' && req.user.id !== id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const db = await getDb();
    const tasks = await db.all('SELECT status, rating, due_date, updated_at FROM tasks WHERE assigned_to = ? AND is_deleted = 0', [id]);
    const total = tasks.length;
    const approved = tasks.filter((t) => t.status === 'approved').length;
    const late = tasks.filter((t) => t.due_date && new Date(t.updated_at) > new Date(t.due_date) && t.status === 'approved').length;
    const ratings = tasks.filter((t) => t.rating).map((t) => t.rating);
    const avgRating = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : null;
    const onTimeRate = total > 0 ? (((approved - late) / total) * 100).toFixed(1) : null;
    const user = await db.get(
      `SELECT u.id, u.name, u.email, u.role, sp.intern_id, sp.batch_id, sp.internship_start, sp.internship_end
       FROM users u LEFT JOIN student_profiles sp ON u.id = sp.user_id WHERE u.id = ?`,
      [id]
    );
    res.json({
      user,
      total_tasks: total,
      approved,
      late_submissions: late,
      average_rating: avgRating,
      on_time_rate: onTimeRate ? `${onTimeRate}%` : null,
      tasks_by_status: {
        assigned: tasks.filter((t) => t.status === 'assigned').length,
        in_progress: tasks.filter((t) => t.status === 'in_progress').length,
        submitted: tasks.filter((t) => t.status === 'submitted').length,
        approved,
        sent_back: tasks.filter((t) => t.status === 'sent_back').length,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/users/:id/certificate
router.get('/:id/certificate', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    if (req.user.role === 'student' && req.user.id !== id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const db = await getDb();
    const user = await db.get(
      `SELECT u.*, sp.intern_id, sp.internship_start, sp.internship_end, b.name as batch_name
       FROM users u
       LEFT JOIN student_profiles sp ON u.id = sp.user_id
       LEFT JOIN batches b ON sp.batch_id = b.id
       WHERE u.id = ?`,
      [id]
    );
    if (!user) return res.status(404).json({ error: 'User not found' });

    const doc = new PDFDocument({ layout: 'landscape', size: 'A4', margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Certificate-${user.name.replace(/\s+/g, '_')}.pdf"`);
    doc.pipe(res);

    doc.rect(20, 20, doc.page.width - 40, doc.page.height - 40).lineWidth(3).strokeColor('#2563eb').stroke();
    doc.rect(26, 26, doc.page.width - 52, doc.page.height - 52).lineWidth(1).strokeColor('#93c5fd').stroke();
    doc.moveDown(2);
    doc.font('Helvetica-Bold').fontSize(34).fillColor('#1e3a8a').text('CERTIFICATE OF COMPLETION', { align: 'center' });
    doc.moveDown(0.5);
    doc.font('Helvetica').fontSize(14).fillColor('#6b7280').text('This certificate is proudly presented to', { align: 'center' });
    doc.moveDown(1);
    doc.font('Helvetica-Bold').fontSize(28).fillColor('#111827').text(user.name.toUpperCase(), { align: 'center' });
    if (user.intern_id) {
      doc.moveDown(0.3);
      doc.font('Helvetica').fontSize(12).fillColor('#4b5563').text(`Intern ID: ${user.intern_id}`, { align: 'center' });
    }
    doc.end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
