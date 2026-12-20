import { isAdmin, json, unauthorized } from '../../_lib/auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

// GET /api/bookings  — admin only. Filters: status, from, to, q, limit, offset
export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return unauthorized();

  const url = new URL(request.url);
  const status = url.searchParams.get('status');
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  const q = (url.searchParams.get('q') || '').trim();
  const limit = Math.min(Number(url.searchParams.get('limit')) || 200, 500);
  const offset = Math.max(Number(url.searchParams.get('offset')) || 0, 0);

  const where = [];
  const params = [];
  if (status && STATUSES.includes(status)) { where.push('status = ?'); params.push(status); }
  if (from && DATE_RE.test(from)) { where.push('service_date >= ?'); params.push(from); }
  if (to && DATE_RE.test(to)) { where.push('service_date <= ?'); params.push(to); }
  if (q) {
    where.push('(customer_name LIKE ? OR customer_email LIKE ? OR customer_phone LIKE ? OR id LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const list = await env.DB.prepare(
    `SELECT * FROM bookings ${clause} ORDER BY service_date DESC, created_at DESC LIMIT ? OFFSET ?`
  ).bind(...params, limit, offset).all();

  const month = new Date().toISOString().slice(0, 7);
  const stats = await env.DB.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'pending'   THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
      SUM(CASE WHEN substr(service_date, 1, 7) = ? THEN 1 ELSE 0 END) AS this_month,
      SUM(CASE WHEN status <> 'cancelled' THEN COALESCE(amount_cents, 0) ELSE 0 END) AS revenue_cents
    FROM bookings
  `).bind(month).first();

  return json({ bookings: list.results, stats, limit, offset });
}

// POST /api/bookings — public booking submission
export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  // Honeypot: bots fill hidden fields. Pretend success, store nothing.
  if (body.website) return json({ ok: true, id: null }, 201);

  const name = String(body.customer_name || '').trim().slice(0, 120);
  const email = String(body.customer_email || '').trim().toLowerCase().slice(0, 200);
  const phone = String(body.customer_phone || '').trim().slice(0, 40);
  const address = String(body.service_address || '').trim().slice(0, 400);
  const serviceName = String(body.service_name || '').trim().slice(0, 120);
  const servicePrice = String(body.service_price || '').trim().slice(0, 120);
  const notes = String(body.notes || '').trim().slice(0, 2000);
  const date = String(body.service_date || '').trim();

  const errors = [];
  if (name.length < 2) errors.push('Please enter your name.');
  if (!EMAIL_RE.test(email)) errors.push('Please enter a valid email address.');
  if (phone.replace(/\D/g, '').length < 7) errors.push('Please enter a valid phone number.');
  if (!serviceName) errors.push('Please choose a service.');
  if (!DATE_RE.test(date)) errors.push('Please choose a service date.');
  if (errors.length) return json({ error: errors[0], errors }, 400);

  const today = new Date().toISOString().slice(0, 10);
  if (date < today) return json({ error: 'That date has already passed.' }, 400);

  const blackout = await env.DB.prepare(
    'SELECT reason FROM blackout_dates WHERE service_date = ?'
  ).bind(date).first();
  if (blackout) return json({ error: 'That date is not available.' }, 409);

  const clash = await env.DB.prepare(
    "SELECT id FROM bookings WHERE service_date = ? AND status <> 'cancelled'"
  ).bind(date).first();
  if (clash) return json({ error: 'That date is already booked. Please pick another.' }, 409);

  const id = `KMS-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
  const amount = Number.isFinite(Number(body.amount_cents)) && body.amount_cents !== null
    ? Math.round(Number(body.amount_cents))
    : null;

  try {
    await env.DB.prepare(`
      INSERT INTO bookings
        (id, service_date, status, customer_name, customer_email, customer_phone,
         service_address, service_name, service_price, notes, amount_cents, source,
         created_at, updated_at)
      VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, 'web', datetime('now'), datetime('now'))
    `).bind(id, date, name, email, phone, address, serviceName, servicePrice, notes, amount).run();
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return json({ error: 'That date is already booked. Please pick another.' }, 409);
    }
    throw err;
  }

  return json({ ok: true, id }, 201);
}
