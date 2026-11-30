import { memo } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Check, Play, X } from 'lucide-react';
import Poster from './Poster';
import { useWatchlist } from '../context/WatchlistContext';
import { metaLine } from '../utils/format';
import { watchPath } from '../utils/paths';

function ContentCard({ item, className = 'w-56 sm:w-64', onRemove }) {
  const { has, toggle } = useWatchlist();
  const saved = has(item.id);

  return (
    <div className={`group relative shrink-0 snap-start ${className}`}>
      <Link
        to={item.resumePath ?? (item.type === 'movie' ? watchPath(item.id) : `/title/${item.id}`)}
        className="block overflow-hidden rounded-lg bg-ink-800 ring-1 ring-white/5 transition duration-300 group-hover:-translate-y-1 group-hover:ring-brand-500/60 group-hover:shadow-[0_12px_30px_-10px_rgba(29,111,242,0.5)]"
      >
        <div className="relative">
          <Poster item={item} />
          <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">{item.age}</span>
          <span className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition group-hover:opacity-100">
            <span className="rounded-full bg-white/90 p-3 text-ink-950"><Play size={18} fill="currentColor" /></span>
          </span>
          {item.badge && (
            <span className="absolute bottom-2 left-2 rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow">{item.badge}</span>
          )}
          {item.progress != null && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
              <div className="h-full bg-brand-500" style={{ width: `${Math.round(item.progress * 100)}%` }} />
            </div>
          )}
        </div>
        <div className="px-3 py-2">
          <p className="truncate text-sm font-semibold text-white">{item.title}</p>
          <p className="truncate text-xs text-slate-400">{item.subtitle ?? `${metaLine(item)} · ${item.genres.slice(0, 2).join(', ')}`}</p>
        </div>
      </Link>
      {onRemove ? (
        <button
          type="button"
          onClick={() => onRemove(item)}
          aria-label={`Remove ${item.title} from Continue Watching`}
          title="Remove from Continue Watching"
          className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white transition hover:bg-red-600 focus-visible:bg-red-600"
        >
          <X size={16} />
        </button>
      ) : (
      <button
        type="button"
        onClick={() => toggle(item)}
        aria-label={saved ? `Remove ${item.title} from watchlist` : `Add ${item.title} to watchlist`}
        title={saved ? 'Remove from watchlist' : 'Add to watchlist'}
        className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white opacity-100 transition hover:bg-brand-500 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
      >
        {saved ? <Check size={16} /> : <Plus size={16} />}
      </button>
      )}
    </div>
  );
}

export default memo(ContentCard);
