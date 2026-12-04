/**
 * Generates sequential SpireX intern IDs in the format SPX-YYYY-NNN (e.g. SPX-2026-001).
 */
async function generateInternId(db, year = new Date().getUTCFullYear()) {
  const prefix = `SPX-${year}-`;
  const row = await db.get(
    `SELECT intern_id FROM student_profiles
     WHERE intern_id LIKE ?
     ORDER BY intern_id DESC LIMIT 1`,
    [`${prefix}%`]
  );

  let nextNum = 1;
  if (row && row.intern_id) {
    const tail = parseInt(row.intern_id.slice(prefix.length), 10);
    if (!Number.isNaN(tail)) {
      nextNum = tail + 1;
    }
  }

  return `${prefix}${String(nextNum).padStart(3, '0')}`;
}

module.exports = { generateInternId };
