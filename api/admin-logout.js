// POST /api/admin-logout → clears the session cookie.
const { send, sessionCookie } = require('./_lib');

module.exports = async (req, res) => {
  send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
};
