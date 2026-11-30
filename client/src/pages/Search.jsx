import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Clock, Film, Loader2, Search as SearchIcon, SlidersHorizontal, TrendingUp, User, X, ListVideo, Tag } from 'lucide-react';
import ContentCard from '../components/ContentCard';
import Poster from '../components/Poster';
import { GridSkeleton } from '../components/browse/ContentGrid';
import { clearSearchHistory, getFilters, popularSearches, searchCatalog, searchHistory, searchSuggest } from '../services/catalogService';
import { useAuth } from '../context/AuthContext';
import useMaturity from '../hooks/useMaturity';
import { readJSON, writeJSON } from '../utils/storage';
import { episodeCode, formatDuration } from '../utils/format';
import { watchPath } from '../utils/paths';

const GUEST_HISTORY = 'stv:searches';
const TYPES = [['', 'All'], ['movie', 'Movies'], ['tv', 'TV Serials'], ['web-series', 'Web Series']];
const selectClass = 'rounded-md border border-white/10 bg-ink-800 px-3 py-2 text-sm text-slate-200 focus:border-brand-500 focus:outline-none';

function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function Search() {
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { maxAge } = useMaturity();
  const listId = useId();
  const inputRef = useRef(null);

  const params = useMemo(() => ({ q: sp.get('q') ?? '', type: sp.get('type') ?? '', genre: sp.get('genre') ?? '', language: sp.get('language') ?? '', year: sp.get('year') ?? '' }), [sp]);
  const [text, setText] = useState(params.q);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [suggestions, setSuggestions] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState({ genres: [], languages: [], decades: [] });
  const [history, setHistory] = useState([]);
  const [popular, setPopular] = useState([]);
  const [showFilters, setShowFilters] = useState(!!(params.genre || params.language || params.year));
  const debouncedText = useDebounced(text, 200);

  // Keep the box in sync when the URL changes from outside (back button, popular / recent click)
  useEffect(() => setText(params.q), [params.q]);

  // Filter options (union of all sections)
  useEffect(() => {
    Promise.all(['movie', 'tv', 'web-series'].map(getFilters)).then((all) => {
      const uniq = (arr, key) => [...new Map(arr.map((x) => [x[key], x])).values()].sort((a, b) => a.name.localeCompare(b.name));
      setOptions({
        genres: uniq(all.flatMap((o) => o.genres), 'slug'),
        languages: uniq(all.flatMap((o) => o.languages), 'code'),
        decades: [...new Set(all.flatMap((o) => o.decades))].sort((a, b) => b - a),
      });
    }).catch(() => {});
  }, []);

  const loadHistory = useCallback(() => {
    if (isAuthenticated) searchHistory().then(setHistory).catch(() => setHistory([]));
    else setHistory(readJSON(GUEST_HISTORY, []));
  }, [isAuthenticated]);
  useEffect(() => {
    loadHistory();
    popularSearches().then(setPopular).catch(() => {});
  }, [loadHistory, maxAge]);

  // Live suggestions while typing
  useEffect(() => {
    const q = debouncedText.trim();
    if (q.length < 2) {
      setSuggestions(null);
      return undefined;
    }
    let alive = true;
    searchSuggest(q).then((s) => alive && setSuggestions(s)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [debouncedText, maxAge]);

  // Results follow the URL (shareable, back button works)
  const hasQuery = params.q.trim().length >= 2 || params.genre || params.language || params.year;
  useEffect(() => {
    if (!hasQuery) {
      setResult(null);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    const record = sp.get('r') === '1';
    searchCatalog({ q: params.q, type: params.type, genre: params.genre, language: params.language, year: params.year }, record)
      .then((r) => {
        if (!alive) return;
        setResult(r);
        if (record) {
          if (!isAuthenticated && params.q.trim().length >= 2) {
            const next = [params.q.trim(), ...readJSON(GUEST_HISTORY, []).filter((t) => t.toLowerCase() !== params.q.trim().toLowerCase())].slice(0, 10);
            writeJSON(GUEST_HISTORY, next);
          }
          loadHistory();
        }
      })
      .catch(() => alive && setResult({ titles: [], episodes: [], people: [], genres: [], languages: [], total: 0 }))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [params, hasQuery, maxAge]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (patch, commit = false) => {
    const next = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (commit) next.set('r', '1');
    else next.delete('r');
    setSp(next, { replace: !commit });
  };
  const commit = (q) => {
    setText(q);
    setOpen(false);
    setActive(-1);
    update({ q }, true);
  };

  // Keyboard navigation inside the suggestion list
  const flat = useMemo(() => {
    if (!suggestions) return [];
    return [
      ...suggestions.titles.map((t) => ({ kind: 'title', key: `t-${t.id}`, go: () => navigate(`/title/${t.id}`), item: t })),
      ...suggestions.people.map((p) => ({ kind: 'person', key: `p-${p.name}`, go: () => commit(p.name), item: p })),
      ...suggestions.genres.map((g) => ({ kind: 'genre', key: `g-${g.slug}`, go: () => { setOpen(false); update({ q: '', genre: g.slug }, true); setText(''); setShowFilters(true); }, item: g })),
      ...suggestions.episodes.map((e) => ({ kind: 'episode', key: `e-${e.showId}-${e.season}-${e.number}`, go: () => navigate(watchPath(e.showId, e.season, e.number)), item: e })),
    ];
  }, [suggestions]); // eslint-disable-line react-hooks/exhaustive-deps

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(flat.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(-1, i - 1)); }
    else if (e.key === 'Escape') { setOpen(false); setActive(-1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && active >= 0 && flat[active]) flat[active].go();
      else commit(text.trim());
    }
  }

  async function removeHistory(term) {
    if (isAuthenticated) await clearSearchHistory(term).catch(() => {});
    else writeJSON(GUEST_HISTORY, term ? readJSON(GUEST_HISTORY, []).filter((t) => t !== term) : []);
    loadHistory();
  }

  const showDropdown = open && text.trim().length >= 2 && flat.length > 0;
  const filtersOn = params.genre || params.language || params.year || params.type;

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6">
      <h1 className="sr-only">Search</h1>
      <div className="relative mx-auto max-w-3xl">
        <SearchIcon size={22} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          autoFocus
          type="search"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 && flat[active] ? `${listId}-${active}` : undefined}
          aria-label="Search movies, serials, actors and episodes"
          placeholder="Movies, serials, actors, episodes…"
          value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          className="w-full rounded-full border border-white/10 bg-ink-800 py-4 pl-12 pr-12 text-lg text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/20"
        />
        {text && (
          <button type="button" aria-label="Clear search" onClick={() => { setText(''); update({ q: '' }); inputRef.current?.focus(); }} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white">
            <X size={18} />
          </button>
        )}

        {showDropdown && (
          <ul id={listId} role="listbox" className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-white/10 bg-ink-900 py-2 shadow-2xl">
            {flat.map((s, i) => (
              <li key={s.key} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={s.go} onMouseEnter={() => setActive(i)}
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm ${i === active ? 'bg-white/10' : ''}`}>
                  {s.kind === 'title' && (
                    <>
                      <span className="w-16 shrink-0 overflow-hidden rounded"><Poster item={s.item} /></span>
                      <span className="flex-1 truncate text-white">{s.item.title}</span>
                      <span className="text-xs text-slate-500">{s.item.year} · {s.item.age}</span>
                    </>
                  )}
                  {s.kind === 'person' && <><User size={16} className="text-brand-300" /><span className="flex-1 text-white">{s.item.name}</span><span className="text-xs text-slate-500">{s.item.role} · {s.item.titles} titles</span></>}
                  {s.kind === 'genre' && <><Tag size={16} className="text-brand-300" /><span className="flex-1 text-white">{s.item.name}</span><span className="text-xs text-slate-500">Genre</span></>}
                  {s.kind === 'episode' && <><ListVideo size={16} className="text-brand-300" /><span className="flex-1 truncate text-white">{s.item.title}</span><span className="text-xs text-slate-500">{s.item.showTitle} · {episodeCode(s.item.season, s.item.number)}</span></>}
                </button>
              </li>
            ))}
            <li>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => commit(text.trim())} className="w-full px-4 py-2 text-left text-sm text-brand-300 hover:bg-white/5">
                See all results for "{text.trim()}" →
              </button>
            </li>
          </ul>
        )}
      </div>

      <div className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center gap-2">
        {TYPES.map(([v, l]) => (
          <button key={v || 'all'} type="button" aria-pressed={params.type === v} onClick={() => update({ type: v })}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${params.type === v ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{l}</button>
        ))}
        <button type="button" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ${filtersOn ? 'text-brand-300' : 'text-slate-400'} hover:text-white`}>
          <SlidersHorizontal size={16} /> Filters
        </button>
      </div>
      {showFilters && (
        <div className="mx-auto mt-3 flex max-w-3xl flex-wrap gap-3">
          <select aria-label="Genre" className={selectClass} value={params.genre} onChange={(e) => update({ genre: e.target.value })}>
            <option value="">All genres</option>{options.genres.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
          </select>
          <select aria-label="Language" className={selectClass} value={params.language} onChange={(e) => update({ language: e.target.value })}>
            <option value="">All languages</option>{options.languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
          <select aria-label="Release year" className={selectClass} value={params.year} onChange={(e) => update({ year: e.target.value })}>
            <option value="">Any year</option>{options.decades.map((d) => <option key={d} value={`${d}-${d + 9}`}>{d}s</option>)}
          </select>
          {filtersOn && <button type="button" onClick={() => update({ type: '', genre: '', language: '', year: '' })} className="text-sm text-slate-400 hover:text-white">Clear filters</button>}
        </div>
      )}

      {!hasQuery && (
        <div className="mx-auto mt-10 grid max-w-3xl gap-8 sm:grid-cols-2">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-400"><Clock size={16} /> Recently searched</h2>
              {history.length > 0 && <button type="button" onClick={() => removeHistory()} className="text-xs text-slate-500 hover:text-white">Clear all</button>}
            </div>
            {history.length ? (
              <ul className="space-y-1">
                {history.map((t) => (
                  <li key={t} className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/5">
                    <button type="button" onClick={() => commit(t)} className="flex-1 truncate text-left text-sm text-slate-200">{t}</button>
                    <button type="button" onClick={() => removeHistory(t)} aria-label={`Remove ${t}`} className="text-slate-500 opacity-0 hover:text-white group-hover:opacity-100 focus:opacity-100"><X size={14} /></button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-500">No searches yet.</p>}
          </section>
          <section>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-400"><TrendingUp size={16} /> Popular searches</h2>
            {popular.length ? (
              <div className="flex flex-wrap gap-2">
                {popular.map((t) => <button key={t} type="button" onClick={() => commit(t)} className="rounded-full bg-white/5 px-3 py-1.5 text-sm capitalize text-slate-200 hover:bg-white/10">{t}</button>)}
              </div>
            ) : <p className="text-sm text-slate-500">Trending searches will appear here soon.</p>}
          </section>
        </div>
      )}

      {hasQuery && (
        <div className="mt-8">
          {loading && !result ? <GridSkeleton /> : result && (
            <>
              <p className="mb-4 flex items-center gap-2 text-sm text-slate-400">
                {loading && <Loader2 size={14} className="animate-spin" />}
                {result.total ? `${result.total} results${params.q ? ` for "${params.q}"` : ''}` : ''}
              </p>
              {result.total === 0 && (
                <div className="py-16 text-center">
                  <Film size={44} className="mx-auto text-slate-600" />
                  <p className="mt-4 text-lg font-semibold text-white">No results for "{params.q || 'these filters'}"</p>
                  <p className="mt-1 text-sm text-slate-400">Check the spelling, try a shorter word or remove filters.</p>
                </div>
              )}
              {(result.people.length > 0 || result.genres.length > 0 || result.languages.length > 0) && (
                <div className="mb-6 flex flex-wrap gap-2">
                  {result.people.map((p) => (
                    <button key={p.name} type="button" onClick={() => commit(p.name)} className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-sm text-slate-200 hover:bg-white/10">
                      <User size={14} className="text-brand-300" /> {p.name} <span className="text-xs text-slate-500">{p.role}</span>
                    </button>
                  ))}
                  {result.genres.map((g) => <button key={g.slug} type="button" onClick={() => { setText(''); update({ q: '', genre: g.slug }, true); setShowFilters(true); }} className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-sm text-slate-200 hover:bg-white/10"><Tag size={14} className="text-brand-300" /> {g.name}</button>)}
                  {result.languages.map((l) => <button key={l.code} type="button" onClick={() => { setText(''); update({ q: '', language: l.code }, true); setShowFilters(true); }} className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-sm text-slate-200 hover:bg-white/10">🌐 {l.name}</button>)}
                </div>
              )}
              {result.titles.length > 0 && (
                <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                  {result.titles.map((t) => <ContentCard key={t.id} item={t} className="w-full" />)}
                </div>
              )}
              {result.episodes.length > 0 && (
                <section className="mt-8">
                  <h2 className="mb-3 font-display text-lg font-bold text-white">Episodes</h2>
                  <ul className="grid gap-2 md:grid-cols-2">
                    {result.episodes.map((e) => (
                      <li key={`${e.showId}-${e.season}-${e.number}`}>
                        <Link to={watchPath(e.showId, e.season, e.number)} className="flex items-center gap-3 rounded-lg bg-white/[0.03] p-3 hover:bg-white/[0.07]">
                          <ListVideo size={18} className="text-brand-300" />
                          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-white">{e.title}</span><span className="text-xs text-slate-400">{e.showTitle} · {episodeCode(e.season, e.number)} · {formatDuration(e.duration)}</span></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
