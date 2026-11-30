// GET /api/admin-rsvps → every RSVP from both sites, newest first. Admin session required.
const { send, supabase, requireAdmin } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { error: 'Use GET.' }, { Allow: 'GET' });
  if (!requireAdmin(req, res)) return;
  try {
    const rows = await supabase().select('rsvps',
      'select=id,created_at,side,name,phone,attending,guests,functions,meal,message&order=created_at.desc&limit=5000');
    return send(res, 200, { rows, now: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'Could not load RSVPs. Check the database settings.' });
  }
};
