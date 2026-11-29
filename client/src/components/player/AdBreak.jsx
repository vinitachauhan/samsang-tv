import { useEffect, useRef, useState } from 'react';
import { ExternalLink, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { trackAd } from '../../services/adsService';
import { mediaUrl } from '../../utils/media';

// Full-cover ad break: plays one video ad, "Skip" after skipAfterSec, then calls onDone.
// Any failure (blocked autoplay, broken file, hang) simply ends the break so content continues.
export default function AdBreak({ ad, onDone }) {
  const videoRef = useRef(null);
  const doneRef = useRef(false);
  const [left, setLeft] = useState(ad.durationSec || 0);
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  };

  useEffect(() => {
    const v = videoRef.current;
    let tracked = false;
    const onPlaying = () => {
      if (!tracked) {
        tracked = true;
        trackAd(ad.id, 'impression');
      }
    };
    const onTime = () => {
      setElapsed(v.currentTime);
      setLeft(Math.max(0, Math.ceil((v.duration || ad.durationSec || 0) - v.currentTime)));
    };
    v.addEventListener('playing', onPlaying);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('ended', finish);
    v.addEventListener('error', finish);
    v.play().catch(() => {
      // autoplay with sound blocked → retry muted
      v.muted = true;
      setMuted(true);
      v.play().catch(finish);
    });
    // safety net: never hold the viewer longer than the ad length + 10 s
    const guard = setTimeout(finish, ((ad.durationSec || 30) + 10) * 1000);
    return () => {
      clearTimeout(guard);
      v.removeEventListener('playing', onPlaying);
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('ended', finish);
      v.removeEventListener('error', finish);
    };
  }, [ad]); // eslint-disable-line react-hooks/exhaustive-deps

  const skipIn = Math.max(0, Math.ceil((ad.skipAfterSec ?? 5) - elapsed));
  const clickUrl = ad.clickUrl && /^https:\/\//.test(ad.clickUrl) ? ad.clickUrl : null;

  return (
    <div className="absolute inset-0 z-40 bg-black" role="region" aria-label="Advertisement" data-testid="ad-break">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video ref={videoRef} src={mediaUrl(ad.videoUrl)} playsInline className="h-full w-full object-contain" />
      <div className="absolute left-3 top-3 flex items-center gap-2 rounded bg-black/70 px-2 py-1 text-xs font-semibold text-white">
        <span className="rounded bg-amber-400 px-1.5 text-[10px] font-bold text-black">AD</span>
        {ad.advertiser || ad.title} · {left}s
      </div>
      <div className="absolute bottom-6 right-4 flex items-center gap-2">
        <button type="button" aria-label={muted ? 'Unmute ad' : 'Mute ad'} onClick={() => { const v = videoRef.current; v.muted = !v.muted; setMuted(v.muted); }}
          className="rounded-full bg-black/70 p-2 text-white hover:bg-black/90">
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        {clickUrl && (
          <a href={clickUrl} target="_blank" rel="noopener noreferrer sponsored" onClick={() => trackAd(ad.id, 'click')}
            className="inline-flex items-center gap-1.5 rounded-md bg-white/90 px-3 py-2 text-sm font-semibold text-black hover:bg-white">
            Visit <ExternalLink size={14} />
          </a>
        )}
        <button type="button" onClick={finish} disabled={skipIn > 0}
          className="inline-flex items-center gap-1.5 rounded-md bg-black/80 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/30 enabled:hover:bg-black disabled:opacity-80">
          {skipIn > 0 ? `Skip in ${skipIn}` : <>Skip Ad <SkipForward size={14} /></>}
        </button>
      </div>
    </div>
  );
}
