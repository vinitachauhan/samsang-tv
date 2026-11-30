import { api } from './api';
import { ageOf } from '../data/taxonomy';
import { readJSON, KEYS } from '../utils/storage';
import { getAllProgress } from '../utils/progressStore';
import { watchPath } from '../utils/paths';

// All catalog data now comes from the REST API (MongoDB). The server applies the active
// profile's parental controls (X-Profile-Id header), so lists never contain blocked titles.

const data = (r) => r.data.data;
const TYPE_PATH = { movie: 'movies', tv: 'tv-shows', 'web-series': 'web-series' };

export const isAllowed = (item, maxAge = 18) => ageOf(item.age) <= maxAge;

// Returns the title, `null` if it doesn't exist, or `{ restricted: true }` if blocked for this profile.
export async function getTitle(id) {
  try {
    return data(await api.get(`/titles/${encodeURIComponent(id)}`)).item;
  } catch (err) {
    if (err.response?.status === 404) return null;
    if (err.response?.data?.code === 'RESTRICTED') return { restricted: true };
    throw err;
  }
}

export async function getTitlesByIds(ids) {
  if (!ids.length) return [];
  return data(await api.get('/titles', { params: { ids: ids.slice(0, 100).join(',') } })).items;
}

export async function getSimilar(id) {
  return data(await api.get(`/titles/${encodeURIComponent(id)}/similar`)).items;
}

export function recordView(id) {
  api.post(`/titles/${encodeURIComponent(id)}/view`).catch(() => {});
}

// ---- Episodes (work on a title returned by getTitle) --------------------------------
export function getEpisode(item, s, e) {
  const season = item?.seasons?.find((x) => x.number === s);
  const episode = season?.episodes.find((x) => x.number === e);
  return episode ? { ...episode, season: s, age: episode.age ?? item.age, year: episode.year ?? season.year } : null;
}

export function episodeList(item, maxAge = 18) {
  return (item?.seasons ?? []).flatMap((season) =>
    season.episodes.map((ep) => getEpisode(item, season.number, ep.number)).filter((ep) => ageOf(ep.age) <= maxAge));
}

export function adjacentEpisodes(item, s, e, maxAge = 18) {
  const list = episodeList(item, maxAge);
  const i = list.findIndex((x) => x.season === s && x.number === e);
  return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null };
}

// ---- Progress / Continue watching ---------------------------------------------------
export const progressKey = (id, s, e) => (s ? `${id}:s${s}e${e}` : id);

export async function getContinueWatching() {
  const progress = getAllProgress();
  const latest = new Map(); // newest entry per title
  Object.entries(progress).forEach(([key, p]) => {
    const [id, epPart] = key.split(':');
    if (!(p.time > 10 && p.duration && p.time / p.duration < 0.95)) return; // started, not finished
    if (!latest.has(id) || latest.get(id).updatedAt < p.updatedAt) latest.set(id, { ...p, epPart });
  });
  const ordered = [...latest.entries()].sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 20);
  const titles = await getTitlesByIds(ordered.map(([id]) => id));
  const byId = new Map(titles.map((t) => [t.id, t]));
  return ordered
    .map(([id, p]) => {
      const t = byId.get(id);
      if (!t) return null;
      const m = p.epPart?.match(/^s(\d+)e(\d+)$/);
      return { ...t, progress: p.time / p.duration, resumePath: m ? watchPath(id, m[1], m[2]) : watchPath(id) };
    })
    .filter(Boolean);
}

// ---- Browse -------------------------------------------------------------------------
// Returns one page: { items, total, page, pages }
export async function browse({ type, category, genre, language, year, sort, page = 1, pageSize = 20 }) {
  const params = { page, limit: pageSize };
  if (category && category !== 'all') params.category = category;
  if (genre) params.genre = genre;
  if (language) params.language = language;
  if (year) params.year = year;
  if (sort && sort !== 'trending') params.sort = sort;
  return data(await api.get(`/${TYPE_PATH[type]}`, { params }));
}

// { categories: [{name, slug, sort}], genres: [{name, slug}], languages: [{name, code}], decades: [2020, ...] }
export async function getFilters(type) {
  return data(await api.get('/filters', { params: { type } }));
}

// ---- Home / Kids / Live -------------------------------------------------------------
export async function getHomeSections(watchlist = readJSON(KEYS.watchlist, [])) {
  const watched = Object.keys(getAllProgress()).map((k) => k.split(':')[0]);
  const seed = [...new Set([...watchlist, ...watched])].slice(0, 30).join(',');
  return data(await api.get('/home', { params: seed ? { seed } : {} }));
}

// { categories: [{name, slug}], items }
export async function getKidsContent() {
  return data(await api.get('/kids'));
}

export async function getLiveChannels() {
  return data(await api.get('/live-channels')).items;
}

// ---- Search -------------------------------------------------------------------------
// record=true only when the user commits a search (Enter / suggestion click), so
// half-typed words don't end up in history or "popular searches".
export async function searchCatalog(params, record = false) {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
  return data(await api.get('/search', { params: { ...clean, ...(record ? { record: 1 } : {}) } }));
}
export async function searchSuggest(q) {
  return data(await api.get('/search/suggest', { params: { q } }));
}
export async function popularSearches() {
  return data(await api.get('/search/popular')).items;
}
export async function searchHistory() {
  return data(await api.get('/search/history')).items;
}
export async function clearSearchHistory(term) {
  await api.delete('/search/history', { params: term ? { term } : {} });
}

// ---- Likes --------------------------------------------------------------------------
export async function getReaction(id) {
  return data(await api.get(`/titles/${encodeURIComponent(id)}/reaction`));
}
export async function setReaction(id, value) {
  return data(await api.put(`/titles/${encodeURIComponent(id)}/reaction`, { value }));
}
export async function getLikedTitles() {
  return data(await api.get('/reactions/liked')).items;
}

// Recently watched (incl. finished), newest first
export async function getRecentlyWatched(limit = 20) {
  const latest = new Map();
  Object.entries(getAllProgress()).forEach(([key, p]) => {
    const id = key.split(':')[0];
    if (!latest.has(id) || latest.get(id) < p.updatedAt) latest.set(id, p.updatedAt);
  });
  const ids = [...latest.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
  return getTitlesByIds(ids);
}
