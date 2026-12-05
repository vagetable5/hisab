const URL_ = process.env.SUPABASE_URL || 'https://bnjyohrpvwtxdsbagktt.supabase.co';
const PUB = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_tKo90rKlwMian14wYuBvXw_JgpQs-u4';
const SECRET = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN = (process.env.ADMIN_EMAIL || 'hisab@admin.com').toLowerCase();

function ah() {
  const h = { apikey: SECRET, 'Content-Type': 'application/json' };
  if (!SECRET.startsWith('sb_secret_')) h.Authorization = 'Bearer ' + SECRET;
  return h;
}

module.exports = async (req, res) => {
  try {
    if (!SECRET) return res.status(500).json({ error: 'Vercel-এ SUPABASE_SERVICE_ROLE_KEY সেট করা নেই' });
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!token) return res.status(401).json({ error: 'আগে লগইন করুন' });

    const u = await fetch(URL_ + '/auth/v1/user', { headers: { apikey: PUB, Authorization: 'Bearer ' + token } });
    const me = await u.json();
    if (!u.ok || !me.email || me.email.toLowerCase() !== ADMIN)
      return res.status(403).json({ error: 'শুধু অ্যাডমিন এটা করতে পারবে' });

    if (req.method === 'GET') {
      const r = await fetch(URL_ + '/auth/v1/admin/users?per_page=200', { headers: ah() });
      const j = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: j.msg || j.message || 'তালিকা আনা যায়নি' });
      return res.status(200).json({ users: (j.users || []).map(x => ({ id: x.id, email: x.email, created_at: x.created_at })) });
    }

    if (req.method === 'POST') {
      const { email, password } = req.body || {};
      if (!email || !password || password.length < 6)
        return res.status(400).json({ error: 'সঠিক ইমেইল ও কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন' });
      const r = await fetch(URL_ + '/auth/v1/admin/users', {
        method: 'POST', headers: ah(),
        body: JSON.stringify({ email: String(email).trim(), password, email_confirm: true })
      });
      const j = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: j.msg || j.message || 'ইউজার বানানো যায়নি' });
      return res.status(200).json({ ok: true, id: j.id });
    }

    if (req.method === 'DELETE') {
      const id = req.query.id;
      if (!id) return res.status(400).json({ error: 'ইউজার আইডি নেই' });
      if (id === me.id) return res.status(400).json({ error: 'নিজের অ্যাকাউন্ট মোছা যাবে না' });
      const r = await fetch(URL_ + '/auth/v1/admin/users/' + encodeURIComponent(id), { method: 'DELETE', headers: ah() });
      if (!r.ok) { const j = await r.json().catch(() => ({})); return res.status(r.status).json({ error: j.msg || j.message || 'মোছা যায়নি' }); }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
