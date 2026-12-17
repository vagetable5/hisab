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
const PUB = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_tKo90rKlwMian14wYuBvXw_JgpQs-u4';
const SECRET = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ADMIN = (process.env.ADMIN_EMAIL || 'hisab@admin.com').toLowerCase();

function ah() {
  const h = { apikey: SECRET, 'Content-Type': 'application/json' };
  if (!SECRET.startsWith('sb_secret_')) h.Authorization = 'Bearer ' + SECRET;
  return h;
}
const msg = (j, d) => (j && (j.msg || j.message || j.error_description || j.error)) || d;

module.exports = async (req, res) => {
  try {
    if (!SECRET) return res.status(500).json({ error: 'Vercel-এ SUPABASE_SERVICE_ROLE_KEY সেট করা নেই' });
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (!token) return res.status(401).json({ error: 'আগে লগইন করুন' });

    const u = await fetch(URL_ + '/auth/v1/user', { headers: { apikey: PUB, Authorization: 'Bearer ' + token } });
    const me = await u.json();
    if (!u.ok || !me.email) return res.status(401).json({ error: 'লগইন মেয়াদ শেষ, আবার লগইন করুন' });
    const isAdmin = me.email.toLowerCase() === ADMIN;
    const self = req.query.self === '1';

    // নিজের তথ্য বদলানো (যেকোনো ইউজার)
    // বাকি সব কাজ শুধু অ্যাডমিন
    if (!(self && req.method === 'PUT') && !isAdmin)
      return res.status(403).json({ error: 'শুধু অ্যাডমিন এটা করতে পারবে' });

    if (req.method === 'GET') {
      const r = await fetch(URL_ + '/auth/v1/admin/users?per_page=200', { headers: ah() });
      const j = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: msg(j, 'তালিকা আনা যায়নি') });
      return res.status(200).json({
        users: (j.users || []).map(x => ({
          id: x.id, email: x.email, name: (x.user_metadata && x.user_metadata.name) || '',
          phone: (x.user_metadata && x.user_metadata.phone) || phoneLabel(x.email),
          status: (x.user_metadata && x.user_metadata.status) || 'active', created_at: x.created_at
        }))
      });
    }

    if (req.method === 'POST') {
      const { email, password, name } = req.body || {};
      if (!email || !password || password.length < 6)
        return res.status(400).json({ error: 'সঠিক ইমেইল ও কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন' });
      const r = await fetch(URL_ + '/auth/v1/admin/users', {
        method: 'POST', headers: ah(),
        body: JSON.stringify({
          email: String(email).trim(), password, email_confirm: true,
          user_metadata: { name: String(name || '').trim(), phone: phoneLabel(String(email).trim().toLowerCase()), status: 'active' }
        })
      });
      const j = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: msg(j, 'ইউজার বানানো যায়নি') });
      return res.status(200).json({ ok: true, id: j.id });
    }

    if (req.method === 'PUT') {
      const b = req.body || {};
      const id = self ? me.id : b.id;
      if (!id) return res.status(400).json({ error: 'ইউজার আইডি নেই' });

      const tr = await fetch(URL_ + '/auth/v1/admin/users/' + encodeURIComponent(id), { headers: ah() });
      const tu = await tr.json();
      if (!tr.ok) return res.status(tr.status).json({ error: msg(tu, 'ইউজার পাওয়া যায়নি') });

      const p = {};
      const meta = Object.assign({}, tu.user_metadata || {});
      let metaChanged = false;
      if (b.approve) {
        if (!isAdmin || self) return res.status(403).json({ error: 'শুধু অ্যাডমিন অনুমোদন দিতে পারে' });
        p.ban_duration = 'none'; meta.status = 'active'; metaChanged = true;
      }
      if (b.email && b.email.trim().toLowerCase() !== (tu.email || '').toLowerCase()) {
        if ((tu.email || '').toLowerCase() === ADMIN)
          return res.status(400).json({ error: 'অ্যাডমিনের ইমেইল বদলানো যাবে না' });
        p.email = b.email.trim().toLowerCase();
        p.email_confirm = true;
        meta.phone = phoneLabel(p.email); metaChanged = true;
      }
      if (b.password) {
        if (String(b.password).length < 6) return res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে' });
        p.password = b.password;
      }
      if (typeof b.name === 'string') { meta.name = b.name.trim(); metaChanged = true; }
      if (metaChanged) p.user_metadata = meta;
      if (!Object.keys(p).length) return res.status(200).json({ ok: true });

      const r = await fetch(URL_ + '/auth/v1/admin/users/' + encodeURIComponent(id), {
        method: 'PUT', headers: ah(), body: JSON.stringify(p)
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(r.status).json({ error: msg(j, 'আপডেট করা যায়নি') });
      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const id = req.query.id;
      if (!id) return res.status(400).json({ error: 'ইউজার আইডি নেই' });
      if (id === me.id) return res.status(400).json({ error: 'নিজের অ্যাকাউন্ট মোছা যাবে না' });
      const r = await fetch(URL_ + '/auth/v1/admin/users/' + encodeURIComponent(id), { method: 'DELETE', headers: ah() });
      if (!r.ok) { const j = await r.json().catch(() => ({})); return res.status(r.status).json({ error: msg(j, 'মোছা যায়নি') }); }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
};
