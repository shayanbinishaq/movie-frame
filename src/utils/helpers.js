export const TYPES = ['Anime', 'TV Show', 'Movie'];
export const STATUSES = ['Watching', 'Completed', 'Plan to Watch', 'On Hold', 'Dropped'];

export const STATUS_META = {
  'Watching': { slug: 'watching', cls: 's-watching', blurb: 'Everything you are in the middle of.' },
  'Completed': { slug: 'completed', cls: 's-completed', blurb: 'Finished, rated and filed away.' },
  'Plan to Watch': { slug: 'plan-to-watch', cls: 's-plan', blurb: 'Your queue. Can’t decide? Let FRAME pick.' },
  'On Hold': { slug: 'on-hold', cls: 's-hold', blurb: 'Paused for now, not forgotten.' },
  'Dropped': { slug: 'dropped', cls: 's-dropped', blurb: 'Not for you. That’s allowed.' },
};

export const uid = () => 'frame-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const todayISO = () => new Date().toISOString().split('T')[0];

export const hashStr = (s) => {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
};

export const initials = (n = '') => {
  const w = String(n || '').replace(/[^\p{L}\p{N}\s]/gu, '').trim().split(/\s+/).filter(Boolean);
  return ((w[0] || '?')[0] + (w.length > 1 ? w[1][0] : '')).toUpperCase();
};

export const percent = (p) => {
  if (p.status === 'Completed') return 100;
  if (p.type !== 'Movie' && p.totalEpisodes > 0) {
    return Math.min(100, Math.max(0, Math.round((p.episode / p.totalEpisodes) * 100)));
  }
  return 0;
};

export const progressText = (p) => {
  if (p.type === 'Movie') return p.status === 'Completed' ? 'Watched' : '';
  const parts = [];
  if (p.season) parts.push('S' + p.season);
  const e = p.status === 'Completed' && p.totalEpisodes ? p.totalEpisodes : p.episode;
  if (p.totalEpisodes) parts.push(`Ep ${e}/${p.totalEpisodes}`);
  else if (e) parts.push('Ep ' + e);
  return parts.join(' · ');
};
