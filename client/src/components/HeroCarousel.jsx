import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import TitleActions from './TitleActions';
import TitleInfo from './TitleInfo';
import Poster from './Poster';
import Modal from './Modal';
import { BRAND } from '../config/brand';
import { metaLine } from '../utils/format';

const INTERVAL = 7000;

export default function HeroCarousel({ items }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [infoItem, setInfoItem] = useState(null);
  const touchX = useRef(null);
  const count = items.length;

  const go = useCallback((i) => setIndex((i + count) % count), [count]);

  useEffect(() => {
    if (paused || infoItem || count < 2) return;
    const id = setTimeout(() => go(index + 1), INTERVAL);
    return () => clearTimeout(id);
  }, [index, paused, infoItem, count, go]);

  if (!count) return null;
  const item = items[index];
  const [from, to] = item.palette;

  return (
    <section
      className="relative isolate overflow-hidden"
      aria-roledescription="carousel"
      aria-label="Featured"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}
    >
      {/* Background art */}
      <div
        key={item.id}
        aria-hidden
        className="hero-fade absolute inset-0 -z-10"
        style={{ background: `radial-gradient(ellipse at 80% 30%, ${from} 0%, transparent 60%), linear-gradient(120deg, var(--color-ink-950) 30%, ${to} 100%)` }}
      />
      <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/20 to-transparent" />

      <div className="mx-auto grid min-h-[78vh] max-w-[1600px] items-center gap-8 px-4 pb-16 pt-10 sm:px-6 md:grid-cols-[1.2fr_1fr] lg:min-h-[82vh]">
        <div key={item.id} className="hero-slide-in max-w-2xl">
          {item.spotlight ? (
            <p className="mb-3 inline-block rounded bg-red-600 px-2.5 py-1 text-xs font-bold uppercase tracking-[0.2em] text-white sm:text-sm">{item.spotlight}</p>
          ) : (
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-brand-300 sm:text-sm">{BRAND.welcome}</p>
          )}
          <h1 className="font-display text-4xl font-extrabold leading-[1.05] text-white sm:text-5xl lg:text-7xl">{item.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-slate-300">
            <span className="rounded border border-white/30 px-1.5 py-0.5 text-xs font-semibold">{item.age}</span>
            <span>{metaLine(item)}</span>
            <span aria-hidden>•</span>
            <span>{item.genres.join(' · ')}</span>
          </div>
          <p className="mt-4 line-clamp-3 max-w-xl text-base text-slate-300 sm:text-lg">{item.description}</p>
          <div className="mt-7">
            <TitleActions item={item} onInfo={() => setInfoItem(item)} />
          </div>
        </div>

        <div key={`${item.id}-art`} className="hero-fade hidden md:block">
          <div className="ml-auto w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl ring-1 ring-white/10">
            <Poster item={item} />
          </div>
        </div>
      </div>

      {count > 1 && (
        <>
          <button type="button" onClick={() => go(index - 1)} aria-label="Previous" className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/40 p-2 text-white hover:bg-black/70 lg:block">
            <ChevronLeft size={28} />
          </button>
          <button type="button" onClick={() => go(index + 1)} aria-label="Next" className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/40 p-2 text-white hover:bg-black/70 lg:block">
            <ChevronRight size={28} />
          </button>
          <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-2">
            {items.map((it, i) => (
              <button
                key={it.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show ${it.title}`}
                aria-current={i === index}
                className={`h-1.5 rounded-full transition-all ${i === index ? 'w-8 bg-brand-500' : 'w-3 bg-white/40 hover:bg-white/70'}`}
              />
            ))}
          </div>
        </>
      )}

      <Modal open={!!infoItem} onClose={() => setInfoItem(null)} title={infoItem?.title ?? ''}>
        {infoItem && (
          <>
            <Poster item={infoItem} />
            <div className="space-y-5 p-6">
              <h2 className="font-display text-2xl font-bold text-white">{infoItem.title}</h2>
              <p className="text-slate-300">{infoItem.description}</p>
              <TitleActions item={infoItem} />
              <TitleInfo item={infoItem} />
            </div>
          </>
        )}
      </Modal>
    </section>
  );
}
