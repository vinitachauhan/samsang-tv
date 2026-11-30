// Watch page URLs: /watch/<id> for a movie, /watch/<id>/season-<s>/episode-<e> for an episode.
export const watchPath = (id, season, episode) => (season && episode ? `/watch/${id}/season-${season}/episode-${episode}` : `/watch/${id}`);

// Season / episode from /watch/:id/:season/:episode, or from the older /watch/:id?s=&e= form
// (still used by saved notifications and bookmarks).
export function parseWatchParams(params, search) {
  if (params.season || params.episode) {
    const s = /^season-(\d+)$/.exec(params.season ?? '')?.[1];
    const e = /^episode-(\d+)$/.exec(params.episode ?? '')?.[1];
    return { s: Number(s) || 0, e: Number(e) || 0, valid: Boolean(s && e) };
  }
  return { s: Number(search.get('s')) || 0, e: Number(search.get('e')) || 0, valid: true };
}
