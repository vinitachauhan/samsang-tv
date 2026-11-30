// YouTube helpers for official trailers.

// Video id from a youtube.com / youtu.be / youtube-nocookie.com link, or null.
export function youTubeId(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1);
    else if (['youtube.com', 'youtube-nocookie.com'].includes(host)) {
      id = u.searchParams.get('v') || u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || null;
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

// Privacy-enhanced embed (no cookies until the viewer presses play)
export const youTubeEmbed = (id) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`;

// When no trailer link is saved: YouTube search for the official trailer
export const trailerSearchUrl = (item) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.title} ${item.type === 'movie' ? item.year ?? '' : ''} official trailer`.replace(/\s+/g, ' ').trim())}`;
