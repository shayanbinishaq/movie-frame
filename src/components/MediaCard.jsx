import React, { useState } from 'react';
import { Heart, Plus, Check, Edit2, Film, Tv, Sparkles, GripVertical } from 'lucide-react';
import { STATUS_META, hashStr, initials, percent, progressText } from '../utils/helpers';

export default function MediaCard({
  item,
  onOpen,
  onFav,
  onStepEp,
  onWatched,
  onEdit,
  draggable = false,
  isDragging = false,
  isDragOver = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onTouchStartCard,
}) {
  const [imgError, setImgError] = useState(false);
  const pr = percent(item);
  const prog = progressText(item);
  const hue = 250 + (hashStr(item.name) % 100);

  const TypeIcon = item.type === 'Movie' ? Film : item.type === 'TV Show' ? Tv : Sparkles;

  return (
    <article
      className={`card ${draggable ? 'is-draggable' : ''} ${isDragging ? 'dragging' : ''} ${isDragOver ? 'drag-over' : ''}`}
      data-card-id={item.id}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onTouchStart={onTouchStartCard}
    >
      <div className="poster">
        <div className="poster-fb" style={{ '--h': hue }}>
          <span>{initials(item.name)}</span>
        </div>
        {item.poster && !imgError && (
          <img
            className="poster-img"
            src={item.poster}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setImgError(true)}
          />
        )}
        <button className="poster-hit" type="button" onClick={() => onOpen(item)} aria-label={`Open ${item.name}`} />
        <span className="chip chip-type">
          <TypeIcon size={12} />
          {item.type === 'TV Show' ? 'TV' : item.type}
        </span>

        {draggable && (
          <span className="drag-handle" title="Drag to reorder" aria-hidden="true">
            <GripVertical size={14} />
          </span>
        )}

        <button
          className={`fav ${item.favorite ? 'on' : ''}`}
          type="button"
          onClick={() => onFav(item)}
          title={item.favorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Heart size={15} fill={item.favorite ? 'currentColor' : 'none'} />
        </button>

        {pr > 0 && (
          <div className={`p-bar ${pr === 100 ? 'done' : ''}`}>
            <i style={{ width: `${pr}%` }} />
          </div>
        )}

        <div className="p-actions">
          {item.type === 'Movie' ? (
            item.status !== 'Completed' && (
              <button className="qa" type="button" onClick={() => onWatched(item)}>
                <Check size={14} /> Watched
              </button>
            )
          ) : (
            item.status !== 'Completed' && (
              <button className="qa" type="button" onClick={() => onStepEp(item, 1)}>
                <Plus size={14} /> 1 episode
              </button>
            )
          )}
          <button className="qa sq" type="button" onClick={() => onEdit(item)} title="Edit">
            <Edit2 size={14} />
          </button>
        </div>
      </div>

      <div className="card-body">
        <button className="card-title" type="button" onClick={() => onOpen(item)}>
          {item.name}
        </button>
        <div className="card-row">
          <span className={`st ${STATUS_META[item.status]?.cls}`}>
            <span className="dot" />
            {item.status}
          </span>
          {item.rating > 0 ? (
            <span className="rt">★ {Number.isInteger(item.rating) ? item.rating : item.rating.toFixed(1)}</span>
          ) : (
            <span className="rt none">Unrated</span>
          )}
        </div>
        {prog && <div className="card-prog">{prog}</div>}
      </div>
    </article>
  );
}