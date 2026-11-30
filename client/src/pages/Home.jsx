import { useCallback, useEffect, useState } from 'react';
import HeroCarousel from '../components/HeroCarousel';
import ContentRow from '../components/ContentRow';
import Top10Row from '../components/Top10Row';
import HomeAdBanner from '../components/HomeAdBanner';
import { HomeSkeleton } from '../components/Skeleton';
import { getHomeSections, getContinueWatching } from '../services/catalogService';
import { useWatchlist } from '../context/WatchlistContext';
import useMaturity from '../hooks/useMaturity';
import useProgressVersion from '../hooks/useProgressVersion';
import { removeTitleProgress } from '../utils/progressStore';
import { useToast } from '../context/ToastContext';

export default function Home() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [continueWatching, setContinueWatching] = useState([]);
  const { ids: watchlistIds } = useWatchlist();
  const { maxAge } = useMaturity();
  const progressVersion = useProgressVersion();
  const toast = useToast();
  const removeFromContinue = useCallback((item) => {
    setContinueWatching((list) => list.filter((t) => t.id !== item.id));
    removeTitleProgress(item.id);
    toast.info(`${item.title} removed from Continue Watching`);
  }, [toast]);

  // Reload when the watchlist or profile changes so "Recommended For You" stays personal.
  useEffect(() => {
    let alive = true;
    getHomeSections(watchlistIds)
      .then((d) => alive && setData(d))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [watchlistIds, maxAge]);

  useEffect(() => {
    let alive = true;
    getContinueWatching().then((items) => alive && setContinueWatching(items)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [progressVersion, maxAge]);

  if (error) return <p className="px-6 py-24 text-center text-slate-400">Could not load content. Please refresh the page.</p>;
  if (!data) return <HomeSkeleton />;

  const [trending, ...rest] = data.rows;

  return (
    <div className="pb-8">
      <HeroCarousel items={data.hero} />
      <div className="relative z-10 -mt-10 space-y-2">
        {continueWatching.length > 0 && <ContentRow title="Continue Watching" items={continueWatching} onRemove={removeFromContinue} />}
        {data.today?.items?.length > 0 && <ContentRow title={data.today.title} items={data.today.items} />}
        <ContentRow title={trending.title} items={trending.items} link={trending.link} />
        <Top10Row items={data.top10} />
        <HomeAdBanner />
        {rest.map(({ key, ...row }) => (
          <ContentRow key={key} {...row} />
        ))}
      </div>
    </div>
  );
}
