// POST /api/admin-login { username, password } → sets a 12-hour session cookie.
// The single admin account is defined by the ADMIN_USER and ADMIN_PASSWORD environment variables.
const { env, send, readBody, sign, safeEqual, sessionCookie, SESSION_HOURS } = require('./_lib');

const wait = ms => new Promise(r => setTimeout(r, ms));

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' }, { Allow: 'POST' });
  const U = env('ADMIN_USER'), P = env('ADMIN_PASSWORD');
  if (!U || !P) return send(res, 500, { error: 'Admin login is not configured yet (ADMIN_USER / ADMIN_PASSWORD).' });

  const { username = '', password = '' } = await readBody(req);
  const ok = safeEqual(String(username).trim(), U) & safeEqual(String(password), P);   // both always checked
  if (!ok) { await wait(900); return send(res, 401, { error: 'Incorrect user ID or password.' }); }

  try {
    const token = sign({ u: U, exp: Date.now() + SESSION_HOURS * 3600e3 });
    return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(token, SESSION_HOURS * 3600) });
  } catch (e) { return send(res, 500, { error: e.message }); }
};
