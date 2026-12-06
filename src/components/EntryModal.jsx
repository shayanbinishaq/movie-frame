import React, { useState, useEffect } from 'react';
import { X, Trash2 } from 'lucide-react';
import { TYPES, STATUSES, uid, todayISO } from '../utils/helpers';

export default function EntryModal({ open, item, defaultStatus, onClose, onSave, onDelete }) {
  const [form, setForm] = useState({
    name: '', type: 'Anime', status: 'Watching', poster: '', year: '',
    season: '', episode: '', totalEpisodes: '', rating: '', completed: '',
    genres: '', notes: '', favorite: false
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (item) {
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
      setForm({
        name: '', type: 'Anime', status: defaultStatus || 'Watching', poster: '',
        year: '', season: '', episode: '', totalEpisodes: '', rating: '',
        completed: defaultStatus === 'Completed' ? todayISO() : '',
        genres: '', notes: '', favorite: false
      });
    }
  }, [open, item, defaultStatus]);

  if (!open) return null;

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
                <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Frieren: Beyond Journey's End" autoFocus />
                {error && <em className="ferr">{error}</em>}
              </div>

              <div className="row2">
                <div className="field">
                  <label>Category</label>
                  <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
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

              <div className="row2">
                <div className="field">
                  <label>Poster URL</label>
                  <input value={form.poster} onChange={e => setForm({ ...form, poster: e.target.value })} placeholder="https://..." />
                </div>
                <div className="field">
                  <label>Release year</label>
                  <input type="number" value={form.year} onChange={e => setForm({ ...form, year: e.target.value })} placeholder="2024" />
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

              <div className="row2">
                <div className="field">
                  <label>Rating (0–10)</label>
                  <input type="number" step="0.1" min="0" max="10" value={form.rating} onChange={e => setForm({ ...form, rating: e.target.value })} placeholder="9.0" />
                </div>
                {form.status === 'Completed' && (
                  <div className="field">
                    <label>Date completed</label>
                    <input type="date" value={form.completed} onChange={e => setForm({ ...form, completed: e.target.value })} />
                  </div>
                )}
              </div>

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
