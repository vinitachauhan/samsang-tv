import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import FilterBar from '../../components/browse/FilterBar';
import ContentGrid, { GridSkeleton } from '../../components/browse/ContentGrid';
import ContentRow from '../../components/ContentRow';
import { browse, getFilters } from '../../services/catalogService';
import useMaturity from '../../hooks/useMaturity';

const FILTER_KEYS = ['category', 'genre', 'language', 'year', 'sort'];
const PAGE_SIZE = 20;
const EMPTY_OPTIONS = { categories: [], genres: [], languages: [], decades: [] };

// Shared page for Movies, TV Shows and Web Series. Categories and filter options come
// from the API; the chosen filters live in the URL (shareable, survive refresh), e.g.
// /movies?category=hollywood&year=1940-1949
export default function BrowsePage({ type, title, subtitle, emptyText }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { maxAge } = useMaturity();
  const [options, setOptions] = useState(EMPTY_OPTIONS);
  const [result, setResult] = useState(null); // { items (all pages so far), total, page, pages }
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [rows, setRows] = useState([]); // categories marked "row", shown above the grid on the unfiltered page

  const params = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, searchParams.get(k) || ''])), [searchParams]);
  const categories = useMemo(() => [{ slug: 'all', name: 'All' }, ...options.categories], [options.categories]);
  const category = categories.find((c) => c.slug === params.category) ?? categories[0];

  useEffect(() => {
    getFilters(type).then(setOptions).catch(() => setOptions(EMPTY_OPTIONS));
  }, [type]);

  const rowCats = useMemo(() => options.categories.filter((c) => c.row), [options.categories]);
  useEffect(() => {
    let alive = true;
    Promise.all(rowCats.map((c) => browse({ type, category: c.slug, page: 1, pageSize: 20 }).then((r) => ({ ...c, items: r.items })).catch(() => null)))
      .then((list) => alive && setRows(list.filter((r) => r?.items.length)));
    return () => {
      alive = false;
    };
  }, [type, rowCats, maxAge]);

  // First page whenever filters / profile change
  useEffect(() => {
    let alive = true;
    setResult(null);
    setError(false);
    browse({ type, ...params, page: 1, pageSize: PAGE_SIZE })
      .then((r) => alive && setResult(r))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [type, params, maxAge]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const r = await browse({ type, ...params, page: result.page + 1, pageSize: PAGE_SIZE });
      setResult((prev) => ({ ...r, items: [...prev.items, ...r.items] }));
    } finally {
      setLoadingMore(false);
    }
  }

  const update = (patch) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setSearchParams(next, { replace: true });
  };
  const reset = () => setSearchParams(params.category ? { category: params.category } : {}, { replace: true });
  const filtered = params.category || params.genre || params.language || params.year;

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6 sm:py-10">
      <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">{title}</h1>
      {subtitle && <p className="mt-2 text-slate-400">{subtitle}</p>}
      <div className="mt-6">
        <FilterBar categories={categories} params={params} options={options} onChange={update} onReset={reset} total={result?.total ?? 0} />
      </div>
      {!filtered && !params.sort && rows.length > 0 && (
        <div className="-mx-4 mt-6 space-y-2 sm:-mx-6">
          {rows.map((r) => <ContentRow key={r.slug} title={r.name} items={r.items} link={`?category=${r.slug}`} />)}
        </div>
      )}
      <div className="mt-6">
        {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-6 text-center text-sm text-red-300">Could not load content. Please refresh the page.</p>}
        {!error && (result ? (
          <ContentGrid
            items={result.items}
            hasMore={result.page < result.pages}
            loadingMore={loadingMore}
            onLoadMore={loadMore}
            empty={filtered ? `No titles in "${category.name}" match these filters yet. ${emptyText}` : emptyText}
          />
        ) : (
          <GridSkeleton />
        ))}
      </div>
    </div>
  );
}
