// Shared helpers for Pages Functions. Files under _lib are not routed.
const COOKIE = 'kms_admin';
const TTL_MS = 12 * 60 * 60 * 1000;
const enc = new TextEncoder();

async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

function getCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

export async function createSession(env) {
  const exp = Date.now() + TTL_MS;
  const sig = await hmacHex(env.ADMIN_TOKEN, String(exp));
  return `${COOKIE}=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${TTL_MS / 1000}`;
}

export function clearSession() {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}

export async function isAdmin(request, env) {
  if (!env.ADMIN_TOKEN) return false;
  const token = getCookie(request, COOKIE);
  if (!token) return false;
  const [expStr, sig] = token.split('.');
  const exp = Number(expStr);
  if (!exp || !sig || Date.now() > exp) return false;
  return timingSafeEqual(sig, await hmacHex(env.ADMIN_TOKEN, expStr));
}

export async function checkPassword(env, password) {
  if (!env.ADMIN_TOKEN || typeof password !== 'string') return false;
  const [given, expected] = await Promise.all([
    sha256Hex(password),
    sha256Hex(env.ADMIN_TOKEN)
  ]);
  return timingSafeEqual(given, expected);
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers
    }
  });
}

export function unauthorized() {
  return json({ error: 'Unauthorized' }, 401);
}
