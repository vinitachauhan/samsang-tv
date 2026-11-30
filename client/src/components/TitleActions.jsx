import { Link } from 'react-router-dom';
import { Play, Plus, Check, Info } from 'lucide-react';
import { useWatchlist } from '../context/WatchlistContext';
import useMaturity from '../hooks/useMaturity';
import { episodeList } from '../services/catalogService';
import { watchPath } from '../utils/paths';

// Movies play directly; shows start at the first episode this profile may watch.
export function playPath(item, maxAge) {
  if (item.type === 'movie') return watchPath(item.id);
  // Detail payloads have seasons; list payloads carry the first allowed episode from the server
  const first = item.seasons ? episodeList(item, maxAge)[0] : item.firstEpisode;
  return first ? watchPath(item.id, first.season, first.number) : `/title/${item.id}`;
}

// Play / Watchlist / More Info buttons shared by the hero, quick-view modal and detail page.
export default function TitleActions({ item, onInfo }) {
  const { has, toggle } = useWatchlist();
  const { maxAge } = useMaturity();
  const saved = has(item.id);

  return (
    <div className="flex flex-wrap gap-3">
      <Link to={playPath(item, maxAge)} className="inline-flex items-center gap-2 rounded-md bg-brand-500 px-6 py-3 font-semibold text-white transition hover:bg-brand-600">
        <Play size={18} fill="currentColor" /> {item.type === 'movie' ? 'Watch Now' : 'Watch Episode 1'}
      </Link>
      <button
        type="button"
        onClick={() => toggle(item)}
        className="inline-flex items-center gap-2 rounded-md bg-white/10 px-5 py-3 font-semibold text-white transition hover:bg-white/20"
      >
        {saved ? <Check size={18} /> : <Plus size={18} />} {saved ? 'In Watchlist' : 'Watchlist'}
      </button>
      {onInfo && (
        <button type="button" onClick={onInfo} className="inline-flex items-center gap-2 rounded-md bg-white/10 px-5 py-3 font-semibold text-white transition hover:bg-white/20">
          <Info size={18} /> More Info
        </button>
      )}
    </div>
  );
}
