import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import Poster from '../components/Poster';
import TitleActions from '../components/TitleActions';
import TitleInfo from '../components/TitleInfo';
import ContentRow from '../components/ContentRow';
import EpisodeList from '../components/EpisodeList';
import TitleReviews from '../components/TitleReviews';
import ReactionButtons from '../components/ReactionButtons';
import { TrailerButton, WatchOnButton } from '../components/TrailerAndWatchOn';
import RestrictedNotice from '../components/RestrictedNotice';
import { SkeletonBlock } from '../components/Skeleton';
import { ComingSoon, LoadError } from '../components/ComingSoon';
import { getSimilar, getTitle, isAllowed } from '../services/catalogService';
import { metaLine } from '../utils/format';
import useMaturity from '../hooks/useMaturity';

export default function TitleDetail() {
  const { id } = useParams();
  const initialSeason = Number(useSearchParams()[0].get('season')) || null;
  const { maxAge, isKidsProfile } = useMaturity();
  const [item, setItem] = useState(undefined); // undefined = loading, null = not found, 'error' = server unreachable
  const [similar, setSimilar] = useState([]);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    setItem(undefined);
    setSimilar([]);
    getTitle(id).then(setItem).catch(() => setItem('error'));
    getSimilar(id).then(setSimilar).catch(() => {});
    window.scrollTo(0, 0);
  }, [id, maxAge, attempt]);

  if (item === undefined) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <SkeletonBlock className="aspect-video w-full max-w-3xl" />
        <SkeletonBlock className="mt-6 h-10 w-80" />
      </div>
    );
  }
  if (item === 'error') return <LoadError onRetry={retry} />;
  if (!item) return <ComingSoon heading="Coming Soon" message="This title is not available right now." homeIn={5} />;
  if (item.restricted || !isAllowed(item, maxAge)) return <RestrictedNotice isKids={isKidsProfile} />;

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <div aria-hidden className="absolute inset-0 -z-10 opacity-60" style={{ background: `radial-gradient(ellipse at 70% 0%, ${item.palette[0]}, transparent 60%)` }} />
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_1.1fr] md:py-16">
          <div className="overflow-hidden rounded-2xl shadow-2xl ring-1 ring-white/10">
            <Poster item={item} />
          </div>
          <div>
            <h1 className="font-display text-3xl font-extrabold text-white sm:text-5xl">{item.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-300">
              <span className="rounded border border-white/30 px-1.5 py-0.5 text-xs font-semibold">{item.age}</span>
              <span>{metaLine(item)}</span>
            </div>
            <p className="mt-4 text-slate-300">{item.description}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <TitleActions item={item} />
              <ReactionButtons item={item} />
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              <TrailerButton item={item} />
              <WatchOnButton item={item} />
            </div>
            <div className="mt-8">
              <TitleInfo item={item} />
            </div>
          </div>
        </div>
      </section>
      {item.seasons && <EpisodeList key={`eps-${item.id}`} item={item} maxAge={maxAge} initialSeason={initialSeason} />}
      <ContentRow title="More Like This" items={similar} />
      <TitleReviews key={`reviews-${item.id}`} item={item} />
    </>
  );
}
