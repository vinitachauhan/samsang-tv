import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clapperboard, ExternalLink, X } from 'lucide-react';
import { trailerSearchUrl, youTubeEmbed, youTubeId } from '../utils/youtube';

const btn = 'inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition';

// "Watch Trailer": plays the official YouTube trailer in a dialog when the title has one,
// otherwise opens a YouTube search for it in a new tab.
export function TrailerButton({ item }) {
  const id = youTubeId(item.trailerUrl);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!id) {
    return (
      <a href={trailerSearchUrl(item)} target="_blank" rel="noopener noreferrer" className={`${btn} bg-white/10 text-white hover:bg-white/20`}>
        <Clapperboard size={18} /> Find Trailer <ExternalLink size={14} className="opacity-70" />
      </a>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${btn} bg-white/10 text-white hover:bg-white/20`}>
        <Clapperboard size={18} /> Watch Trailer
      </button>
      {open && createPortal(
        <div role="dialog" aria-modal="true" aria-label={`${item.title} trailer`} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4" onClick={() => setOpen(false)}>
          <div className="relative w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close trailer" className="absolute -top-11 right-0 rounded-full bg-white/10 p-2 text-white hover:bg-white/20">
              <X size={20} />
            </button>
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black shadow-2xl">
              <iframe
                src={youTubeEmbed(id)}
                title={`${item.title} - official trailer`}
                className="h-full w-full"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            <p className="mt-2 text-center text-xs text-slate-400">Official trailer, played from YouTube.</p>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

// "Watch on …": link to the official service where the full title streams legally.
export function WatchOnButton({ item }) {
  if (!item.watchOn?.url) return null;
  return (
    <a href={item.watchOn.url} target="_blank" rel="noopener noreferrer" className={`${btn} border border-white/20 text-white hover:bg-white/10`}>
      Watch full {item.type === 'movie' ? 'movie' : 'episodes'} on {item.watchOn.label || 'the official site'} <ExternalLink size={14} className="opacity-70" />
    </a>
  );
}
