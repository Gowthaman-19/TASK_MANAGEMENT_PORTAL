const { v4: uuidv4 } = require('uuid');

async function logAudit(db, { actorId = null, action, entity = null, entityId = null, details = null }) {
  const payload = details && typeof details !== 'string' ? JSON.stringify(details) : details;
  await db.run(
    `INSERT INTO audit_logs (id, actor_id, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?, ?)`,
    [uuidv4(), actorId, action, entity, entityId, payload]
  );
}

module.exports = { logAudit };
