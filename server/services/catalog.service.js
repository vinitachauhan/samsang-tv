import { Category, Genre, Language } from '../models/taxonomy.js';
import { Episode, LiveChannel, Season, TITLE_MODELS } from '../models/content.js';
import { istDate, istDayStart } from './dailyEpisodes.service.js';
import { cached } from '../utils/cache.js';

const TYPES = Object.keys(TITLE_MODELS); // movie, tv, web-series
const CACHE_MS = 60_000;
const INDIAN_LANGS = ['Hindi', 'Tamil', 'Telugu', 'Bengali', 'Punjabi', 'Bhojpuri', 'Marathi', 'Kannada', 'Malayalam', 'Gujarati'];

export const SORTS = {
  trending: { trendingScore: -1, _id: 1 },
  newest: { publishedAt: -1, _id: 1 },
  'year-desc': { year: -1, _id: 1 },
  'year-asc': { year: 1, _id: 1 },
  title: { title: 1, _id: 1 },
};

// Published, listed and allowed for this viewer
export const visibleFilter = (maxAge) => ({ status: 'published', unlisted: { $ne: true }, minAge: { $lte: maxAge } });

const POPULATE = [{ path: 'genres', select: 'name slug' }, { path: 'languages', select: 'name code' }];
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

// ---------------------------------------------------------------- mappers (API shape)
export function toSummary(doc, type, extra = {}) {
  return {
    id: doc.slug,
    type,
    title: doc.title,
    year: doc.year,
    duration: doc.durationMin ?? null,
    age: doc.ageRating,
    genres: (doc.genres ?? []).map((g) => g.name ?? g),
    languages: (doc.languages ?? []).map((l) => l.name ?? l),
    description: doc.description,
    director: doc.director,
    cast: doc.cast,
    license: doc.license,
    industry: doc.industry,
    palette: doc.palette,
    image: doc.image || null,
    banner: doc.banner || null,
    channel: doc.channel || null,
    spotlight: doc.spotlight || null,
    trailerUrl: doc.trailerUrl || null,
    watchOn: doc.watchOn?.url ? { label: doc.watchOn.label || '', url: doc.watchOn.url } : null,
    trending: doc.trendingScore,
    addedAt: day(doc.publishedAt ?? doc.createdAt),
    featured: doc.featured,
    kids: doc.kids,
    kidsCategory: doc.kidsCategory,
    offline: doc.offline || false,
    unlisted: doc.unlisted || false,
    daily: !!doc.daily?.from,
    ...extra,
  };
}

const toEpisode = (e) => ({
  id: e._id.toString(),
  number: e.number,
  title: e.title,
  description: e.description,
  duration: e.durationMin,
  year: e.year,
  age: e.ageRating,
  advisory: e.advisory,
  thumbnail: e.thumbnail || null,
  videoKey: e.videoKey,
  videoUrl: e.videoUrl,
  airDate: e.airDate ? istDate(e.airDate) : null,
  isNew: !!e.airDate && istDate(e.airDate) === istDate(),
});

// Season / episode counts and the first episode this viewer may watch, for a list of shows
async function showExtras(docs, maxAge) {
  if (!docs.length) return new Map();
  const ids = docs.map((d) => d._id);
  const rows = await Episode.aggregate([
    { $match: { show: { $in: ids } } },
    { $sort: { seasonNumber: 1, number: 1 } },
    {
      $group: {
        _id: '$show',
        episodes: { $sum: 1 },
        seasons: { $addToSet: '$seasonNumber' },
        allowed: { $push: { $cond: [{ $lte: ['$minAge', maxAge] }, { s: '$seasonNumber', e: '$number' }, '$$REMOVE'] } },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id.toString(), {
    seasonsCount: r.seasons.length,
    episodesCount: r.episodes,
    firstEpisode: r.allowed[0] ? { season: r.allowed[0].s, number: r.allowed[0].e } : null,
  }]));
}

async function summarize(docs, type, maxAge) {
  const extras = type === 'movie' ? new Map() : await showExtras(docs, maxAge);
  return docs.map((d) => toSummary(d, type, extras.get(d._id.toString()) ?? {}));
}

// ---------------------------------------------------------------- browse
export async function listTitles({ type, category, genre, language, year, sort = 'trending', page = 1, limit = 20, maxAge = 18, adminView = false, status, q: search }) {
  const Model = TITLE_MODELS[type];
  const q = adminView ? (status ? { status } : {}) : visibleFilter(maxAge);
  if (adminView && search) q.title = new RegExp(escapeRe(String(search).slice(0, 60)), 'i');
  let sortKey = sort;

  if (category && category !== 'all') {
    const cat = await Category.findOne({ section: type, slug: category, isActive: true }).lean();
    if (!cat) return { items: [], total: 0, page, pages: 1, category: null };
    const f = cat.filter ?? {};
    if (f.industry) q.industry = f.industry;
    if (f.channel) q.$or = [{ channel: f.channel }, { tags: f.channel }];
    if (f.genres?.length) q.genres = { $in: f.genres };
    if (f.languages?.length) q.languages = { $in: f.languages };
    if (f.yearFrom || f.yearTo) q.year = { ...(f.yearFrom && { $gte: f.yearFrom }), ...(f.yearTo && { $lte: f.yearTo }) };
    if (cat.sort) sortKey = cat.sort;
  }
  if (genre) {
    const g = await Genre.findOne({ slug: genre }).lean();
    q.genres = g ? (q.genres ? { $all: [g._id], ...q.genres } : g._id) : null;
  }
  if (language) {
    const l = await Language.findOne({ code: language }).lean();
    q.languages = l ? (q.languages ? { $all: [l._id], ...q.languages } : l._id) : null;
  }
  if (year) {
    const [from, to] = String(year).split('-').map(Number);
    if (from) q.year = { ...(q.year || {}), $gte: Math.max(from, q.year?.$gte ?? 0), $lte: Math.min(to || from, q.year?.$lte ?? 9999) };
  }

  const [docs, total] = await Promise.all([
    Model.find(q).sort(SORTS[sortKey] ?? SORTS.trending).skip((page - 1) * limit).limit(limit).populate(POPULATE).lean(),
    Model.countDocuments(q),
  ]);
  const items = await summarize(docs, type, maxAge);
  if (adminView) docs.forEach((d, i) => Object.assign(items[i], { _id: d._id.toString(), status: d.status, views: d.views, videoKey: d.videoKey ?? null }));
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

// Options that actually exist for a section, so dropdowns never offer empty choices
export function filterOptions(type) {
  return cached(`filters:${type}`, CACHE_MS, async () => {
    const Model = TITLE_MODELS[type];
    const q = { status: 'published', unlisted: { $ne: true } };
    const [genreIds, langIds, years] = await Promise.all([Model.distinct('genres', q), Model.distinct('languages', q), Model.distinct('year', q)]);
    const [genres, languages] = await Promise.all([
      Genre.find({ _id: { $in: genreIds } }).sort({ name: 1 }).select('name slug -_id').lean(),
      Language.find({ _id: { $in: langIds } }).sort({ name: 1 }).select('name code -_id').lean(),
    ]);
    const decades = [...new Set(years.map((y) => Math.floor(y / 10) * 10))].sort((a, b) => b - a);
    return { genres, languages, decades };
  });
}

export function listCategories(section) {
  return cached(`cats:${section}`, CACHE_MS, () => Category.find({ section, isActive: true }).sort({ order: 1, name: 1 }).select('name slug sort row -_id').lean());
}

// ---------------------------------------------------------------- single title
export async function findTitleDoc(slug) {
  for (const type of TYPES) {
    const doc = await TITLE_MODELS[type].findOne({ slug, status: 'published' }).populate(POPULATE).lean();
    if (doc) return { doc, type };
  }
  return null;
}

export async function getTitleDetail(slug, maxAge) {
  const found = await findTitleDoc(slug);
  if (!found) return null;
  const { doc, type } = found;
  if (doc.minAge > maxAge) return { restricted: true };

  if (type === 'movie') {
    return { item: toSummary(doc, type, { videoKey: doc.videoKey, videoUrl: doc.videoUrl, downloadUrl: doc.offline ? doc.downloadUrl : null }) };
  }
  const [seasons, episodes] = await Promise.all([
    Season.find({ show: doc._id }).sort({ number: 1 }).lean(),
    Episode.find({ show: doc._id }).sort({ seasonNumber: 1, number: 1 }).lean(),
  ]);
  const extras = (await showExtras([doc], maxAge)).get(doc._id.toString()) ?? {};
  return {
    item: toSummary(doc, type, {
      ...extras,
      seasons: seasons.map((s) => ({
        number: s.number,
        title: s.title,
        year: s.year,
        episodes: episodes.filter((e) => e.seasonNumber === s.number).map(toEpisode),
      })),
    }),
  };
}

export async function getTitlesBySlugs(slugs, maxAge) {
  const wanted = [...new Set(slugs)].slice(0, 100);
  const found = [];
  for (const type of TYPES) {
    const docs = await TITLE_MODELS[type].find({ slug: { $in: wanted }, status: 'published', minAge: { $lte: maxAge } }).populate(POPULATE).lean();
    found.push(...(await summarize(docs, type, maxAge)));
  }
  const bySlug = new Map(found.map((t) => [t.id, t]));
  return wanted.map((s) => bySlug.get(s)).filter(Boolean);
}

export async function similarTitles(slug, maxAge, limit = 12) {
  const pool = await titlePool(maxAge);
  const me = pool.find((t) => t.id === slug);
  if (!me) return [];
  return pool.filter((t) => t.id !== slug && t.genres.some((g) => me.genres.includes(g))).slice(0, limit);
}

// ---------------------------------------------------------------- home
// All visible titles for a maturity level (small catalog → computed in memory, cached).
function titlePool(maxAge) {
  return cached(`pool:${maxAge}`, CACHE_MS, async () => {
    const all = [];
    for (const type of TYPES) {
      const docs = await TITLE_MODELS[type].find(visibleFilter(maxAge)).sort(SORTS.trending).limit(1000).populate(POPULATE).lean();
      all.push(...(await summarize(docs, type, maxAge)));
    }
    return all.sort((a, b) => b.trending - a.trending);
  });
}

function recommended(pool, seedSlugs) {
  const seeds = pool.filter((t) => seedSlugs.includes(t.id));
  if (!seeds.length) return pool.slice(5, 17);
  const weight = {};
  seeds.forEach((s) => s.genres.forEach((g) => { weight[g] = (weight[g] || 0) + 1; }));
  return pool
    .filter((t) => !seedSlugs.includes(t.id))
    .map((t) => ({ t, score: t.genres.reduce((n, g) => n + (weight[g] || 0), 0) + t.trending / 100 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((x) => x.t);
}

// Today's episodes of daily serials, one card per show (opens the episode directly)
async function todaysEpisodes(pool, maxAge) {
  const start = istDayStart();
  const eps = await Episode.find({ airDate: { $gte: start, $lt: new Date(start.getTime() + 86_400_000) }, minAge: { $lte: maxAge } })
    .select('show seasonNumber number').lean();
  if (!eps.length) return [];
  const ids = eps.map((e) => e.show);
  const shows = (await Promise.all(['tv', 'web-series'].map((t) => TITLE_MODELS[t].find({ _id: { $in: ids } }).select('slug').lean()))).flat();
  const slugOf = new Map(shows.map((s) => [s._id.toString(), s.slug]));
  const bySlug = new Map(pool.map((t) => [t.id, t]));
  return eps
    .map((e) => {
      const t = bySlug.get(slugOf.get(e.show.toString()));
      return t && { ...t, resumePath: `/watch/${t.id}/season-${e.seasonNumber}/episode-${e.number}`, subtitle: `Episode ${e.number} · Today`, badge: 'NEW EPISODE' };
    })
    .filter(Boolean)
    .sort((a, b) => b.trending - a.trending);
}

export async function homeSections(maxAge, seedSlugs = []) {
  const pool = await titlePool(maxAge);
  const today = await todaysEpisodes(pool, maxAge);
  const byAdded = (a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? '');
  const genreRow = (g) => ({ key: `genre-${g.toLowerCase()}`, title: `${g} Picks`, items: pool.filter((t) => t.genres.includes(g)) });

  return {
    hero: [...pool.filter((t) => t.spotlight), ...pool.filter((t) => t.featured && !t.spotlight)],
    top10: pool.slice(0, 10),
    today: { title: "Today's New Episodes", items: today },
    rows: [
      { key: 'trending', title: 'Trending Movies', items: pool.filter((t) => t.type === 'movie').slice(0, 12), link: '/movies' },
      { key: 'tv', title: 'Popular TV Serials', items: pool.filter((t) => t.type === 'tv'), link: '/tv-shows' },
      { key: 'web-series', title: 'Latest Web Series', link: '/web-series', items: pool.filter((t) => t.type === 'web-series').sort(byAdded), empty: 'Web series are coming soon.' },
      { key: 'recommended', title: 'Recommended For You', items: recommended(pool, seedSlugs) },
      { key: 'recent', title: 'Recently Added', items: [...pool].sort(byAdded).slice(0, 12) },
      { key: 'india', title: 'Popular in India', items: pool.filter((t) => t.languages.some((l) => INDIAN_LANGS.includes(l))), empty: 'Licensed content in Indian languages is coming soon.' },
      { key: 'kids', title: 'Kids Special', items: pool.filter((t) => t.kids), link: '/kids' },
      genreRow('Action'),
      genreRow('Comedy'),
      genreRow('Horror'),
      genreRow('Animation'),
    ],
  };
}

// ---------------------------------------------------------------- kids & live
export async function kidsContent(maxAge) {
  const limit = Math.min(maxAge, 12);
  const [pool, categories] = await Promise.all([titlePool(limit), listCategories('kids')]);
  return { categories, items: pool.filter((t) => t.kids) };
}

export function liveChannels(maxAge) {
  return cached(`live:${maxAge}`, CACHE_MS, async () => (await LiveChannel.find({ isActive: true, minAge: { $lte: maxAge } }).sort({ order: 1 }).lean()).map((c) => ({
    id: c.slug, name: c.name, category: c.category, language: c.language, age: c.ageRating,
    description: c.description, streamUrl: c.streamUrl, license: c.license, palette: c.palette,
  })));
}
