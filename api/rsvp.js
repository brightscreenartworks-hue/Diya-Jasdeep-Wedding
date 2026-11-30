// POST /api/rsvp — saves one RSVP to the shared database.
// The side (bride / groom) is fixed by the site the form was sent from, never by the browser.
const { env, send, readBody, supabase } = require('./_lib');

const SIDE = env('SITE_SIDE') || 'bride';
const FUNCTIONS = ['Cocktail', 'Heena Bazaar', 'Anand Karaj', 'Wedding Ceremony', 'Reception'];
const MEALS = ['Vegetarian', 'Non-Vegetarian', 'Jain', 'Vegan'];
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' }, { Allow: 'POST' });
  const b = await readBody(req);
  if (b.website) return send(res, 200, { ok: true });          // honeypot filled → bot, silently ignore

  const name = clip(b.name, 120), phone = clip(b.phone, 25);
  const digits = phone.replace(/\D/g, '');
  if (!name) return send(res, 400, { error: 'Name is required.' });
  if (digits.length < 10 || digits.length > 13) return send(res, 400, { error: 'A valid phone number is required.' });

  const attending = b.attending === true || b.attending === 'true';
  const guests = attending ? Math.min(10, Math.max(1, parseInt(b.guests, 10) || 1)) : 0;
  const functions = attending && Array.isArray(b.functions) ? b.functions.filter(f => FUNCTIONS.includes(f)) : [];
  const meal = attending && MEALS.includes(b.meal) ? b.meal : null;

  try {
    await supabase().insert('rsvps', {
      side: SIDE === 'groom' ? 'groom' : 'bride',
      name, phone, attending, guests, functions, meal,
      message: clip(b.message, 300) || null,
      user_agent: clip(req.headers['user-agent'], 200) || null
    });
    return send(res, 200, { ok: true });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'Could not save the RSVP.' });
  }
};
