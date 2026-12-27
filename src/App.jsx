import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Home, LayoutGrid, Heart, Database, Plus, Search, Shuffle,
  Play, Check, Bookmark, Pause, XCircle, Download, Upload, X, LogOut, RefreshCw, Image
} from 'lucide-react';
import { STATUSES, TYPES, todayISO } from './utils/helpers';
import MediaCard from './components/MediaCard';
import EntryModal, { fetchMetadata } from './components/EntryModal';
import AuthScreen from './components/AuthScreen';

const STATUS_ICONS = {
  'Watching': Play,
  'Completed': Check,
  'Plan to Watch': Bookmark,
  'On Hold': Pause,
  'Dropped': XCircle,
};

const TOKEN_KEY = 'frame_auth_token';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState('home');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [sortBy, setSortBy] = useState('custom');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [fixingPosters, setFixingPosters] = useState(false);
  const [fixProgress, setFixProgress] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [savingRecovery, setSavingRecovery] = useState(false);

  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const draggedIdRef = useRef(null);
  const touchTimerRef = useRef(null);
  const touchDraggingIdRef = useRef(null);
  const touchOverIdRef = useRef(null);

  const notify = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  const apiFetch = async (url, options = {}) => {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
    if (res.status === 401) {
      handleLogout();
      throw new Error('Session expired');
    }
    return res;
  };

  const handleAuthSuccess = (newToken, newUser) => {
    localStorage.setItem(TOKEN_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const handleLogout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken('');
    setUser(null);
    setItems([]);
  };

  const loadAccountAndItems = async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const meRes = await apiFetch('/api/auth/me');
      const meData = await meRes.json();
      setUser(meData.user);

      const itemsRes = await apiFetch('/api/items');
      const itemsData = await itemsRes.json();
      if (Array.isArray(itemsData)) setItems(itemsData);
    } catch {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccountAndItems();
  }, [token]);

  useEffect(() => {
    const onFocus = () => {
      if (token) {
        apiFetch('/api/items')
          .then(r => r.json())
          .then(data => { if (Array.isArray(data)) setItems(data); })
          .catch(() => {});
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [token]);

  useEffect(() => {
    const onKey = (e) => {
      if (!user) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === '/') {
        e.preventDefault();
        document.getElementById('global-search')?.focus();
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setEditingItem(null);
        setModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user]);

  const handleSave = async (payload, isEdit) => {
    const url = isEdit ? `/api/items/${payload.id}` : '/api/items';
    const method = isEdit ? 'PUT' : 'POST';
    await apiFetch(url, { method, body: JSON.stringify(payload) });
    setModalOpen(false);
    setEditingItem(null);
    await loadAccountAndItems();
    notify(isEdit ? `Saved “${payload.name}”` : `Added “${payload.name}”`);
  };

  const handleDelete = async (id) => {
    await apiFetch(`/api/items/${id}`, { method: 'DELETE' });
    setModalOpen(false);
    setEditingItem(null);
    setItems(prev => prev.filter(i => i.id !== id));
    notify('Title deleted');
  };

  const handleToggleFav = async (item) => {
    const updated = { ...item, favorite: !item.favorite };
    setItems(prev => prev.map(i => (i.id === item.id ? updated : i)));
    await apiFetch(`/api/items/${item.id}`, { method: 'PUT', body: JSON.stringify(updated) });
    notify(updated.favorite ? 'Added to favorites' : 'Removed from favorites');
  };

  const handleStepEp = async (item, delta) => {
    const nextEp = Math.max(0, item.episode + delta);
    const finished = item.totalEpisodes > 0 && nextEp >= item.totalEpisodes;
    const updated = {
      ...item,
      episode: finished ? item.totalEpisodes : nextEp,
      status: finished ? 'Completed' : 'Watching',
      completed: finished ? (item.completed || todayISO()) : item.completed,
    };
    setItems(prev => prev.map(i => (i.id === item.id ? updated : i)));
    await apiFetch(`/api/items/${item.id}`, { method: 'PUT', body: JSON.stringify(updated) });
    if (finished) notify(`Finished “${item.name}”!`);
  };

  const handleWatched = async (item) => {
    const updated = { ...item, status: 'Completed', completed: todayISO() };
    setItems(prev => prev.map(i => (i.id === item.id ? updated : i)));
    await apiFetch(`/api/items/${item.id}`, { method: 'PUT', body: JSON.stringify(updated) });
    notify(`Marked “${item.name}” as watched`);
  };

  const handleSaveRecoveryCode = async (e) => {
    e.preventDefault();
    if (recoveryInput.trim().length < 4) {
      return notify('Recovery code must be at least 4 characters');
    }
    setSavingRecovery(true);
    try {
      const res = await apiFetch('/api/auth/set-recovery-code', {
        method: 'POST',
        body: JSON.stringify({ recoveryCode: recoveryInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Could not update recovery code');
      } else {
        setRecoveryInput('');
        notify('Recovery code saved');
      }
    } catch {
      notify('Could not update recovery code');
    } finally {
      setSavingRecovery(false);
    }
  };

  const commitReorder = async (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;

    const fromIdx = items.findIndex(x => x.id === sourceId);
    const toIdx = items.findIndex(x => x.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const copy = [...items];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    const nextItems = copy.map((it, idx) => ({ ...it, order: idx }));

    setItems(nextItems);
    if (sortBy !== 'custom') setSortBy('custom');

    try {
      const res = await apiFetch('/api/items/reorder', {
        method: 'PUT',
        body: JSON.stringify({ orderedIds: nextItems.map(x => x.id) }),
      });
      const saved = await res.json();
      if (Array.isArray(saved)) setItems(saved);
    } catch {
      notify('Could not save order');
    }
  };

  const handleTouchStartCard = (id) => {
    clearTimeout(touchTimerRef.current);
    touchTimerRef.current = setTimeout(() => {
      touchDraggingIdRef.current = id;
      touchOverIdRef.current = id;
      setDraggedId(id);
      setDragOverId(id);
      if (navigator.vibrate) navigator.vibrate(25);
    }, 260);
  };

  useEffect(() => {
    const onTouchMove = (e) => {
      if (!touchDraggingIdRef.current) {
        clearTimeout(touchTimerRef.current);
        return;
      }
      e.preventDefault();
      const touch = e.touches[0];
      const el = document.elementFromPoint(touch.clientX, touch.clientY)?.closest('[data-card-id]');
      const overId = el?.getAttribute('data-card-id');
      if (overId && overId !== touchOverIdRef.current) {
        touchOverIdRef.current = overId;
        setDragOverId(overId);
      }
    };

    const onTouchEnd = () => {
      clearTimeout(touchTimerRef.current);
      const src = touchDraggingIdRef.current;
      const dst = touchOverIdRef.current;
      touchDraggingIdRef.current = null;
      touchOverIdRef.current = null;
      setDraggedId(null);
      setDragOverId(null);
      if (src && dst && src !== dst) {
        commitReorder(src, dst);
      }
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
    return () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [items, sortBy]);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `frame-${user?.username || 'library'}-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : parsed.items || [];
    const res = await apiFetch('/api/items/import', {
      method: 'POST',
      body: JSON.stringify({ items: list, mode: 'merge' }),
    });
    const updatedList = await res.json();
    setItems(updatedList);
    notify(`Imported ${list.length} titles to your account`);
  };

  const handleBulkFixPosters = async (onlyMissing = false) => {
    if (fixingPosters || !items.length) return;
    setFixingPosters(true);
    const targets = onlyMissing ? items.filter(i => !i.poster) : items;
    const updates = {};

    for (let i = 0; i < targets.length; i++) {
      const item = targets[i];
      setFixProgress(`Checking ${i + 1} / ${targets.length}: ${item.name}`);
      try {
        const results = await fetchMetadata(item.name, item.type);
        if (results && results[0]?.poster) {
          updates[item.id] = results[0].poster;
        }
      } catch {
      }
      await new Promise((r) => setTimeout(r, 380));
    }

    const count = Object.keys(updates).length;
    if (count > 0) {
      try {
        const res = await apiFetch('/api/items/bulk-posters', {
          method: 'PUT',
          body: JSON.stringify({ updates }),
        });
        const saved = await res.json();
        if (Array.isArray(saved)) setItems(saved);
        notify(`Updated posters for ${count} titles`);
      } catch {
        notify('Failed to save updated posters');
      }
    } else {
      notify('No new posters found');
    }

    setFixingPosters(false);
    setFixProgress('');
  };

  const pickRandom = () => {
    const pool = items.filter(i => i.status === 'Plan to Watch');
    if (!pool.length) return notify('Your Plan to Watch queue is empty');
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setEditingItem(pick);
    setModalOpen(true);
  };

  const filteredItems = useMemo(() => {
    const list = items.filter(p => {
      if (route === 'favorites' && !p.favorite) return false;
      if (STATUSES.includes(route) && p.status !== route) return false;
      if (typeFilter !== 'All' && p.type !== typeFilter) return false;
      if (query.trim()) {
        const hay = `${p.name} ${p.notes} ${(p.genres || []).join(' ')} ${p.year}`.toLowerCase();
        if (!hay.includes(query.toLowerCase())) return false;
      }
      return true;
    });

    if (sortBy === 'custom') return list;
    return [...list].sort((a, b) => {
      if (sortBy === 'az') return a.name.localeCompare(b.name);
      if (sortBy === 'rating') return b.rating - a.rating;
      return b.created - a.created;
    });
  }, [items, route, typeFilter, query, sortBy]);

  const stats = useMemo(() => ({
    total: items.length,
    watching: items.filter(i => i.status === 'Watching').length,
    completed: items.filter(i => i.status === 'Completed').length,
    plan: items.filter(i => i.status === 'Plan to Watch').length,
    episodes: items.reduce((acc, i) => acc + (i.type !== 'Movie' ? i.episode : 0), 0),
  }), [items]);

  const canDrag = !query.trim() && sortBy === 'custom';

  if (!token) {
    return <AuthScreen onAuth={handleAuthSuccess} />;
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <a className="brand" href="#home" onClick={(e) => { e.preventDefault(); setRoute('home'); }}>
          <span className="brand-mark" />FRAME
        </a>

        <nav className="nav">
          <div className="nav-group">
            <button className={`nav-item ${route === 'home' ? 'active' : ''}`} onClick={() => setRoute('home')}>
              <Home size={18} /><span>Dashboard</span>
            </button>
          </div>

          <div className="nav-group">
            <p className="nav-label">Library</p>
            <button className={`nav-item ${route === 'all' ? 'active' : ''}`} onClick={() => setRoute('all')}>
              <LayoutGrid size={18} /><span>All titles</span><small>{items.length}</small>
            </button>
            {STATUSES.map(s => {
              const Icon = STATUS_ICONS[s];
              return (
                <button key={s} className={`nav-item ${route === s ? 'active' : ''}`} onClick={() => setRoute(s)}>
                  <Icon size={18} /><span>{s}</span><small>{items.filter(i => i.status === s).length}</small>
                </button>
              );
            })}
          </div>

          <div className="nav-group">
            <p className="nav-label">Collection</p>
            <button className={`nav-item ${route === 'favorites' ? 'active' : ''}`} onClick={() => setRoute('favorites')}>
              <Heart size={18} /><span>Favorites</span><small>{items.filter(i => i.favorite).length}</small>
            </button>
          </div>

          <div className="nav-group">
            <p className="nav-label">Manage</p>
            <button className={`nav-item ${route === 'data' ? 'active' : ''}`} onClick={() => setRoute('data')}>
              <Database size={18} /><span>Backup &amp; Sync</span>
            </button>
          </div>
        </nav>

        {user && (
          <div className="user-pill">
            <div style={{ minWidth: 0 }}>
              <strong>@{user.username}</strong>
              <span>Synced across devices</span>
            </div>
            <button type="button" className="icon-btn" onClick={handleLogout} title="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        )}

        <button className="btn primary block side-add" onClick={() => { setEditingItem(null); setModalOpen(true); }}>
          <Plus size={18} /><span>Add title</span><kbd>N</kbd>
        </button>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <label className="searchbox">
            <Search size={18} />
            <input
              id="global-search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (route === 'home' || route === 'data') setRoute('all');
              }}
              placeholder="Search titles, genres, notes…"
            />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')}>
                <X size={12} />
              </button>
            )}
            <kbd className="hide-m">/</kbd>
          </label>

          <div className="top-actions">
            <button type="button" className="icon-btn" onClick={() => { loadAccountAndItems(); notify('Library synced'); }} title="Sync now">
              <RefreshCw size={18} />
            </button>
            <button type="button" className="icon-btn" onClick={pickRandom} title="Surprise me">
              <Shuffle size={18} />
            </button>
            <button type="button" className="btn primary add-top" onClick={() => { setEditingItem(null); setModalOpen(true); }}>
              <Plus size={18} />Add
            </button>
          </div>
        </header>

        <main id="view">
          {loading ? (
            <p className="lead">Syncing your library…</p>
          ) : route === 'data' ? (
            <>
              <header className="page-head">
                <div>
                  <p className="eyebrow">Account &amp; Sync</p>
                  <h1>Signed in as @{user?.username}</h1>
                  <p className="lead">Log in with this username &amp; password on your phone or laptop to access your synced library.</p>
                </div>
                <div className="head-actions">
                  <button className="btn danger" onClick={handleLogout}><LogOut size={16} /> Sign out</button>
                </div>
              </header>
              <div className="cards-3">
                <div className="panel">
                  <div className="p-ico"><Download size={18} /></div>
                  <h3 className="big">Export JSON</h3>
                  <p className="d">Download all {items.length} titles from your account as a JSON backup.</p>
                  <button className="btn primary" onClick={handleExport}><Download size={16} /> Export JSON</button>
                </div>
                <div className="panel">
                  <div className="p-ico"><Upload size={18} /></div>
                  <h3 className="big">Import JSON</h3>
                  <p className="d">Upload your old <code>frame-library.json</code> file to merge it into your account.</p>
                  <label className="btn">
                    <Upload size={16} /> Choose JSON file
                    <input type="file" accept=".json,application/json" hidden onChange={handleImportFile} />
                  </label>
                </div>
                <div className="panel">
                  <div className="p-ico"><Image size={18} /></div>
                  <h3 className="big">Auto-Fix Posters</h3>
                  <p className="d">
                    {fixingPosters
                      ? fixProgress
                      : 'Refresh poster images across your library without changing order, ratings, or favorites.'}
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      className="btn primary"
                      disabled={fixingPosters}
                      onClick={() => handleBulkFixPosters(false)}
                    >
                      <Image size={16} /> {fixingPosters ? 'Updating…' : 'Refresh all posters'}
                    </button>
                    <button
                      className="btn"
                      disabled={fixingPosters}
                      onClick={() => handleBulkFixPosters(true)}
                    >
                      Only missing
                    </button>
                  </div>
                </div>
                <div className="panel">
                  <div className="p-ico"><RefreshCw size={18} /></div>
                  <h3 className="big">Recovery Code</h3>
                  <p className="d">Set or update a recovery code so you can reset your password anytime.</p>
                  <form onSubmit={handleSaveRecoveryCode} style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      value={recoveryInput}
                      onChange={(e) => setRecoveryInput(e.target.value)}
                      placeholder="New recovery code"
                      required
                    />
                    <button className="btn primary" type="submit" disabled={savingRecovery}>
                      {savingRecovery ? 'Saving…' : 'Save'}
                    </button>
                  </form>
                </div>
              </div>
            </>
          ) : route === 'home' ? (
            <>
              <section className="hero">
                <div>
                  <p className="eyebrow">Welcome, @{user?.username}</p>
                  <h1>Your frame</h1>
                  <p className="lead">{stats.watching} in progress · {stats.plan} in queue · {stats.completed} completed.</p>
                </div>
                <div className="hero-actions">
                  <button className="btn primary" onClick={() => { setEditingItem(null); setModalOpen(true); }}>
                    <Plus size={18} /> Add title
                  </button>
                  <button className="btn" onClick={pickRandom}><Shuffle size={18} /> Surprise me</button>
                </div>
              </section>

              <div className="stats" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
                <div className="stat"><strong>{stats.total}</strong><span className="l">Total titles</span></div>
                <div className="stat s-watching"><strong>{stats.watching}</strong><span className="l">Watching</span></div>
                <div className="stat s-completed"><strong>{stats.completed}</strong><span className="l">Completed</span></div>
                <div className="stat s-plan"><strong>{stats.plan}</strong><span className="l">Plan to Watch</span></div>
                <div className="stat"><strong>{stats.episodes}</strong><span className="l">Episodes watched</span></div>
              </div>

              <section className="section">
                <div className="section-head">
                  <h2>Library preview</h2>
                  <a href="#all" onClick={(e) => { e.preventDefault(); setRoute('all'); }}>See all</a>
                </div>
                <div className="grid">
                  {items.slice(0, 10).map(item => (
                    <MediaCard
                      key={item.id}
                      item={item}
                      draggable
                      isDragging={draggedId === item.id}
                      isDragOver={dragOverId === item.id && draggedId !== item.id}
                      onDragStart={(e) => {
                        draggedIdRef.current = item.id;
                        setDraggedId(item.id);
                        if (e.dataTransfer) {
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', item.id);
                        }
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverId !== item.id) setDragOverId(item.id);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const srcId = draggedIdRef.current || e.dataTransfer?.getData('text/plain');
                        commitReorder(srcId, item.id);
                        draggedIdRef.current = null;
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      onDragEnd={() => {
                        draggedIdRef.current = null;
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      onTouchStartCard={() => handleTouchStartCard(item.id)}
                      onOpen={(it) => { setEditingItem(it); setModalOpen(true); }}
                      onEdit={(it) => { setEditingItem(it); setModalOpen(true); }}
                      onFav={handleToggleFav}
                      onStepEp={handleStepEp}
                      onWatched={handleWatched}
                    />
                  ))}
                </div>
              </section>
            </>
          ) : (
            <>
              <header className="page-head">
                <div>
                  <p className="eyebrow">{route === 'favorites' ? 'Collection' : 'Library'}</p>
                  <h1>
                    {route === 'all' ? 'All titles' : route === 'favorites' ? 'Favorites' : route}
                    <span className="count">{filteredItems.length} titles</span>
                  </h1>
                </div>
              </header>

              <div className="chips">
                <button className={`chip-link ${route === 'all' ? 'active' : ''}`} onClick={() => setRoute('all')}>
                  All <small>{items.length}</small>
                </button>
                {STATUSES.map(s => (
                  <button key={s} className={`chip-link ${route === s ? 'active' : ''}`} onClick={() => setRoute(s)}>
                    {s} <small>{items.filter(i => i.status === s).length}</small>
                  </button>
                ))}
              </div>

              <div className="toolbar">
                <div className="seg">
                  {['All', ...TYPES].map(t => (
                    <button
                      key={t}
                      type="button"
                      className={typeFilter === t ? 'on' : ''}
                      onClick={() => setTypeFilter(t)}
                    >
                      {t === 'TV Show' ? 'TV' : t}
                    </button>
                  ))}
                </div>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                  <option value="custom">Custom order (Drag)</option>
                  <option value="added">Recently added</option>
                  <option value="az">Title A–Z</option>
                  <option value="rating">Highest rated</option>
                </select>
              </div>

              <div className="grid">
                {filteredItems.map(item => (
                  <MediaCard
                    key={item.id}
                    item={item}
                    draggable={canDrag}
                    isDragging={draggedId === item.id}
                    isDragOver={dragOverId === item.id && draggedId !== item.id}
                    onDragStart={(e) => {
                      draggedIdRef.current = item.id;
                      setDraggedId(item.id);
                      if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', item.id);
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverId !== item.id) setDragOverId(item.id);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const srcId = draggedIdRef.current || e.dataTransfer?.getData('text/plain');
                      commitReorder(srcId, item.id);
                      draggedIdRef.current = null;
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onDragEnd={() => {
                      draggedIdRef.current = null;
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onTouchStartCard={() => canDrag && handleTouchStartCard(item.id)}
                    onOpen={(it) => { setEditingItem(it); setModalOpen(true); }}
                    onEdit={(it) => { setEditingItem(it); setModalOpen(true); }}
                    onFav={handleToggleFav}
                    onStepEp={handleStepEp}
                    onWatched={handleWatched}
                  />
                ))}
              </div>
            </>
          )}
        </main>
      </div>

      <nav className="bottomnav" aria-label="Mobile navigation">
        <button className={`bn ${route === 'home' ? 'active' : ''}`} onClick={() => setRoute('home')}>
          <Home size={20} /><span>Home</span>
        </button>
        <button className={`bn ${route === 'all' ? 'active' : ''}`} onClick={() => setRoute('all')}>
          <LayoutGrid size={20} /><span>Library</span>
        </button>
        <button className="bn fab" onClick={() => { setEditingItem(null); setModalOpen(true); }}>
          <span className="f"><Plus size={22} /></span>
        </button>
        <button className={`bn ${route === 'favorites' ? 'active' : ''}`} onClick={() => setRoute('favorites')}>
          <Heart size={20} /><span>Favorites</span>
        </button>
        <button className={`bn ${route === 'data' ? 'active' : ''}`} onClick={() => setRoute('data')}>
          <Database size={20} /><span>Account</span>
        </button>
      </nav>

      <EntryModal
        open={modalOpen}
        item={editingItem}
        defaultStatus={STATUSES.includes(route) ? route : 'Watching'}
        onClose={() => { setModalOpen(false); setEditingItem(null); }}
        onSave={handleSave}
        onDelete={handleDelete}
      />

      {toastMsg && (
        <div id="toasts">
          <div className="toast">
            <span className="t-msg">{toastMsg}</span>
          </div>
        </div>
      )}
    </div>
  );
}