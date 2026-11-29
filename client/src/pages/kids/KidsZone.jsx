import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Tv, Film, Clapperboard, Music, BookOpen, Heart, Sparkles, Play } from 'lucide-react';
import Poster from '../../components/Poster';
import { KIDS_AGE_BANDS, ageOf } from '../../data/taxonomy';
import { getKidsContent } from '../../services/catalogService';
import { playPath } from '../../components/TitleActions';
import useMaturity from '../../hooks/useMaturity';

// Look for the default kids categories; categories an admin adds get the fallback style.
const CATEGORY_STYLE = {
  cartoons: [Tv, 'from-[#ff006e] to-[#fb5607]'],
  'kids-movies': [Film, 'from-[#8338ec] to-[#3a86ff]'],
  'animated-series': [Clapperboard, 'from-[#06d6a0] to-[#118ab2]'],
  rhymes: [Music, 'from-[#ffbe0b] to-[#fb5607]'],
  educational: [BookOpen, 'from-[#3a86ff] to-[#06d6a0]'],
  'moral-stories': [Heart, 'from-[#ff006e] to-[#8338ec]'],
};
const FALLBACK_STYLE = [Sparkles, 'from-[#3a86ff] to-[#8338ec]'];

function KidsCard({ item, maxAge }) {
  return (
    <div className="group shrink-0 snap-start w-52 sm:w-60">
      <Link to={`/title/${item.id}`} className="block overflow-hidden rounded-3xl bg-white/10 ring-4 ring-white/10 transition duration-300 group-hover:-translate-y-1 group-hover:scale-[1.03] group-hover:ring-[#ffbe0b]">
        <Poster item={item} />
      </Link>
      <div className="mt-2 flex items-center justify-between gap-2 px-1">
        <p className="truncate font-display text-base font-bold text-white">{item.title}</p>
        <Link to={playPath(item, maxAge)} aria-label={`Play ${item.title}`} className="shrink-0 rounded-full bg-[#ffbe0b] p-2 text-[#3b1d00] hover:bg-[#ffd166]">
          <Play size={16} fill="currentColor" />
        </Link>
      </div>
    </div>
  );
}

export default function KidsZone() {
  const { maxAge } = useMaturity();
  const [sp, setSp] = useSearchParams();
  const [all, setAll] = useState(null);
  const [kidsCategories, setKidsCategories] = useState([]);
  const band = KIDS_AGE_BANDS.find((b) => b.key === sp.get('age')) ?? KIDS_AGE_BANDS[0];
  const activeCategory = sp.get('category') || '';
  const limit = Math.min(maxAge, band.max);

  useEffect(() => {
    getKidsContent()
      .then((d) => {
        setAll(d.items);
        setKidsCategories(d.categories);
      })
      .catch(() => setAll([]));
  }, [maxAge]);

  const items = useMemo(() => (all ?? []).filter((t) => ageOf(t.age) <= limit), [all, limit]);
  const set = (k, v) => {
    const next = new URLSearchParams(sp);
    if (v) next.set(k, v);
    else next.delete(k);
    setSp(next, { replace: true });
  };

  // Hide age bands above the profile's parental-control limit
  const bands = KIDS_AGE_BANDS.filter((b) => b.key === 'all' || b.max <= maxAge || (b.max === 12 && maxAge >= 8));
  const categories = activeCategory ? kidsCategories.filter((c) => c.slug === activeCategory) : kidsCategories;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_20%_0%,#3a0ca3,transparent_50%),radial-gradient(circle_at_90%_30%,#7209b7,transparent_45%),linear-gradient(#240046,#10002b)] pb-12">
      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <h1 className="flex items-center gap-3 font-display text-3xl font-extrabold text-white sm:text-5xl">
          <Sparkles className="text-[#ffbe0b]" size={36} /> Kids Zone
        </h1>
        <p className="mt-2 text-base text-purple-100/80">Cartoons, stories and fun - completely safe, just for kids.</p>

        <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Age">
          {bands.map((b) => (
            <button
              key={b.key}
              type="button"
              role="tab"
              aria-selected={band.key === b.key}
              onClick={() => set('age', b.key === 'all' ? '' : b.key)}
              className={`rounded-full px-5 py-2 font-display text-sm font-bold transition ${band.key === b.key ? 'bg-[#ffbe0b] text-[#3b1d00]' : 'bg-white/10 text-white hover:bg-white/20'}`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {kidsCategories.map((c) => {
            const [Icon, grad] = CATEGORY_STYLE[c.slug] ?? FALLBACK_STYLE;
            const on = activeCategory === c.slug;
            return (
              <button
                key={c.slug}
                type="button"
                onClick={() => set('category', on ? '' : c.slug)}
                aria-pressed={on}
                className={`flex flex-col items-center gap-2 rounded-3xl bg-gradient-to-br ${grad} px-3 py-4 font-display text-sm font-bold text-white shadow-lg transition hover:scale-105 ${on ? 'ring-4 ring-white' : activeCategory ? 'opacity-50' : ''}`}
              >
                <Icon size={28} /> {c.name}
              </button>
            );
          })}
        </div>
      </section>

      {all === null ? (
        <p className="mt-10 text-center text-purple-100">Loading…</p>
      ) : (
        categories.map((c) => {
          const list = items.filter((t) => t.kidsCategory === c.slug);
          return (
            <section key={c.slug} className="mx-auto mt-8 max-w-7xl" aria-label={c.name}>
              <h2 className="px-4 font-display text-xl font-extrabold text-white sm:px-6 sm:text-2xl">{c.name}</h2>
              {list.length ? (
                <div className="no-scrollbar mt-3 flex snap-x gap-4 overflow-x-auto px-4 pb-3 sm:px-6">
                  {list.map((item) => <KidsCard key={item.id} item={item} maxAge={limit} />)}
                </div>
              ) : (
                <p className="mx-4 mt-3 rounded-3xl border-2 border-dashed border-white/15 px-5 py-6 text-sm text-purple-100/70 sm:mx-6">
                  {c.name} are coming soon! Only licensed, kid-safe videos will be added.
                </p>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
