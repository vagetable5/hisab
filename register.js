// mobile number <-> login id (kept inside this file so no other file is needed)
const DOM = 'phone.hisab.app';
function normPhone(v) {
  let d = String(v || '').replace(/[\s\-().]/g, '').replace(/[০-৯]/g, c => '০১২৩৪৫৬৭৮৯'.indexOf(c));
  if (d.startsWith('+')) d = d.slice(1);
  if (!/^\d{10,15}$/.test(d)) return null;
  if (d.startsWith('880')) return d;
  if (d.startsWith('0')) return '880' + d.slice(1);
  if (/^1\d{9}$/.test(d)) return '880' + d;
  return d;
}
function idToEmail(v) {
  v = String(v || '').trim();
  if (v.includes('@')) return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v.toLowerCase() : null;
  const p = normPhone(v);
  return p ? p + '@' + DOM : null;
}
function phoneLabel(email) {
  const e = String(email || '');
  if (!e.endsWith('@' + DOM)) return '';
  const d = e.split('@')[0];
  return d.startsWith('880') ? '0' + d.slice(3) : d;
}
const URL_ = process.env.SUPABASE_URL || 'https://bnjyohrpvwtxdsbagktt.supabase.co';
const SECRET = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN = (process.env.ADMIN_EMAIL || 'hisab@admin.com').toLowerCase();

function ah() {
  const h = { apikey: SECRET, 'Content-Type': 'application/json' };
  if (!SECRET.startsWith('sb_secret_')) h.Authorization = 'Bearer ' + SECRET;
  return h;
}

// Public endpoint: creates the account in a BANNED (pending) state.
// The password goes straight to Supabase Auth (hashed there); we never store it.
// The admin approves later (ban removed) or rejects (account deleted).
module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    if (!SECRET) return res.status(500).json({ error: 'সার্ভার সেটআপ অসম্পূর্ণ (SUPABASE_SERVICE_ROLE_KEY নেই)' });
    const b = req.body || {};
    if (b.website) return res.status(200).json({ ok: true });            // honeypot: bots fill this
    const name = String(b.name || '').trim().slice(0, 60);
    const password = String(b.password || '');
    const email = idToEmail(b.identifier);
    if (!name) return res.status(400).json({ error: 'আপনার নাম লিখুন' });
    if (!email) return res.status(400).json({ error: 'সঠিক মোবাইল নম্বর (যেমন ০১৭১২৩৪৫৬৭৮) বা ইমেইল দিন' });
    if (email === ADMIN) return res.status(400).json({ error: 'এই ইমেইল ব্যবহার করা যাবে না' });
    if (password.length < 6) return res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে' });

    const lr = await fetch(URL_ + '/auth/v1/admin/users?per_page=200', { headers: ah() });
    const lj = await lr.json();
    if (lr.ok) {
      const pending = (lj.users || []).filter(u => u.user_metadata && u.user_metadata.status === 'pending').length;
      if (pending >= 40) return res.status(429).json({ error: 'এখন অনেক আবেদন অপেক্ষায় আছে। পরে চেষ্টা করুন।' });
    }

    const r = await fetch(URL_ + '/auth/v1/admin/users', {
      method: 'POST', headers: ah(),
      body: JSON.stringify({
        email, password, email_confirm: true, ban_duration: '876000h',
        user_metadata: { name, phone: phoneLabel(email), status: 'pending', requested_at: new Date().toISOString() }
      })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const m = String(j.msg || j.message || j.error_description || j.error || '');
      if (/already|exists|registered/i.test(m) || j.error_code === 'email_exists')
        return res.status(409).json({ error: 'এই নম্বর/ইমেইল দিয়ে আগেই অ্যাকাউন্ট বা আবেদন আছে' });
      return res.status(r.status).json({ error: 'আবেদন জমা হয়নি: ' + m });
    }
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
module.exports.helpers = { normPhone, idToEmail, phoneLabel, DOM };
