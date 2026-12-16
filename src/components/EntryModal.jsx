import React, { useState, useEffect, useRef } from 'react';
import { X, Trash2, Sparkles, Loader2 } from 'lucide-react';
import { TYPES, STATUSES, uid, todayISO } from '../utils/helpers';

export async function fetchMetadata(title, type) {
  const q = title.trim();
  if (!q) return null;

  if (type === 'Anime') {
    const query = `
      query ($search: String) {
        Page(page: 1, perPage: 5) {
          media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
            coverImage { extraLarge large }
            seasonYear
            startDate { year }
            episodes
            genres
          }
        }
      }
    `;
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { search: q } }),
    });
    const data = await res.json();
    const media = data?.data?.Page?.media || [];
    const list = media.map((item) => ({
      poster: item.coverImage?.extraLarge || item.coverImage?.large || '',
      year: item.seasonYear || item.startDate?.year || 0,
      totalEpisodes: item.episodes || 0,
      genres: (item.genres || []).join(', '),
    }));
    return list.filter((x) => x.poster);
  }

  if (type === 'TV Show') {
    const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    const list = (data || []).map(({ show }) => ({
      poster: show.image?.original || show.image?.medium || '',
      year: show.premiered ? Number(show.premiered.slice(0, 4)) : 0,
      totalEpisodes: 0,
      genres: (show.genres || []).join(', '),
    }));
    return list.filter((x) => x.poster);
  }

  // Movie (iTunes Search API - free, no key required)
  const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=movie&limit=5`);
  const data = await res.json();
  const list = (data.results || []).map((m) => ({
    poster: m.artworkUrl100 ? m.artworkUrl100.replace('100x100bb', '600x900bb') : '',
    year: m.releaseDate ? Number(m.releaseDate.slice(0, 4)) : 0,
    totalEpisodes: 0,
    genres: m.primaryGenreName || '',
  }));
  return list.filter((x) => x.poster);
}

export default function EntryModal({ open, item, defaultStatus, onClose, onSave, onDelete }) {
  const [form, setForm] = useState({
    name: '', type: 'Anime', status: 'Watching', poster: '', year: '',
    season: '', episode: '', totalEpisodes: '', rating: '', completed: '',
    genres: '', notes: '', favorite: false
  });
  const [error, setError] = useState('');
  const [fetchingPoster, setFetchingPoster] = useState(false);
  const [matches, setMatches] = useState([]);
  const [matchIdx, setMatchIdx] = useState(0);
  const userEditedPosterRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setMatches([]);
    setMatchIdx(0);
    if (item) {
      userEditedPosterRef.current = Boolean(item.poster);
      setForm({
        ...item,
        year: item.year || '',
        season: item.season || '',
        episode: item.episode || '',
        totalEpisodes: item.totalEpisodes || '',
        rating: item.rating || '',
        genres: (item.genres || []).join(', '),
      });
    } else {
      userEditedPosterRef.current = false;
      setForm({
        name: '', type: 'Anime', status: defaultStatus || 'Watching', poster: '',
        year: '', season: '', episode: '', totalEpisodes: '', rating: '',
        completed: defaultStatus === 'Completed' ? todayISO() : '',
        genres: '', notes: '', favorite: false
      });
    }
  }, [open, item, defaultStatus]);

  const applyMatch = (match) => {
    if (!match) return;
    setForm((prev) => ({
      ...prev,
      poster: match.poster || prev.poster,
      year: prev.year || match.year || '',
      totalEpisodes: prev.totalEpisodes || match.totalEpisodes || '',
      genres: prev.genres || match.genres || '',
    }));
  };

  const lookupPoster = async (titleVal, typeVal, force = false) => {
    if (titleVal.trim().length < 2) return;
    if (!force && userEditedPosterRef.current) return;

    setFetchingPoster(true);
    try {
      const results = await fetchMetadata(titleVal, typeVal);
      if (results && results.length > 0) {
        setMatches(results);
        setMatchIdx(0);
        applyMatch(results[0]);
      }
    } catch {
      // Ignore network failures silently; user can still paste URL manually
    } finally {
      setFetchingPoster(false);
    }
  };

  useEffect(() => {
    if (!open || item) return;
    if (form.name.trim().length < 2) return;

    const timer = setTimeout(() => {
      lookupPoster(form.name, form.type, false);
    }, 500);

    return () => clearTimeout(timer);
  }, [form.name, form.type, open, item]);

  if (!open) return null;

  const handleCycleOrFetch = () => {
    if (matches.length > 1) {
      const next = (matchIdx + 1) % matches.length;
      setMatchIdx(next);
      userEditedPosterRef.current = false;
      applyMatch(matches[next]);
    } else {
      userEditedPosterRef.current = false;
      lookupPoster(form.name, form.type, true);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Give it a title.');
      return;
    }
    const payload = {
      id: item?.id || uid(),
      name: form.name.trim(),
      type: form.type,
      status: form.status,
      poster: form.poster.trim(),
      year: Number(form.year) || 0,
      season: Number(form.season) || 0,
      episode: Number(form.episode) || 0,
      totalEpisodes: Number(form.totalEpisodes) || 0,
      rating: Math.min(10, Math.max(0, Number(form.rating) || 0)),
      completed: form.status === 'Completed' ? (form.completed || todayISO()) : '',
      genres: form.genres.split(',').map(g => g.trim()).filter(Boolean),
      notes: form.notes.trim(),
      favorite: Boolean(form.favorite),
      created: item?.created || Date.now(),
      updated: item ? Date.now() : 0,
    };
    onSave(payload, Boolean(item));
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(4,4,8,.7)', backdropFilter: 'blur(6px)', zIndex: 50, display: 'grid', placeItems: 'center', padding: 16 }}>
      <div style={{ background: '#12121b', border: '1px solid var(--line2)', borderRadius: 20, width: 'min(680px, 100%)', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div className="dlg-head">
          <h2>{item ? 'Edit title' : 'Add title'}</h2>
          <button type="button" className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div className="dlg-body">
            <div className="fields">
              <div className="field">
                <label>Title <b className="req">*</b></label>
                <input
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Frieren: Beyond Journey's End"
                  autoFocus
                />
                {error && <em className="ferr">{error}</em>}
              </div>

              <div className="row2">
                <div className="field">
                  <label>Category</label>
                  <select
                    value={form.type}
                    onChange={e => {
                      userEditedPosterRef.current = false;
                      setMatches([]);
                      setForm({ ...form, type: e.target.value, poster: '' });
                    }}
                  >
                    {TYPES.map(t => <option key={t}>{t}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Status</label>
                  <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                    {STATUSES.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              <div className="field">
                <label>
                  Poster URL {fetchingPoster && <span style={{ color: 'var(--accent2)', marginLeft: 6 }}>Finding poster…</span>}
                </label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {form.poster && (
                    <img
                      src={form.poster}
                      alt="Poster preview"
                      style={{ width: 36, height: 52, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--line2)', flexShrink: 0 }}
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  )}
                  <input
                    value={form.poster}
                    onChange={e => {
                      userEditedPosterRef.current = true;
                      setForm({ ...form, poster: e.target.value });
                    }}
                    placeholder="Auto-fills when you type a title (or paste URL)"
                  />
                  <button
                    type="button"
                    className="btn sm"
                    onClick={handleCycleOrFetch}
                    disabled={fetchingPoster || form.name.trim().length < 2}
                    title={matches.length > 1 ? `Try next poster (${matchIdx + 1}/${matches.length})` : 'Auto-find poster'}
                  >
                    {fetchingPoster ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
                    {matches.length > 1 ? `Next (${matchIdx + 1}/${matches.length})` : 'Find'}
                  </button>
                </div>
              </div>

              <div className="row2">
                <div className="field">
                  <label>Release year</label>
                  <input type="number" value={form.year} onChange={e => setForm({ ...form, year: e.target.value })} placeholder="2024" />
                </div>
                <div className="field">
                  <label>Rating (0–10)</label>
                  <input type="number" step="0.1" min="0" max="10" value={form.rating} onChange={e => setForm({ ...form, rating: e.target.value })} placeholder="9.0" />
                </div>
              </div>

              {form.type !== 'Movie' && (
                <div className="row3">
                  <div className="field">
                    <label>Season</label>
                    <input type="number" min="0" value={form.season} onChange={e => setForm({ ...form, season: e.target.value })} placeholder="1" />
                  </div>
                  <div className="field">
                    <label>Episode</label>
                    <input type="number" min="0" value={form.episode} onChange={e => setForm({ ...form, episode: e.target.value })} placeholder="0" />
                  </div>
                  <div className="field">
                    <label>Total eps</label>
                    <input type="number" min="0" value={form.totalEpisodes} onChange={e => setForm({ ...form, totalEpisodes: e.target.value })} placeholder="24" />
                  </div>
                </div>
              )}

              {form.status === 'Completed' && (
                <div className="field">
                  <label>Date completed</label>
                  <input type="date" value={form.completed} onChange={e => setForm({ ...form, completed: e.target.value })} />
                </div>
              )}

              <div className="field">
                <label>Genres</label>
                <input value={form.genres} onChange={e => setForm({ ...form, genres: e.target.value })} placeholder="Action, Fantasy, Drama" />
              </div>

              <div className="field">
                <label>Notes</label>
                <textarea rows="3" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Thoughts, favorite arcs..." />
              </div>

              <label className="check">
                <input type="checkbox" checked={form.favorite} onChange={e => setForm({ ...form, favorite: e.target.checked })} />
                Add to favorites
              </label>
            </div>
          </div>

          <div className="dlg-foot">
            {item && (
              <button type="button" className="btn danger ghost" onClick={() => onDelete(item.id)}>
                <Trash2 size={16} /> Delete
              </button>
            )}
            <span className="grow" />
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn primary">{item ? 'Save changes' : 'Add title'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}