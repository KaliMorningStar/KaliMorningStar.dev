import { checkPassword, createSession, json } from '../../_lib/auth.js';

// POST /api/admin/login — body: { password }
export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_TOKEN) {
    return json({ error: 'ADMIN_TOKEN is not configured for this project.' }, 500);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  if (!(await checkPassword(env, body.password))) {
    // Small delay to slow down guessing.
    await new Promise(r => setTimeout(r, 400));
    return json({ error: 'Incorrect password' }, 401);
  }

  return json({ ok: true }, 200, { 'Set-Cookie': await createSession(env) });
}
