const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '..', 'uploads');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// GET /api/tasks
router.get('/', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const { status, assigned_to, assigned_batch, priority, overdue } = req.query;
    let query = `
      SELECT t.*, u1.name as assignee_name, u1.email as assignee_email,
        u2.name as assigner_name, b.name as batch_name
      FROM tasks t
      LEFT JOIN users u1 ON t.assigned_to=u1.id
      LEFT JOIN users u2 ON t.assigned_by=u2.id
      LEFT JOIN batches b ON t.assigned_batch=b.id
      WHERE t.is_deleted=0`;
    const params = [];
    if (req.user.role === 'member') { query += ' AND t.assigned_to=?'; params.push(req.user.id); }
    else if (req.user.role === 'mentor') { query += ' AND t.assigned_to IN (SELECT id FROM users WHERE mentor_id=?)'; params.push(req.user.id); }
    if (status) { query += ' AND t.status=?'; params.push(status); }
    if (assigned_to) { query += ' AND t.assigned_to=?'; params.push(assigned_to); }
    if (assigned_batch) { query += ' AND t.assigned_batch=?'; params.push(assigned_batch); }
    if (priority) { query += ' AND t.priority=?'; params.push(priority); }
    if (overdue === 'true') query += ` AND t.due_date < datetime('now') AND t.status NOT IN ('approved')`;
    query += ' ORDER BY t.created_at DESC';
    res.json(await db.all(query, params));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/tasks/export/csv - Export tasks to CSV
router.get('/export/csv', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    let query = `
      SELECT t.id, t.title, t.description, t.priority, t.status, t.due_date, t.rating, t.feedback,
        u1.name as assignee_name, u1.email as assignee_email,
        b.name as batch_name, t.created_at
      FROM tasks t
      LEFT JOIN users u1 ON t.assigned_to = u1.id
      LEFT JOIN batches b ON t.assigned_batch = b.id
      WHERE t.is_deleted = 0
    `;
    const params = [];
    if (req.user.role === 'member') {
      query += ' AND t.assigned_to = ?';
      params.push(req.user.id);
    } else if (req.user.role === 'mentor') {
      query += ' AND t.assigned_to IN (SELECT id FROM users WHERE mentor_id = ?)';
      params.push(req.user.id);
    }
    query += ' ORDER BY t.created_at DESC';

    const tasks = await db.all(query, params);

    const headers = ['ID', 'Title', 'Description', 'Priority', 'Status', 'Due Date', 'Rating', 'Feedback', 'Assignee Name', 'Assignee Email', 'Batch', 'Created At'];
    const csvRows = [headers.join(',')];

    for (const t of tasks) {
      const escape = (str) => `"${String(str || '').replace(/"/g, '""')}"`;
      csvRows.push([
        escape(t.id),
        escape(t.title),
        escape(t.description),
        escape(t.priority),
        escape(t.status),
        escape(t.due_date),
        escape(t.rating),
        escape(t.feedback),
        escape(t.assignee_name),
        escape(t.assignee_email),
        escape(t.batch_name),
        escape(t.created_at)
      ].join(','));
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="tasks-export.csv"');
    res.status(200).send(csvRows.join('\\n'));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/tasks/stats/overview
router.get('/stats/overview', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    let where = 'WHERE t.is_deleted=0';
    const params = [];
    if (req.user.role === 'member') { where += ' AND t.assigned_to=?'; params.push(req.user.id); }
    else if (req.user.role === 'mentor') { where += ' AND t.assigned_to IN (SELECT id FROM users WHERE mentor_id=?)'; params.push(req.user.id); }
    const stats = await db.get(`
      SELECT COUNT(*) as total,
        SUM(CASE WHEN status='assigned' THEN 1 ELSE 0 END) as assigned,
        SUM(CASE WHEN status='in_progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status='submitted' THEN 1 ELSE 0 END) as submitted,
        SUM(CASE WHEN status='approved' THEN 1 ELSE 0 END) as approved,
        SUM(CASE WHEN status='sent_back' THEN 1 ELSE 0 END) as sent_back,
        SUM(CASE WHEN due_date < datetime('now') AND status NOT IN ('approved') THEN 1 ELSE 0 END) as overdue
      FROM tasks t ${where}`, params);
    res.json(stats);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/tasks
router.post('/', authenticate, requireRole('admin', 'mentor'), async (req, res) => {
  try {
    const { title, description, priority, due_date, assigned_to, assigned_batch, department } = req.body;
    if (!title) return res.status(400).json({ error: 'title required' });
    if (!assigned_to && !assigned_batch) return res.status(400).json({ error: 'assigned_to or assigned_batch required' });
    const db = await getDb();
    const id = uuidv4();
    await db.run(
      `INSERT INTO tasks (id,title,description,priority,due_date,assigned_to,assigned_batch,assigned_by,department) VALUES (?,?,?,?,?,?,?,?,?)`,
      [id, title, description||null, priority||'medium', due_date||null, assigned_to||null, assigned_batch||null, req.user.id, department||null]
    );
    await db.run('INSERT INTO audit_logs (id,user_id,action,entity_type,entity_id) VALUES (?,?,?,?,?)', [uuidv4(), req.user.id, 'CREATE_TASK', 'task', id]);
    req.app.get('io')?.emit('task:created', { id });
    res.status(201).json({ message: 'Task created', id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/tasks/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const task = await db.get(`
      SELECT t.*, u1.name as assignee_name, u1.email as assignee_email,
        u2.name as assigner_name, b.name as batch_name
      FROM tasks t
      LEFT JOIN users u1 ON t.assigned_to=u1.id
      LEFT JOIN users u2 ON t.assigned_by=u2.id
      LEFT JOIN batches b ON t.assigned_batch=b.id
      WHERE t.id=? AND t.is_deleted=0`, [req.params.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    if (req.user.role === 'member' && task.assigned_to !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    const attachments = await db.all('SELECT * FROM attachments WHERE task_id=?', [task.id]);
    res.json({ ...task, attachments });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/tasks/:id/comments
router.get('/:id/comments', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const comments = await db.all(`
      SELECT c.*, u.name as user_name, u.role as user_role
      FROM task_comments c
      JOIN users u ON c.user_id = u.id
      WHERE c.task_id = ?
      ORDER BY c.created_at ASC
    `, [req.params.id]);
    res.json(comments);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/tasks/:id/comments
router.post('/:id/comments', authenticate, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Comment content required' });
    const db = await getDb();
    const id = uuidv4();
    await db.run('INSERT INTO task_comments (id, task_id, user_id, content) VALUES (?, ?, ?, ?)', [id, req.params.id, req.user.id, content.trim()]);
    res.status(201).json({ message: 'Comment posted', id });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/tasks/:id/status
router.put('/:id/status', authenticate, async (req, res) => {
  try {
    const db = await getDb();
    const task = await db.get('SELECT * FROM tasks WHERE id=? AND is_deleted=0', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    const { status } = req.body;
    const allowed = { admin: ['assigned','in_progress','submitted','approved','sent_back'], mentor: ['assigned','in_progress','submitted','approved','sent_back'], member: ['in_progress','submitted'] };
    if (!allowed[req.user.role].includes(status)) return res.status(400).json({ error: `Cannot set status to ${status}` });
    if (req.user.role === 'member' && task.assigned_to !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    await db.run('UPDATE tasks SET status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', [status, task.id]);
    res.json({ message: 'Status updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/tasks/:id/submit
router.put('/:id/submit', authenticate, requireRole('member'), upload.single('file'), async (req, res) => {
  try {
    const db = await getDb();
    const task = await db.get('SELECT * FROM tasks WHERE id=? AND is_deleted=0', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    if (task.assigned_to !== req.user.id) return res.status(403).json({ error: 'Access denied' });
    const { submission_type, submission_content } = req.body;
    const file_path = req.file ? req.file.filename : null;
    await db.run(
      `UPDATE tasks SET status='submitted', submission_type=?, submission_content=?, submission_file_path=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
      [submission_type||'note', submission_content||null, file_path, task.id]
    );
    if (file_path) await db.run('INSERT INTO attachments (id,task_id,file_name,file_path,uploaded_by) VALUES (?,?,?,?,?)', [uuidv4(), task.id, req.file.originalname, file_path, req.user.id]);
    res.json({ message: 'Task submitted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/tasks/:id/review
router.put('/:id/review', authenticate, requireRole('admin', 'mentor'), async (req, res) => {
  try {
    const { action, feedback, rating } = req.body;
    if (!['approve', 'send_back'].includes(action)) return res.status(400).json({ error: "action must be 'approve' or 'send_back'" });
    const db = await getDb();
    const task = await db.get('SELECT * FROM tasks WHERE id=? AND is_deleted=0', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    const newStatus = action === 'approve' ? 'approved' : 'sent_back';
    await db.run('UPDATE tasks SET status=?, feedback=?, rating=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', [newStatus, feedback||null, rating||null, task.id]);
    await db.run('INSERT INTO audit_logs (id,user_id,action,entity_type,entity_id,details) VALUES (?,?,?,?,?,?)', [uuidv4(), req.user.id, `REVIEW_${action.toUpperCase()}`, 'task', task.id, feedback]);
    res.json({ message: `Task ${newStatus}` });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PUT /api/tasks/:id
router.put('/:id', authenticate, requireRole('admin', 'mentor'), async (req, res) => {
  try {
    const { title, description, priority, due_date, assigned_to, assigned_batch, department } = req.body;
    const db = await getDb();
    await db.run(
      `UPDATE tasks SET title=COALESCE(?,title), description=COALESCE(?,description), priority=COALESCE(?,priority),
       due_date=COALESCE(?,due_date), assigned_to=COALESCE(?,assigned_to), assigned_batch=COALESCE(?,assigned_batch),
       department=COALESCE(?,department), updated_at=CURRENT_TIMESTAMP WHERE id=? AND is_deleted=0`,
      [title||null, description||null, priority||null, due_date||null, assigned_to||null, assigned_batch||null, department||null, req.params.id]
    );
    res.json({ message: 'Task updated' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/tasks/:id
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const db = await getDb();
    await db.run('UPDATE tasks SET is_deleted=1, updated_at=CURRENT_TIMESTAMP WHERE id=?', [req.params.id]);
    res.json({ message: 'Task deleted' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
