import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, SkipBack, SkipForward, ListVideo, Download, Info } from 'lucide-react';
import { ComingSoon, LoadError } from '../components/ComingSoon';
import RestrictedNotice from '../components/RestrictedNotice';
import VideoPlayer from '../components/player/VideoPlayer';
import { adjacentEpisodes, episodeList, getEpisode, getTitle, isAllowed, progressKey, recordView } from '../services/catalogService';
import { api } from '../services/api';
import { ageOf } from '../data/taxonomy';
import { episodeCode } from '../utils/format';
import { mediaUrl } from '../utils/media';
import { parseWatchParams, watchPath } from '../utils/paths';
import { getProgress, setProgress } from '../utils/progressStore';
import useMaturity from '../hooks/useMaturity';
import { useAuth } from '../context/AuthContext';

// Played for titles whose own video is not uploaded yet: Blender Foundation open movies
// (CC BY 3.0) from public HLS test streams. Family-safe Big Buck Bunny for U / kids titles.
const DEMO_VIDEOS = [
  { url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', credit: 'Big Buck Bunny (CC BY 3.0, Blender Foundation)', familySafe: true },
  { url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8', credit: 'Tears of Steel (CC BY 3.0, Blender Foundation)' },
];
function demoVideoFor(item) {
  const pool = item?.kids || item?.age === 'U' ? DEMO_VIDEOS.filter((v) => v.familySafe) : DEMO_VIDEOS;
  const hash = [...(item?.id ?? '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  return pool[hash % pool.length];
}

// Resolves what to play: a processed video (signed URLs from /api/playback/:key)
// or a direct stream URL from the catalog; falls back to a demo film.
function usePlaybackSource(target, item) {
  const [state, setState] = useState({ loading: true });
  const isDemo = Boolean(target && !target.videoKey && !target.videoUrl);
  const demo = isDemo ? demoVideoFor(item) : null;
  const videoKey = target?.videoKey;
  const directUrl = demo?.url ?? target?.videoUrl;

  useEffect(() => {
    if (!target) return undefined;
    if (!videoKey) {
      setState({ loading: false, src: directUrl || null, isDemo, demoCredit: demo?.credit, downloadUrl: target.offline ? target.downloadUrl : null });
      return undefined;
    }
    let alive = true;
    setState({ loading: true });
    api.get(`/playback/${videoKey}`)
      .then(({ data: { data } }) => alive && setState({
        loading: false,
        isDemo,
        src: mediaUrl(data.hlsUrl),
        poster: data.posterUrl ? mediaUrl(data.posterUrl) : undefined,
        downloadUrl: data.downloadUrl ? mediaUrl(data.downloadUrl) : null,
      }))
      .catch((err) => {
        if (!alive) return;
        if (err.response?.status === 404) {
          const d = demoVideoFor(item);
          setState({ loading: false, src: d.url, isDemo: true, demoCredit: d.credit });
          return;
        }
        setState({
        loading: false,
        src: null,
        message: err.response?.status === 409 ? `The video is still processing (${err.response.data.data?.progress ?? 0}%). Please come back soon.` : 'The video could not be loaded.',
        });
      });
    return () => { alive = false; };
  }, [target, item, videoKey, directUrl, isDemo, demo?.credit]);

  return state;
}

export default function Watch() {
  const params = useParams();
  const { id } = params;
  const [sp] = useSearchParams();
  const { s, e, valid } = parseWatchParams(params, sp);
  const navigate = useNavigate();
  const { maxAge, isKidsProfile } = useMaturity();
  const { booting } = useAuth();
  const [state, setState] = useState(undefined); // undefined = loading, null = not found, 'error' = server unreachable
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const item = state === 'error' ? null : state;

  // Wait for the session (active profile) before asking the server, so parental controls apply
  useEffect(() => {
    if (booting) return;
    getTitle(id).then(setState).catch(() => setState('error'));
  }, [id, maxAge, booting, attempt]);

  // one view per title per page visit
  useEffect(() => {
    if (item && !item.restricted) recordView(item.id);
  }, [item?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const episode = useMemo(() => (item && !item.restricted && s ? getEpisode(item, s, e) : null), [item, s, e]);
  const { prev, next } = useMemo(() => (item && episode ? adjacentEpisodes(item, s, e, maxAge) : {}), [item, episode, s, e, maxAge]);
  const target = item?.restricted ? null : episode ?? item ?? null;
  const source = usePlaybackSource(target || null, item);
  const key = progressKey(id, s, e);
  const startAt = useMemo(() => getProgress(key)?.time ?? 0, [key]);

  const goTo = useCallback((ep) => navigate(watchPath(id, ep.season, ep.number), { replace: true }), [id, navigate]);
  const onSave = useCallback((t, d) => setProgress(key, t, d), [key]);
  const nextInfo = useMemo(() => (next ? { label: `${episodeCode(next.season, next.number)} · ${next.title}`, onPlay: () => goTo(next) } : null), [next, goTo]);

  if (state === undefined) return <div className="h-screen bg-black" />;
  if (state === 'error') return <div className="min-h-screen bg-black"><LoadError onRetry={retry} /></div>;
  if (item?.restricted) return <RestrictedNotice isKids={isKidsProfile} />;
  if (!item) {
    return <div className="min-h-screen bg-black"><ComingSoon heading="Coming Soon" message="This title is not available right now." homeIn={5} /></div>;
  }
  if (!valid || (s && !episode) || (item.type !== 'movie' && !s)) {
    const first = !valid || s ? null : episodeList(item, maxAge)[0];
    if (first) return <Navigate to={watchPath(id, first.season, first.number)} replace />;
    return (
      <div className="min-h-screen bg-black">
        <ComingSoon heading="This Episode Is Coming Soon" message={`${item.title}${s ? ` - Season ${s}, Episode ${e}` : ''} is not out yet.`} backTo={`/title/${id}`} backLabel="See all episodes" />
      </div>
    );
  }
  if (!isAllowed(item, maxAge) || (episode && ageOf(episode.age) > maxAge)) return <RestrictedNotice isKids={isKidsProfile} />;

  const subtitle = episode ? `${episodeCode(s, e)} · ${episode.title}` : [item.year, item.genres.slice(0, 2).join(', ')].join(' · ');
  const navBtn = 'inline-flex items-center gap-2 rounded-md bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40';
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(`/title/${id}`));

  return (
    <div className="flex min-h-screen flex-col bg-black">
      <div className="mx-auto w-full max-w-7xl">
        {source.src ? (
          <VideoPlayer
            key={source.src}
            src={source.src}
            poster={source.poster}
            title={item.title}
            subtitle={subtitle}
            startAt={startAt}
            onSave={onSave}
            next={nextInfo}
            downloadUrl={source.downloadUrl}
            onBack={back}
            ads
          />
        ) : (
          <div className="relative flex aspect-video w-full flex-col items-center justify-center bg-ink-900 px-6 text-center">
            {source.loading ? (
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
            ) : (
              <>
                <p className="text-lg font-semibold text-white">{source.message || `The video for this ${episode ? 'episode' : 'title'} is coming soon.`}</p>
                {!source.message && <p className="mt-2 text-sm text-slate-400">It will play here as soon as the video is uploaded.</p>}
                <button type="button" onClick={back} className="mt-6 rounded-md bg-brand-500 px-5 py-2.5 font-semibold text-white hover:bg-brand-600">Go back</button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-7xl px-4 py-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto min-w-0">
            <h1 className="truncate font-display text-xl font-bold text-white">{item.title}</h1>
            <p className="text-sm text-slate-400">{subtitle}</p>
            {source.isDemo && <p className="mt-1 text-xs text-amber-300">Demo video: {source.demoCredit}. The full video for this title is coming soon.</p>}
          </div>
          <button type="button" className={navBtn} onClick={back}><ArrowLeft size={16} /> Back</button>
          {episode ? (
            <>
              <button type="button" className={navBtn} disabled={!prev} onClick={() => goTo(prev)}><SkipBack size={16} /> Previous Episode</button>
              <button type="button" className={`${navBtn} ${next ? 'bg-brand-500 hover:bg-brand-600' : ''}`} disabled={!next} onClick={() => goTo(next)}>Next Episode <SkipForward size={16} /></button>
              <Link to={`/title/${id}?season=${s}`} className={navBtn}><ListVideo size={16} /> Episodes</Link>
            </>
          ) : (
            <Link to={`/title/${id}`} className={navBtn}><Info size={16} /> Details</Link>
          )}
          {source.downloadUrl && (
            <a href={source.downloadUrl} download className={navBtn}><Download size={16} /> Download</a>
          )}
        </div>
        {(episode?.description || item.description) && <p className="mt-3 max-w-3xl text-sm text-slate-400">{episode?.description || item.description}</p>}
        <p className="mt-2 text-xs text-slate-500">
          {item.license}{source.downloadUrl ? ' · This licence allows offline downloads.' : ''}
        </p>
        <p className="mt-4 hidden text-xs text-slate-600 sm:block">
          Shortcuts: Space/K play · J/L 10s · ↑↓ volume · M mute · C subtitles · F full screen · I picture-in-picture
        </p>
      </div>
    </div>
  );
}
