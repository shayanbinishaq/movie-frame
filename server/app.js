import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { getUsers, saveUsers, getUserItems, saveUserItems } from './storage.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const JWT_SECRET = process.env.JWT_SECRET || 'frame-open-source-default-secret-change-me';

function signToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '60d' });
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

// Register new user account
app.post('/api/auth/register', async (req, res) => {
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (username.length < 3) return res.status(400).json({ error: 'Username must be at least 3 characters' });
    if (password.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });

    const users = await getUsers();
    if (users.some(u => u.username === username)) {
      return res.status(409).json({ error: 'Username is already taken' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = {
      id: crypto.randomUUID(),
      username,
      passwordHash,
      created: Date.now()
    };
    users.push(user);
    await saveUsers(users);

    const token = signToken(user);
    res.status(201).json({ token, user: { id: user.id, username: user.username } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login to existing user account
app.post('/api/auth/login', async (req, res) => {
  try {
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const users = await getUsers();
    const user = users.find(u => u.username === username);
    if (!user) return res.status(401).json({ error: 'Invalid username or password' });

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Invalid username or password' });

    const token = signToken(user);
    res.json({ token, user: { id: user.id, username: user.username } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Verify current session
app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.json({ user: { id: req.user.id, username: req.user.username } });
});

// GET logged-in user's items
app.get('/api/items', authMiddleware, async (req, res) => {
  try {
    const items = await getUserItems(req.user.id);
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST create item
app.post('/api/items', authMiddleware, async (req, res) => {
  try {
    const items = await getUserItems(req.user.id);
    const it = { ...req.body, created: req.body.created || Date.now(), updated: 0 };
    items.unshift(it);
    await saveUserItems(req.user.id, items);
    res.status(201).json(it);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update item
app.put('/api/items/:id', authMiddleware, async (req, res) => {
  try {
    const items = await getUserItems(req.user.id);
    const idx = items.findIndex(x => x.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Item not found' });
    items[idx] = { ...items[idx], ...req.body, id: req.params.id, updated: Date.now() };
    await saveUserItems(req.user.id, items);
    res.json(items[idx]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE item
app.delete('/api/items/:id', authMiddleware, async (req, res) => {
  try {
    const items = await getUserItems(req.user.id);
    const next = items.filter(x => x.id !== req.params.id);
    await saveUserItems(req.user.id, next);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST bulk import (merge or replace)
app.post('/api/items/import', authMiddleware, async (req, res) => {
  try {
    const { items: incoming = [], mode = 'merge' } = req.body;
    const existing = mode === 'replace' ? [] : await getUserItems(req.user.id);
    const map = new Map(existing.map(it => [it.id, it]));

    for (const raw of incoming) {
      const id = raw.id || ('frame-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
      map.set(id, {
        id,
        name: raw.name || raw.title || 'Untitled',
        type: raw.type || 'Anime',
        status: raw.status || 'Plan to Watch',
        season: Number(raw.season) || 0,
        episode: Number(raw.episode) || 0,
        totalEpisodes: Number(raw.totalEpisodes) || 0,
        rating: Number(raw.rating) || 0,
        notes: raw.notes || '',
        created: Number(raw.created) || Date.now(),
        updated: Number(raw.updated) || 0,
        poster: raw.poster || '',
        year: Number(raw.year) || 0,
        genres: Array.isArray(raw.genres) ? raw.genres : [],
        favorite: Boolean(raw.favorite),
        completed: raw.completed || ''
      });
    }

    const merged = Array.from(map.values()).sort((a, b) => b.created - a.created);
    await saveUserItems(req.user.id, merged);
    res.json(merged);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default app;
