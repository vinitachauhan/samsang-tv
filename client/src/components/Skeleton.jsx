export function SkeletonBlock({ className = '' }) {
  return <div className={`skeleton rounded-lg ${className}`} />;
}

export function RowSkeleton() {
  return (
    <div className="mx-auto max-w-[1600px] px-4 py-3 sm:px-6" aria-hidden>
      <SkeletonBlock className="mb-3 h-6 w-48" />
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="w-56 shrink-0 sm:w-64">
            <SkeletonBlock className="aspect-video w-full" />
            <SkeletonBlock className="mt-2 h-4 w-3/4" />
            <SkeletonBlock className="mt-1 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <div className="mx-auto max-w-[1600px] px-4 pb-16 pt-24 sm:px-6">
        <SkeletonBlock className="h-4 w-56" />
        <SkeletonBlock className="mt-4 h-14 w-full max-w-xl" />
        <SkeletonBlock className="mt-4 h-5 w-full max-w-lg" />
        <SkeletonBlock className="mt-2 h-5 w-2/3 max-w-md" />
        <div className="mt-8 flex gap-3">
          <SkeletonBlock className="h-12 w-36" />
          <SkeletonBlock className="h-12 w-32" />
        </div>
      </div>
      <RowSkeleton />
      <RowSkeleton />
    </div>
  );
}
