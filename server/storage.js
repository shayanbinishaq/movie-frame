import fs from 'node:fs/promises';
import path from 'node:path';
import { getStore } from '@netlify/blobs';

const LOCAL_DIR = path.resolve('.local-data');

function isNetlifyEnv() {
  return Boolean(process.env.NETLIFY || process.env.SITE_ID || process.env.NETLIFY_BLOBS_CONTEXT);
}

async function getLocalJson(file, fallback) {
  try {
    const raw = await fs.readFile(path.join(LOCAL_DIR, file), 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function setLocalJson(file, value) {
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_DIR, file), JSON.stringify(value, null, 2), 'utf8');
}

export async function getUsers() {
  if (isNetlifyEnv()) {
    const store = getStore({ name: 'frame-users', consistency: 'strong' });
    const data = await store.get('all-users', { type: 'json' });
    return Array.isArray(data) ? data : [];
  }
  return getLocalJson('users.json', []);
}

export async function saveUsers(users) {
  if (isNetlifyEnv()) {
    const store = getStore({ name: 'frame-users', consistency: 'strong' });
    await store.setJSON('all-users', users);
    return;
  }
  await setLocalJson('users.json', users);
}

export async function getUserItems(userId) {
  if (isNetlifyEnv()) {
    const store = getStore({ name: 'frame-libraries', consistency: 'strong' });
    const data = await store.get(`user-${userId}`, { type: 'json' });
    return Array.isArray(data) ? data : [];
  }
  return getLocalJson(`items-${userId}.json`, []);
}

export async function saveUserItems(userId, items) {
  if (isNetlifyEnv()) {
    const store = getStore({ name: 'frame-libraries', consistency: 'strong' });
    await store.setJSON(`user-${userId}`, items);
    return;
  }
  await setLocalJson(`items-${userId}.json`, items);
}
