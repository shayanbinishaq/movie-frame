import { getStore } from '@netlify/blobs';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';

const JWT_SECRET = process.env.JWT_SECRET || 'frame-open-source-default-secret-change-me';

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

function normalizeItem(raw) {
  const id = String(raw.id || 'frame-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
  const title = String(raw.name || raw.title || 'Untitled');
  const poster = String(raw.poster || raw.cover || '');
  return {
    ...raw,
    id,
    name: title,
    title,
    type: String(raw.type || 'tv'),
    status: String(raw.status || 'completed'),
    year: raw.year ? Number(raw.year) : '',
    episodesWatched: Number(raw.episodesWatched || 0),
    totalEpisodes: Number(raw.totalEpisodes || 0),
    rating: Number(raw.rating || 0),
    favorite: Boolean(raw.favorite),
    genres: Array.isArray(raw.genres) ? raw.genres.map(String) : [],
    poster,
    cover: poster,
    notes: String(raw.notes || ''),
    created: Number(raw.created || Date.now()),
    updated: Number(raw.updated || 0),
  };
}

export default async (req) => {
  try {
    const url = new URL(req.url);
    const route = url.pathname.replace(/^\/(\.netlify\/functions\/api|api)/, '');
    const method = req.method;

    // ─── REGISTER ───
    if (route === '/auth/register' && method === 'POST') {
      const body = await req.json();
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (username.length < 3) return json({ error: 'Username must be at least 3 characters' }, 400);
      if (password.length < 4) return json({ error: 'Password must be at least 4 characters' }, 400);

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      if (users.some((u) => u.username === username)) {
        return json({ error: 'Username is already taken' }, 409);
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = { id: crypto.randomUUID(), username, passwordHash, created: Date.now() };
      users.push(user);
      await usersStore.setJSON('all-users', users);

      const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '60d' });
      return json({ token, user: { id: user.id, username: user.username } }, 201);
    }

    // ─── LOGIN ───
    if (route === '/auth/login' && method === 'POST') {
      const body = await req.json();
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      const user = users.find((u) => u.username === username);
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return json({ error: 'Invalid username or password' }, 401);
      }

      const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '60d' });
      return json({ token, user: { id: user.id, username: user.username } });
    }

    // ─── PROTECTED ROUTES ───
    const user = getUserFromReq(req);
    if (!user) return json({ error: 'Authentication required' }, 401);

    if (route === '/auth/me' && method === 'GET') {
      return json({ user: { id: user.id, username: user.username } });
    }

    const libStore = store('frame-libraries');
    const key = `user-${user.id}`;

    if (route === '/items' && method === 'GET') {
      const items = (await libStore.get(key, { type: 'json' })) || [];
      return json(items.map(normalizeItem));
    }

    if (route === '/items' && method === 'POST') {
      const body = await req.json();
      const items = (await libStore.get(key, { type: 'json' })) || [];
      const item = normalizeItem({ ...body, created: body.created || Date.now(), updated: 0 });
      items.unshift(item);
      await libStore.setJSON(key, items);
      return json(item, 201);
    }

    if (route === '/items/import' && method === 'POST') {
      const { items: incoming = [], mode = 'merge' } = await req.json();
      const existing = mode === 'replace' ? [] : (await libStore.get(key, { type: 'json' })) || [];
      const map = new Map(existing.map((it) => [it.id, normalizeItem(it)]));
      for (const raw of incoming) {
        const item = normalizeItem(raw);
        map.set(item.id, item);
      }
      const merged = Array.from(map.values()).sort((a, b) => b.created - a.created);
      await libStore.setJSON(key, merged);
      return json(merged);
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