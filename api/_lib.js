// Shared helpers for the RSVP + admin serverless functions (Vercel, Node 18+).
// Files starting with "_" are not turned into routes by Vercel.
const crypto = require('crypto');

const env = k => (process.env[k] || '').trim();

function send(res, status, data, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}

// Vercel usually parses JSON bodies into req.body; fall back to reading the stream.
async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (_) { return {}; } }
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 20000) break; chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (_) { return {}; }
}

// ---- Supabase REST (no extra packages needed) ----
function supabase() {
  const url = env('SUPABASE_URL').replace(/\/+$/, ''), key = env('SUPABASE_SERVICE_KEY');
  if (!url || !key) throw new Error('Database is not configured (SUPABASE_URL / SUPABASE_SERVICE_KEY).');
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;   // legacy service_role JWT
  return {
    async insert(table, row) {
      const r = await fetch(`${url}/rest/v1/${table}`, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      if (!r.ok) throw new Error('Insert failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
    },
    async select(table, query) {
      const r = await fetch(`${url}/rest/v1/${table}?${query}`, { headers });
      if (!r.ok) throw new Error('Read failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
      return r.json();
    },
    async remove(table, query) {
      const r = await fetch(`${url}/rest/v1/${table}?${query}`, { method: 'DELETE', headers: { ...headers, Prefer: 'return=representation' } });
      if (!r.ok) throw new Error('Delete failed: ' + r.status + ' ' + (await r.text()).slice(0, 200));
      return r.json();
    }
  };
}

// ---- Admin session: signed, HttpOnly cookie ----
const COOKIE = 'dj_admin';
const SESSION_HOURS = 12;
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
function secret() {
  const s = env('SESSION_SECRET');
  if (s.length < 24) throw new Error('SESSION_SECRET must be set (at least 24 characters).');
  return s;
}
function sign(payload) {
  const body = b64u(JSON.stringify(payload));
  const mac = b64u(crypto.createHmac('sha256', secret()).update(body).digest());
  return body + '.' + mac;
}
function verify(token) {
  if (!token || token.indexOf('.') < 0) return null;
  const [body, mac] = token.split('.');
  const good = b64u(crypto.createHmac('sha256', secret()).update(body).digest());
  if (!safeEqual(mac, good)) return null;
  try {
    const p = JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    return p && p.exp > Date.now() ? p : null;
  } catch (_) { return null; }
}
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
function cookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
}
function sessionCookie(token, maxAge) {
  const secure = env('INSECURE_COOKIES') === '1' ? '' : '; Secure';   // local testing only
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}
function requireAdmin(req, res) {
  let ok = null;
  try { ok = verify(cookies(req)[COOKIE]); } catch (e) { send(res, 500, { error: e.message }); return null; }
  if (!ok) { send(res, 401, { error: 'Please log in.' }); return null; }
  return ok;
}

module.exports = { env, send, readBody, supabase, sign, verify, safeEqual, sessionCookie, requireAdmin, SESSION_HOURS };
