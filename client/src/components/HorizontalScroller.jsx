import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// Horizontal slider with arrow buttons (desktop) and native swipe / snap (touch).
export default function HorizontalScroller({ children, label }) {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    update();
    const el = ref.current;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update, children]);

  const scroll = (dir) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });

  const btn = 'absolute top-0 bottom-0 z-10 hidden w-12 items-center justify-center bg-gradient-to-r text-white transition hover:text-brand-300 md:flex';

  return (
    <div className="group/row relative">
      {!edges.start && (
        <button type="button" onClick={() => scroll(-1)} aria-label={`Scroll ${label} left`} className={`${btn} left-0 from-ink-950 to-transparent`}>
          <ChevronLeft size={32} />
        </button>
      )}
      <div
        ref={ref}
        onScroll={update}
        className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 pb-4 pt-2 sm:gap-4 sm:px-6"
      >
        {children}
      </div>
      {!edges.end && (
        <button type="button" onClick={() => scroll(1)} aria-label={`Scroll ${label} right`} className={`${btn} right-0 from-transparent to-ink-950`}>
          <ChevronRight size={32} />
        </button>
      )}
    </div>
  );
}
