import { SlidersHorizontal, X } from 'lucide-react';
import { SORTS } from '../../data/taxonomy';

const selectClass = 'rounded-md border border-white/10 bg-ink-800 px-3 py-2 text-sm text-slate-200 focus:border-brand-500 focus:outline-none disabled:opacity-50';

// Category chips + Genre / Language / Year / Sort filters. State lives in the URL (see BrowsePage).
// categories: [{slug, name, sort?}]  genres: [{slug, name}]  languages: [{code, name}]  decades: [2020, ...]
export default function FilterBar({ categories, params, options, onChange, onReset, total }) {
  const active = params.category || 'all';
  const hasFilters = params.genre || params.language || params.year || (params.sort && params.sort !== 'trending');
  const categorySort = categories.find((c) => c.slug === active)?.sort;

  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Categories">
        {categories.map((c) => (
          <button
            key={c.slug}
            type="button"
            role="tab"
            aria-selected={active === c.slug}
            onClick={() => onChange({ category: c.slug === 'all' ? '' : c.slug })}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${
              active === c.slug ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SlidersHorizontal size={18} className="text-slate-500" aria-hidden />
        <select aria-label="Genre" className={selectClass} value={params.genre || ''} onChange={(e) => onChange({ genre: e.target.value })}>
          <option value="">All genres</option>
          {options.genres.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
        </select>
        <select aria-label="Language" className={selectClass} value={params.language || ''} onChange={(e) => onChange({ language: e.target.value })}>
          <option value="">All languages</option>
          {options.languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
        <select aria-label="Release year" className={selectClass} value={params.year || ''} onChange={(e) => onChange({ year: e.target.value })}>
          <option value="">Any year</option>
          {options.decades.map((d) => <option key={d} value={`${d}-${d + 9}`}>{d}s</option>)}
        </select>
        <select
          aria-label="Sort"
          className={selectClass}
          value={categorySort || params.sort || 'trending'}
          disabled={!!categorySort}
          title={categorySort ? 'This category has its own order' : undefined}
          onChange={(e) => onChange({ sort: e.target.value === 'trending' ? '' : e.target.value })}
        >
          {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {hasFilters && (
          <button type="button" onClick={onReset} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white">
            <X size={14} /> Clear filters
          </button>
        )}
        <span className="ml-auto text-sm text-slate-500">{total} titles</span>
      </div>
    </div>
  );
}
