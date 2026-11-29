export const TYPE_LABEL = { movie: 'Movie', tv: 'TV Show', 'web-series': 'Web Series' };

export function formatDuration(min) {
  if (!min) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

export const seasonCount = (item) => item.seasons?.length ?? item.seasonsCount ?? 0;
export const episodeCount = (item) => item.seasons?.reduce((n, s) => n + s.episodes.length, 0) ?? item.episodesCount ?? 0;

// "2008 · 10m" or "2013 · 1 Season"
export function metaLine(item) {
  const parts = [item.year];
  if (item.type === 'movie') parts.push(formatDuration(item.duration));
  else if (seasonCount(item)) {
    const n = seasonCount(item);
    parts.push(`${n} Season${n > 1 ? 's' : ''}`);
  }
  return parts.filter(Boolean).join(' · ');
}

export const episodeCode = (s, e) => `S${s} E${e}`;
