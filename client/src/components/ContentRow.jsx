import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import ContentCard from './ContentCard';
import HorizontalScroller from './HorizontalScroller';

function ContentRow({ title, items, link, empty, onRemove }) {
  if (!items.length && !empty) return null;

  return (
    <section className="mx-auto max-w-[1600px] py-3" aria-label={title}>
      <div className="flex items-center justify-between px-4 sm:px-6">
        <h2 className="font-display text-lg font-bold text-white sm:text-xl">{title}</h2>
        {link && items.length > 0 && (
          <Link to={link} className="inline-flex items-center text-sm text-slate-400 hover:text-brand-300">
            See all <ChevronRight size={16} />
          </Link>
        )}
      </div>
      {items.length ? (
        <HorizontalScroller label={title}>
          {items.map((item) => (
            <ContentCard key={item.id} item={item} onRemove={onRemove} />
          ))}
        </HorizontalScroller>
      ) : (
        <p className="mx-4 mt-3 rounded-lg border border-dashed border-white/10 px-4 py-6 text-sm text-slate-400 sm:mx-6">{empty}</p>
      )}
    </section>
  );
}

export default memo(ContentRow);
