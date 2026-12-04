const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');

router.get('/weekly', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    let query = 'SELECT r.*, u.name as intern_name, u.email as intern_email FROM weekly_reports r JOIN users u ON r.user_id=u.id WHERE 1=1';
    const params = [];
    if (req.user.role === 'member') { query += ' AND r.user_id=?'; params.push(req.user.id); }
    else if (req.user.role === 'mentor') { query += ' AND r.user_id IN (SELECT id FROM users WHERE mentor_id=?)'; params.push(req.user.id); }
    res.json(await db.all(query + ' ORDER BY r.submitted_at DESC', params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/weekly', authenticate, requireRole('member'), async (req, res) => {
  try {
    const { week_start, content } = req.body;
    if (!week_start || !content) return res.status(400).json({ error: 'week_start and content required' });
    const db = await getDb();
    const existing = await db.get('SELECT id FROM weekly_reports WHERE user_id=? AND week_start=?', [req.user.id, week_start]);
    if (existing) return res.status(409).json({ error: 'Report for this week already submitted' });
    const id = uuidv4();
    await db.run('INSERT INTO weekly_reports (id,user_id,week_start,content) VALUES (?,?,?,?)', [id, req.user.id, week_start, content]);
    res.status(201).json({ message: 'Weekly report submitted', id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/missed-weekly', authenticate, requireRole('admin', 'mentor'), async (req, res) => {
  try {
    const db = await getDb();
    const today = new Date();
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - today.getDay() + 1);
    const weekStartStr = weekStart.toISOString().split('T')[0];
    let query = `SELECT u.id, u.name, u.email, u.batch_id, b.name as batch_name
      FROM users u LEFT JOIN batches b ON u.batch_id=b.id
      WHERE u.role='member' AND u.is_active=1
      AND u.id NOT IN (SELECT user_id FROM weekly_reports WHERE week_start=?)`;
    const params = [weekStartStr];
    if (req.user.role === 'mentor') { query += ' AND u.mentor_id=?'; params.push(req.user.id); }
    res.json(await db.all(query, params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/audit', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    res.json(await db.all('SELECT l.*, u.name as user_name FROM audit_logs l LEFT JOIN users u ON l.user_id=u.id ORDER BY l.created_at DESC LIMIT 500'));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
