import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, AlertTriangle, CalendarDays } from 'lucide-react';
import Poster from './Poster';
import { ageOf } from '../data/taxonomy';
import { getAllProgress } from '../utils/progressStore';
import useProgressVersion from '../hooks/useProgressVersion';
import { progressKey } from '../services/catalogService';
import { episodeCode, formatDuration } from '../utils/format';
import { watchPath } from '../utils/paths';

// Season picker + episode cards (thumbnail, number, title, duration, description, progress).
export default function EpisodeList({ item, maxAge, initialSeason = null }) {
  const seasons = item.seasons ?? [];
  const latest = seasons.at(-1)?.number;
  const [seasonNo, setSeasonNo] = useState(seasons.some((s) => s.number === initialSeason) ? initialSeason : latest);
  const season = seasons.find((s) => s.number === seasonNo);
  useProgressVersion();
  const progress = getAllProgress();
  if (!season) return null;
  const todayEp = [...season.episodes].reverse().find((e) => e.isNew);
  const airDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6" aria-label="Episodes">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-white">Episodes</h2>
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Seasons">
          {seasons.map((s) => (
            <button
              key={s.number}
              type="button"
              role="tab"
              aria-selected={s.number === seasonNo}
              onClick={() => setSeasonNo(s.number)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${s.number === seasonNo ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}
            >
              Season {s.number}{s.title ? `: ${s.title}` : ''}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-400">
        <span className="font-semibold text-white">
          Season {season.number}{season.title ? ` (${season.title})` : ''} - {item.daily && season.number === latest ? 'New Episode Every Day' : 'Complete'}
        </span>
        {' '}· {season.episodes.length} episode{season.episodes.length === 1 ? '' : 's'}{season.year ? ` · ${season.year}` : ''}
      </p>

      {todayEp && ageOf(todayEp.age ?? item.age) <= maxAge && (
        <Link
          to={watchPath(item.id, season.number, todayEp.number)}
          className="group mt-5 flex items-center gap-4 rounded-xl border border-red-500/40 bg-gradient-to-r from-red-600/20 to-brand-500/10 p-3 transition hover:border-red-400"
        >
          <div className="relative w-40 shrink-0 overflow-hidden rounded-md sm:w-56">
            <Poster item={item} />
            <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-bold text-white">EP {todayEp.number}</span>
            <span className="absolute inset-0 flex items-center justify-center bg-black/20"><Play size={26} fill="currentColor" className="text-white" /></span>
          </div>
          <div className="min-w-0">
            <span className="inline-block rounded bg-red-600 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-white">Today - New Episode</span>
            <p className="mt-2 font-display text-lg font-bold text-white">Episode {todayEp.number} - Today's New Episode</p>
            <p className="text-sm text-slate-300">{todayEp.title} · {formatDuration(todayEp.duration)} · {airDate(todayEp.airDate)}</p>
          </div>
        </Link>
      )}

      <ol className="mt-5 space-y-3">
        {season.episodes.map((ep) => {
          const rating = ep.age ?? item.age;
          const locked = ageOf(rating) > maxAge;
          const p = progress[progressKey(item.id, season.number, ep.number)];
          const pct = p?.duration ? Math.min(100, Math.round((p.time / p.duration) * 100)) : 0;
          const thumb = { ...item, title: `${episodeCode(season.number, ep.number)}`, palette: item.palette };

          const body = (
            <>
              <div className="relative w-36 shrink-0 overflow-hidden rounded-md sm:w-48">
                <Poster item={thumb} />
                {item.image && <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-bold text-white">EP {ep.number}</span>}
                {ep.isNew && <span className="absolute bottom-1.5 left-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">New</span>}
                {!locked && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition group-hover:opacity-100">
                    <Play size={22} fill="currentColor" className="text-white" />
                  </span>
                )}
                {pct > 0 && <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20"><div className="h-full bg-brand-500" style={{ width: `${pct}%` }} /></div>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <p className="font-semibold text-white">{ep.number}. {ep.title}</p>
                  <span className="text-xs text-slate-500">{formatDuration(ep.duration)} · {rating}</span>
                  {ep.airDate && <span className="inline-flex items-center gap-1 text-xs text-slate-500"><CalendarDays size={12} /> {airDate(ep.airDate)}</span>}
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-slate-400">{ep.description}</p>
                {ep.advisory && (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-amber-300"><AlertTriangle size={12} /> Contains outdated stereotypes</p>
                )}
                {locked && <p className="mt-1 text-xs text-red-300">Not available for this profile (parental control)</p>}
              </div>
            </>
          );

          return (
            <li key={ep.number}>
              {locked ? (
                <div className="flex gap-4 rounded-lg p-2 opacity-50">{body}</div>
              ) : (
                <Link to={watchPath(item.id, season.number, ep.number)} className="group flex gap-4 rounded-lg p-2 transition hover:bg-white/5">
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
