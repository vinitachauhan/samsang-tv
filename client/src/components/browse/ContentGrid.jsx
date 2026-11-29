import ContentCard from '../ContentCard';
import { SkeletonBlock } from '../Skeleton';

export function GridSkeleton({ count = 10 }) {
  return (
    <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <SkeletonBlock className="aspect-video w-full" />
          <SkeletonBlock className="mt-2 h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export default function ContentGrid({ items, empty, hasMore, onLoadMore, loadingMore }) {
  if (!items.length) {
    return <p className="rounded-lg border border-dashed border-white/10 px-6 py-12 text-center text-sm text-slate-400">{empty}</p>;
  }
  return (
    <>
      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {items.map((item) => <ContentCard key={item.id} item={item} className="w-full" />)}
      </div>
      {hasMore && (
        <div className="mt-8 text-center">
          <button type="button" onClick={onLoadMore} disabled={loadingMore} className="rounded-md bg-white/10 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/20 disabled:opacity-60">
            {loadingMore ? 'Loading…' : 'Show more'}
          </button>
        </div>
      )}
    </>
  );
}
