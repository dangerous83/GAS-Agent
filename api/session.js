// GET    /api/session  →  { admin, configured, user }
// POST   /api/session  { user, password }  →  signs in and sets the session cookie
// DELETE /api/session  →  signs out
import { authConfigured, adminUser, checkLogin, sessionCookie, clearCookie, isAdmin } from './_auth.js';

export const config = { runtime: 'edge' };

const reply = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
// Slows down password guessing. This is per server instance, so a long password still matters most.
const fails = { n: 0, until: 0 };

export default async function handler(req) {
  if (req.method === 'GET') {
    const admin = await isAdmin(req);
    return reply({ admin, configured: authConfigured(), user: admin ? adminUser() : undefined });
  }
  if (req.method === 'DELETE') return reply({ admin: false }, 200, { 'set-cookie': clearCookie(req) });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);
  if (!authConfigured()) return reply({ error: 'Set ADMIN_PASSWORD (12 or more characters) in your hosting settings, then redeploy.' }, 503);
  if (!(req.headers.get('content-type') || '').includes('application/json')) return reply({ error: 'Send JSON.' }, 415);
  if (Date.now() < fails.until) return reply({ error: 'Too many attempts. Wait a minute and try again.' }, 429);
  let b; try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch { return reply({ error: 'The request was not valid JSON.' }, 400); }
  if (await checkLogin(String(b?.user || '').trim(), String(b?.password || ''))) {
    fails.n = 0;
    return reply({ admin: true, user: adminUser() }, 200, { 'set-cookie': await sessionCookie(req) });
  }
  if (++fails.n >= 8) { fails.n = 0; fails.until = Date.now() + 60e3; }
  await new Promise((r) => setTimeout(r, 700));
  return reply({ error: 'That user name or password is not right.' }, 401);
}
