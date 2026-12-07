// POST /api/admin-delete  { ids: [1, 2, 3] } → permanently deletes those RSVPs. Admin session required.
const { send, readBody, supabase, requireAdmin } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' }, { Allow: 'POST' });
  if (!requireAdmin(req, res)) return;
  if (!/application\/json/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'Send JSON.' });
  const body = await readBody(req);
  const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(Number))]
    .filter(n => Number.isSafeInteger(n) && n > 0);
  if (!ids.length) return send(res, 400, { error: 'No responses selected.' });
  if (ids.length > 1000) return send(res, 400, { error: 'Too many at once (max 1000).' });
  try {
    const gone = await supabase().remove('rsvps', 'id=in.(' + ids.join(',') + ')&select=id');
    return send(res, 200, { deleted: gone.map(r => r.id) });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'Could not delete. Please try again.' });
  }
};
