import { memo } from 'react';
import { Link } from 'react-router-dom';
import Poster from './Poster';
import HorizontalScroller from './HorizontalScroller';

function Top10Row({ items }) {
  if (!items.length) return null;
  return (
    <section className="mx-auto max-w-[1600px] py-3" aria-label="Top 10 Trending">
      <h2 className="px-4 font-display text-lg font-bold text-white sm:px-6 sm:text-xl">
        Top 10 <span className="text-brand-400">Trending</span> Today
      </h2>
      <HorizontalScroller label="Top 10">
        {items.map((item, i) => (
          <Link
            key={item.id}
            to={`/title/${item.id}`}
            className="group flex shrink-0 snap-start items-end first:pl-4"
            aria-label={`#${i + 1} ${item.title}`}
          >
            <span
              aria-hidden
              className="-mr-4 select-none font-display text-[7rem] font-extrabold leading-[0.8] text-transparent sm:text-[9rem]"
              style={{ WebkitTextStroke: '3px var(--color-brand-500)' }}
            >
              {i + 1}
            </span>
            <div className="relative w-32 overflow-hidden rounded-lg ring-1 ring-white/10 transition duration-300 group-hover:-translate-y-1 group-hover:ring-brand-500 sm:w-40">
              <Poster item={item} variant="portrait" />
            </div>
          </Link>
        ))}
      </HorizontalScroller>
    </section>
  );
}

export default memo(Top10Row);
