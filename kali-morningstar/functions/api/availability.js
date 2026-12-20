import { json } from '../_lib/auth.js';

// GET /api/availability?month=YYYY-MM — public. Booked + blackout dates for a month.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const month = url.searchParams.get('month') || new Date().toISOString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return json({ error: 'Invalid month' }, 400);

  const booked = await env.DB.prepare(
    "SELECT service_date FROM bookings WHERE status <> 'cancelled' AND substr(service_date, 1, 7) = ?"
  ).bind(month).all();

  const blackout = await env.DB.prepare(
    'SELECT service_date, reason FROM blackout_dates WHERE substr(service_date, 1, 7) = ?'
  ).bind(month).all();

  return json(
    {
      month,
      booked: booked.results.map(r => r.service_date),
      blackout: blackout.results
    },
    200,
    { 'Cache-Control': 'public, max-age=60' }
  );
}
