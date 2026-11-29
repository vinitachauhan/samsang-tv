import { memo, useState } from 'react';
import { mediaUrl } from '../utils/media';

// Uploads saved by the admin panel get WebP copies at 480 / 960 / 1600 px
// (/uploads/content/<kind>/<name>.<ext> → <name>-480.webp …). Build a srcset from them so
// phones download a small file; older uploads without copies fall back to the original.
const UPLOAD_RE = /^(\/uploads\/content\/(?:poster|banner|thumbnail)\/[\w-]+)\.(?:jpe?g|png|webp)$/i;
const SIZES = {
  landscape: '(min-width: 1536px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 90vw',
  portrait: '(min-width: 640px) 160px, 128px',
  hero: '(min-width: 768px) 50vw, 100vw',
};

function Poster({ item, variant = 'landscape', className = '' }) {
  const [noSrcSet, setNoSrcSet] = useState(false);
  const [from, to] = item.palette ?? ['#1d6ff2', '#0b1222'];
  const ratio = variant === 'portrait' ? 'aspect-[2/3]' : 'aspect-video';

  if (item.image) {
    const m = !noSrcSet && UPLOAD_RE.exec(item.image);
    const srcSet = m ? [480, 960, 1600].map((w) => `${mediaUrl(`${m[1]}-${w}.webp`)} ${w}w`).join(', ') : undefined;
    return (
      <img
        src={mediaUrl(item.image)}
        srcSet={srcSet}
        sizes={srcSet ? SIZES[variant] ?? SIZES.landscape : undefined}
        alt={item.title}
        loading="lazy"
        decoding="async"
        onError={() => srcSet && setNoSrcSet(true)}
        className={`${ratio} w-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={item.title}
      className={`${ratio} relative w-full overflow-hidden ${className}`}
      style={{ background: `radial-gradient(circle at 75% 20%, ${from}, transparent 65%), linear-gradient(160deg, ${from} 0%, ${to} 75%)` }}
    >
      <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.04)_0_2px,transparent_2px_14px)]" />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-10">
        <p className="line-clamp-2 font-display text-base font-bold leading-tight text-white drop-shadow sm:text-lg">{item.title}</p>
      </div>
    </div>
  );
}

export default memo(Poster);
