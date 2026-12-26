// Admin sign-in shared by the functions in /api.
//   ADMIN_PASSWORD   required: the password for this workspace (12+ characters)
//   ADMIN_USER       optional: the user name, default "admin"
//   SESSION_SECRET   optional: a long random string that signs the session cookie
// Without ADMIN_PASSWORD nobody can sign in, and chat, search and images stay locked.
const COOKIE = 'cerevik_session';
const DAYS = 14;
const enc = new TextEncoder();

export const authConfigured = () => (process.env.ADMIN_PASSWORD || '').length >= 12;
export const adminUser = () => process.env.ADMIN_USER || 'admin';

const secret = () => `${process.env.SESSION_SECRET || ''}|${process.env.ADMIN_PASSWORD || ''}`;
async function sign(text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Compares signatures of the values, so timing says nothing about the password.
export async function checkLogin(user, password) {
  if (!authConfigured()) return false;
  const [u1, u2, p1, p2] = await Promise.all([sign(`u:${user}`), sign(`u:${adminUser()}`), sign(`p:${password}`), sign(`p:${process.env.ADMIN_PASSWORD}`)]);
  const okUser = same(u1, u2), okPass = same(p1, p2);
  return okUser && okPass;
}

const attrs = (req) => `Path=/; HttpOnly; SameSite=Strict${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;
export async function sessionCookie(req) {
  const exp = String(Date.now() + DAYS * 86400e3);
  return `${COOKIE}=${exp}.${await sign(`s:${adminUser()}:${exp}`)}; Max-Age=${DAYS * 86400}; ${attrs(req)}`;
}
export const clearCookie = (req) => `${COOKIE}=; Max-Age=0; ${attrs(req)}`;

export async function isAdmin(req) {
  if (!authConfigured()) return false;
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([a-f0-9]{64})`).exec(req.headers.get('cookie') || '');
  if (!m || Number(m[1]) < Date.now()) return false;
  return same(m[2], await sign(`s:${adminUser()}:${m[1]}`));
}

// Returns a 401 response when the visitor is not signed in, otherwise null.
export async function guard(req) {
  if (await isAdmin(req)) return null;
  return new Response(JSON.stringify({ error: 'Sign in as admin first.', signin: true }), { status: 401, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
