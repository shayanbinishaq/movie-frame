import { getStore } from '@netlify/blobs';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';

const JWT_SECRET = process.env.JWT_SECRET || 'frame-open-source-default-secret-change-me';
const OTP_TTL_MS = 10 * 60 * 1000;

function store(name) {
  return getStore({ name, consistency: 'strong' });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function getUserFromReq(req) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

async function sendOtpEmail(to, otp, username) {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || `FRAME <${user}>`;

  if (!user || !pass) {
    throw new Error('SMTP credentials are not configured on the server');
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to,
    subject: 'Your FRAME password reset code',
    text: `Hi @${username},\n\nYour password reset OTP is: ${otp}\n\nThis code expires in 10 minutes. If you didn't request this, you can ignore this email.`,
    html: `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:440px;margin:auto;padding:24px;background:#101018;color:#ececf4;border-radius:14px;">
        <h2 style="margin:0 0 8px;">FRAME Password Reset</h2>
        <p style="color:#a4a4ba;margin:0 0 20px;">Hi <strong>@${username}</strong>, use this 6-digit code to reset your password:</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;background:#171722;border-radius:10px;color:#aa9eff;">
          ${otp}
        </div>
        <p style="color:#70708a;font-size:12px;margin:20px 0 0;">This code expires in 10 minutes. If you did not request this, ignore this email.</p>
      </div>
    `,
  });
}

const TYPE_MAP = { anime: 'Anime', tv: 'TV Show', 'tv show': 'TV Show', movie: 'Movie' };
const STATUS_MAP = {
  watching: 'Watching',
  completed: 'Completed',
  plan: 'Plan to Watch',
  'plan to watch': 'Plan to Watch',
  'on hold': 'On Hold',
  hold: 'On Hold',
  dropped: 'Dropped',
};

function normalizeItem(raw) {
  const id = String(raw.id || 'frame-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
  const title = String(raw.name || raw.title || 'Untitled');
  const poster = String(raw.poster || raw.cover || '');
  const rawType = String(raw.type || 'Anime').trim();
  const rawStatus = String(raw.status || 'Plan to Watch').trim();

  return {
    ...raw,
    id,
    name: title,
    title,
    type: TYPE_MAP[rawType.toLowerCase()] || rawType,
    status: STATUS_MAP[rawStatus.toLowerCase()] || rawStatus,
    year: raw.year ? Number(raw.year) : 0,
    season: Number(raw.season || 0),
    episode: Number(raw.episode ?? raw.episodesWatched ?? 0),
    totalEpisodes: Number(raw.totalEpisodes || 0),
    rating: Number(raw.rating || 0),
    favorite: Boolean(raw.favorite),
    genres: Array.isArray(raw.genres) ? raw.genres.map(String) : [],
    poster,
    cover: poster,
    notes: String(raw.notes || ''),
    order: raw.order !== undefined && raw.order !== null ? Number(raw.order) : null,
    created: Number(raw.created || Date.now()),
    updated: Number(raw.updated || 0),
  };
}

function sortByCustomOrder(items) {
  return items.map(normalizeItem).sort((a, b) => {
    if (a.order !== null && b.order !== null) return a.order - b.order;
    if (a.order !== null) return -1;
    if (b.order !== null) return 1;
    return b.created - a.created;
  });
}

export default async (req) => {
  try {
    const url = new URL(req.url);
    const route = url.pathname.replace(/^\/(\.netlify\/functions\/api|api)/, '');
    const method = req.method;

    if (route === '/auth/register' && method === 'POST') {
      const body = await req.json();
      const username = String(body.username || '').trim().toLowerCase();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (username.length < 3) return json({ error: 'Username must be at least 3 characters' }, 400);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid email address' }, 400);
      if (password.length < 4) return json({ error: 'Password must be at least 4 characters' }, 400);

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      if (users.some((u) => u.username === username)) {
        return json({ error: 'Username is already taken' }, 409);
      }
      if (users.some((u) => u.email === email)) {
        return json({ error: 'Email is already registered' }, 409);
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = { id: crypto.randomUUID(), username, email, passwordHash, created: Date.now() };
      users.push(user);
      await usersStore.setJSON('all-users', users);

      const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '60d' });
      return json({ token, user: { id: user.id, username: user.username, email: user.email } }, 201);
    }

    if (route === '/auth/login' && method === 'POST') {
      const body = await req.json();
      const identifier = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      const user = users.find((u) => u.username === identifier || (u.email && u.email === identifier));
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return json({ error: 'Invalid username or password' }, 401);
      }

      const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '60d' });
      return json({ token, user: { id: user.id, username: user.username, email: user.email || '' } });
    }

    if (route === '/auth/forgot-password' && method === 'POST') {
      const body = await req.json();
      const identifier = String(body.email || body.username || '').trim().toLowerCase();
      if (!identifier) return json({ error: 'Enter your email or username' }, 400);

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      const target = users.find((u) => (u.email && u.email === identifier) || u.username === identifier);

      if (!target || !target.email) {
        return json({ error: 'No account with a registered email found' }, 404);
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      const otpHash = await bcrypt.hash(otp, 10);

      const otpStore = store('frame-otps');
      await otpStore.setJSON(`otp-${target.id}`, {
        otpHash,
        expiresAt: Date.now() + OTP_TTL_MS,
      });

      await sendOtpEmail(target.email, otp, target.username);
      return json({ ok: true, message: 'OTP sent to your email' });
    }

    if (route === '/auth/reset-password' && method === 'POST') {
      const body = await req.json();
      const identifier = String(body.email || body.username || '').trim().toLowerCase();
      const otp = String(body.otp || '').trim();
      const newPassword = String(body.newPassword || '');

      if (!identifier || !otp) return json({ error: 'Email/username and OTP are required' }, 400);
      if (newPassword.length < 4) return json({ error: 'New password must be at least 4 characters' }, 400);

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      const idx = users.findIndex((u) => (u.email && u.email === identifier) || u.username === identifier);
      if (idx === -1) return json({ error: 'Account not found' }, 404);

      const target = users[idx];
      const otpStore = store('frame-otps');
      const record = await otpStore.get(`otp-${target.id}`, { type: 'json' });
      if (!record || Date.now() > record.expiresAt) {
        return json({ error: 'OTP expired or not requested' }, 400);
      }

      const valid = await bcrypt.compare(otp, record.otpHash);
      if (!valid) return json({ error: 'Invalid OTP code' }, 401);

      target.passwordHash = await bcrypt.hash(newPassword, 10);
      users[idx] = target;
      await usersStore.setJSON('all-users', users);
      await otpStore.delete(`otp-${target.id}`);

      const token = jwt.sign({ id: target.id, username: target.username }, JWT_SECRET, { expiresIn: '60d' });
      return json({ token, user: { id: target.id, username: target.username, email: target.email || '' } });
    }

    const user = getUserFromReq(req);
    if (!user) return json({ error: 'Authentication required' }, 401);

    if (route === '/auth/me' && method === 'GET') {
      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      const full = users.find((u) => u.id === user.id);
      return json({ user: { id: user.id, username: user.username, email: full?.email || '' } });
    }

    if (route === '/auth/set-email' && method === 'POST') {
      const body = await req.json();
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: 'Enter a valid email address' }, 400);
      }

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      if (users.some((u) => u.email === email && u.id !== user.id)) {
        return json({ error: 'Email is already used by another account' }, 409);
      }
      const idx = users.findIndex((u) => u.id === user.id);
      if (idx === -1) return json({ error: 'User not found' }, 404);

      users[idx].email = email;
      await usersStore.setJSON('all-users', users);
      return json({ ok: true, email });
    }

    const libStore = store('frame-libraries');
    const key = `user-${user.id}`;

    if (route === '/items' && method === 'GET') {
      const items = (await libStore.get(key, { type: 'json' })) || [];
      return json(sortByCustomOrder(items));
    }

    if (route === '/items' && method === 'POST') {
      const body = await req.json();
      const items = sortByCustomOrder((await libStore.get(key, { type: 'json' })) || []);
      const item = normalizeItem({ ...body, order: 0, created: body.created || Date.now(), updated: 0 });
      const reindexed = [item, ...items].map((it, idx) => ({ ...it, order: idx }));
      await libStore.setJSON(key, reindexed);
      return json(item, 201);
    }

    if (route === '/items/reorder' && method === 'PUT') {
      const { orderedIds = [] } = await req.json();
      const items = (await libStore.get(key, { type: 'json' })) || [];
      const posMap = new Map(orderedIds.map((id, idx) => [id, idx]));
      const updated = sortByCustomOrder(
        items.map((it) => ({
          ...it,
          order: posMap.has(it.id) ? posMap.get(it.id) : (it.order ?? 999999),
        }))
      ).map((it, idx) => ({ ...it, order: idx }));
      await libStore.setJSON(key, updated);
      return json(updated);
    }

    if (route === '/items/import' && method === 'POST') {
      const { items: incoming = [], mode = 'merge' } = await req.json();
      const existing = mode === 'replace' ? [] : (await libStore.get(key, { type: 'json' })) || [];
      const map = new Map(existing.map((it) => [it.id, normalizeItem(it)]));
      for (const raw of incoming) {
        const item = normalizeItem(raw);
        map.set(item.id, item);
      }
      const merged = Array.from(map.values()).map((it, idx) => ({ ...it, order: idx }));
      await libStore.setJSON(key, merged);
      return json(merged);
    }

    if (route === '/items/bulk-posters' && method === 'PUT') {
      const { updates = {} } = await req.json();
      const items = (await libStore.get(key, { type: 'json' })) || [];
      const updated = items.map((it) => {
        const nextPoster = updates[it.id];
        if (!nextPoster) return it;
        return {
          ...it,
          poster: String(nextPoster),
          cover: String(nextPoster),
        };
      });
      await libStore.setJSON(key, updated);
      return json(sortByCustomOrder(updated));
    }

    if (route.startsWith('/items/')) {
      const id = route.slice('/items/'.length);
      const items = (await libStore.get(key, { type: 'json' })) || [];
      if (method === 'PUT') {
        const body = await req.json();
        const idx = items.findIndex((x) => x.id === id);
        if (idx === -1) return json({ error: 'Not found' }, 404);
        items[idx] = normalizeItem({ ...items[idx], ...body, id, updated: Date.now() });
        await libStore.setJSON(key, items);
        return json(items[idx]);
      }
      if (method === 'DELETE') {
        await libStore.setJSON(key, items.filter((x) => x.id !== id));
        return json({ ok: true });
      }
    }

    return json({ error: 'Not found' }, 404);
  } catch (err) {
    return json({ error: err.message || 'Server error' }, 500);
  }
};

export const config = {
  path: ['/api/*', '/.netlify/functions/api/*'],
};