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
      const password = String(body.password || '');
      const recoveryCode = String(body.recoveryCode || '').trim().toLowerCase();
      if (username.length < 3) return json({ error: 'Username must be at least 3 characters' }, 400);
      if (password.length < 4) return json({ error: 'Password must be at least 4 characters' }, 400);
      if (recoveryCode.length < 4) return json({ error: 'Recovery code must be at least 4 characters' }, 400);

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      if (users.some((u) => u.username === username)) {
        return json({ error: 'Username is already taken' }, 409);
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const recoveryCodeHash = await bcrypt.hash(recoveryCode, 10);
      const user = { id: crypto.randomUUID(), username, passwordHash, recoveryCodeHash, created: Date.now() };
      users.push(user);
      await usersStore.setJSON('all-users', users);

      const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '60d' });
      return json({ token, user: { id: user.id, username: user.username } }, 201);
    }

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

    if (route === '/auth/reset-password' && method === 'POST') {
      const body = await req.json();
      const username = String(body.username || '').trim().toLowerCase();
      const recoveryCode = String(body.recoveryCode || '').trim().toLowerCase();
      const newPassword = String(body.newPassword || '');

      if (!username || !recoveryCode) return json({ error: 'Username and recovery code are required' }, 400);
      if (newPassword.length < 4) return json({ error: 'New password must be at least 4 characters' }, 400);

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      const idx = users.findIndex((u) => u.username === username);
      if (idx === -1) return json({ error: 'Invalid username or recovery code' }, 401);

      const target = users[idx];
      const adminKey = String(process.env.ADMIN_RESET_KEY || '').trim().toLowerCase();
      const matchesAdmin = Boolean(adminKey) && recoveryCode === adminKey;
      const matchesUser = target.recoveryCodeHash
        ? await bcrypt.compare(recoveryCode, target.recoveryCodeHash)
        : false;

      if (!matchesUser && !matchesAdmin) {
        return json({ error: 'Invalid username or recovery code' }, 401);
      }

      target.passwordHash = await bcrypt.hash(newPassword, 10);
      users[idx] = target;
      await usersStore.setJSON('all-users', users);

      const token = jwt.sign({ id: target.id, username: target.username }, JWT_SECRET, { expiresIn: '60d' });
      return json({ token, user: { id: target.id, username: target.username } });
    }

    const user = getUserFromReq(req);
    if (!user) return json({ error: 'Authentication required' }, 401);

    if (route === '/auth/me' && method === 'GET') {
      return json({ user: { id: user.id, username: user.username } });
    }

    if (route === '/auth/set-recovery-code' && method === 'POST') {
      const body = await req.json();
      const recoveryCode = String(body.recoveryCode || '').trim().toLowerCase();
      if (recoveryCode.length < 4) {
        return json({ error: 'Recovery code must be at least 4 characters' }, 400);
      }

      const usersStore = store('frame-users');
      const users = (await usersStore.get('all-users', { type: 'json' })) || [];
      const idx = users.findIndex((u) => u.id === user.id);
      if (idx === -1) return json({ error: 'User not found' }, 404);

      users[idx].recoveryCodeHash = await bcrypt.hash(recoveryCode, 10);
      await usersStore.setJSON('all-users', users);
      return json({ ok: true });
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