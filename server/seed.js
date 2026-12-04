const { getDb, initDb } = require('./db');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { generateInternId } = require('./utils/internId');
const { snapshotBatchSettings } = require('./utils/settings');

async function seed() {
  await initDb();
  const db = await getDb();

  // Create batch with snapshotted settings
  const batchId = uuidv4();
  await db.run(
    `INSERT OR IGNORE INTO batches (id, name, description, start_date, end_date) VALUES (?, ?, ?, ?, ?)`,
    [batchId, 'SpireX Summer 2026', 'First SpireX Foundation internship batch for 2026', '2026-05-01', '2026-07-31']
  );
  await snapshotBatchSettings(db, batchId);

  // Create mentor
  const mentorId = uuidv4();
  const mentorHash = bcrypt.hashSync('Mentor@123', 10);
  await db.run(
    `INSERT OR IGNORE INTO users (id, name, email, password_hash, role, user_type, department) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [mentorId, 'Sarah Mentor', 'mentor@internportal.com', mentorHash, 'mentor', 'employee', 'Engineering']
  );

  // Create students with auto-generated SPX-YYYY-NNN intern IDs
  const students = [
    { name: 'Alice Johnson', email: 'alice@example.com' },
    { name: 'Bob Smith', email: 'bob@example.com' },
    { name: 'Carol White', email: 'carol@example.com' },
  ];

  for (const s of students) {
    const existing = await db.get('SELECT id FROM users WHERE email = ?', [s.email]);
    if (existing) continue;
    const id = uuidv4();
    const hash = bcrypt.hashSync('Intern@123', 10);
    await db.run(
      `INSERT INTO users (id, name, email, password_hash, role, user_type) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, s.name, s.email, hash, 'student', 'intern']
    );
    const internId = await generateInternId(db);
    await db.run(
      `INSERT INTO student_profiles (user_id, intern_id, batch_id, mentor_id, internship_start, internship_end) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, internId, batchId, mentorId, '2026-05-01', '2026-07-31']
    );
  }

  console.log('\n✅ SpireX Foundation Seed data created!\n');
  console.log('=== Login Credentials ===');
  console.log('Admin:   admin@internportal.com  / Admin@123');
  console.log('Mentor:  mentor@internportal.com / Mentor@123');
  console.log('Student: alice@example.com       / Intern@123');
  console.log('Student: bob@example.com         / Intern@123');
  console.log('Student: carol@example.com       / Intern@123');
  process.exit(0);
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
