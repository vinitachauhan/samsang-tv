import { useEffect, useRef, useState } from 'react';
import { fetchAd, trackAd } from '../services/adsService';
import { mediaUrl } from '../utils/media';
import useMaturity from '../hooks/useMaturity';

// Banner ad between home rows. The impression is counted only once it is actually on screen.
export default function HomeAdBanner() {
  const { maxAge } = useMaturity();
  const [ad, setAd] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    let alive = true;
    fetchAd('home-banner').then((a) => alive && setAd(a));
    return () => {
      alive = false;
    };
  }, [maxAge]);

  useEffect(() => {
    if (!ad || !ref.current) return undefined;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        trackAd(ad.id, 'impression');
        io.disconnect();
      }
    }, { threshold: 0.5 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ad]);

  if (!ad?.imageUrl) return null;
  const img = <img src={mediaUrl(ad.imageUrl)} alt={ad.title} loading="lazy" className="max-h-56 w-full object-cover" />;
  const safeClick = ad.clickUrl && /^https:\/\//.test(ad.clickUrl) ? ad.clickUrl : null;
  return (
    <section ref={ref} className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6" aria-label="Advertisement" data-testid="home-ad">
      <div className="relative overflow-hidden rounded-xl ring-1 ring-white/10">
        {safeClick ? <a href={safeClick} target="_blank" rel="noopener noreferrer sponsored" onClick={() => trackAd(ad.id, 'click')}>{img}</a> : img}
        <span className="absolute left-3 top-3 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-black">AD</span>
        {ad.advertiser && <span className="absolute bottom-2 right-3 rounded bg-black/60 px-2 py-0.5 text-xs text-white">{ad.advertiser}</span>}
      </div>
    </section>
  );
}
