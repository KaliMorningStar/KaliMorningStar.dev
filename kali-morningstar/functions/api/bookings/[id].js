import { isAdmin, json, unauthorized } from '../../_lib/auth.js';

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

// GET /api/bookings/:id — admin only
export async function onRequestGet({ request, env, params }) {
  if (!(await isAdmin(request, env))) return unauthorized();
  const row = await env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(params.id).first();
  if (!row) return json({ error: 'Booking not found' }, 404);
  return json({ booking: row });
}

// PATCH /api/bookings/:id — admin only, body: { status }
export async function onRequestPatch({ request, env, params }) {
  if (!(await isAdmin(request, env))) return unauthorized();

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const status = String(body.status || '');
  if (!STATUSES.includes(status)) return json({ error: 'Invalid status' }, 400);

  const res = await env.DB.prepare(
    "UPDATE bookings SET status = ?, updated_at = datetime('now') WHERE id = ?"
  ).bind(status, params.id).run();

  if (!res.meta.changes) return json({ error: 'Booking not found' }, 404);
  return json({ ok: true, status });
}

// DELETE /api/bookings/:id — admin only
export async function onRequestDelete({ request, env, params }) {
  if (!(await isAdmin(request, env))) return unauthorized();
  const res = await env.DB.prepare('DELETE FROM bookings WHERE id = ?').bind(params.id).run();
  if (!res.meta.changes) return json({ error: 'Booking not found' }, 404);
  return json({ ok: true });
}
