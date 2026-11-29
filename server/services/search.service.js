import { Genre, Language } from '../models/taxonomy.js';
import { Episode, TITLE_MODELS } from '../models/content.js';
import { SearchHistory, SearchTerm } from '../models/personal.js';
import { cached } from '../utils/cache.js';
import { SORTS, toSummary, visibleFilter } from './catalog.service.js';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const normalizeTerm = (q) => String(q ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().slice(0, 80);
const POPULATE = [{ path: 'genres', select: 'name slug' }, { path: 'languages', select: 'name code' }];

// Word-start match, case-insensitive: "bun" finds "Big Buck Bunny", "keat" finds "Buster Keaton".
const wordRe = (q) => new RegExp(`(^|[\\s\\-:'(])${escapeRe(q)}`, 'i');

function rank(doc, q) {
  const t = doc.title.toLowerCase();
  const s = q.toLowerCase();
  if (t === s) return 100;
  if (t.startsWith(s)) return 80;
  if (wordRe(q).test(doc.title)) return 60;
  if ((doc.cast ?? []).some((c) => wordRe(q).test(c)) || wordRe(q).test(doc.director ?? '')) return 40;
  return 20;
}

/**
 * Global search across movies, TV shows, web series, episodes, people, genres and languages.
 * Always applies the viewer's maturity limit (Kids profiles = safe search).
 * filters: { type, genre (slug), language (code), year ("1940" | "1940-1949") }
 */
export async function search(q, { maxAge = 18, type, genre, language, year, limit = 40 } = {}) {
  const term = normalizeTerm(q);
  const empty = { titles: [], episodes: [], people: [], genres: [], languages: [], total: 0 };
  if (term.length < 2 && !genre && !language && !year) return empty;

  const re = term.length >= 2 ? wordRe(term) : null;
  const base = visibleFilter(maxAge);
  const extra = {};

  // a genre / language typed as text ("horror", "tamil") also acts as a filter suggestion
  const [genreDocs, langDocs] = re
    ? await Promise.all([Genre.find({ name: re, isActive: true }).select('name slug').lean(), Language.find({ name: re, isActive: true }).select('name code').lean()])
    : [[], []];

  if (genre) {
    const g = await Genre.findOne({ slug: genre }).lean();
    extra.genres = g?._id ?? null;
  }
  if (language) {
    const l = await Language.findOne({ code: language }).lean();
    extra.languages = l?._id ?? null;
  }
  if (year) {
    const [from, to] = String(year).split('-').map(Number);
    if (from) extra.year = { $gte: from, $lte: to || from };
  }

  const textMatch = re
    ? { $or: [{ title: re }, { cast: re }, { director: re }, { genres: { $in: genreDocs.map((g) => g._id) } }, { languages: { $in: langDocs.map((l) => l._id) } }] }
    : {};
  const types = type && TITLE_MODELS[type] ? [type] : Object.keys(TITLE_MODELS);

  const titles = [];
  for (const t of types) {
    const docs = await TITLE_MODELS[t].find({ ...base, ...extra, ...textMatch }).sort(SORTS.trending).limit(limit).populate(POPULATE).lean();
    docs.forEach((d) => titles.push({ doc: d, type: t }));
  }
  titles.sort((a, b) => (re ? rank(b.doc, term) - rank(a.doc, term) : 0) || b.doc.trendingScore - a.doc.trendingScore);

  // People: cast / director names that match
  const people = new Map();
  if (re) {
    titles.forEach(({ doc }) => {
      [...(doc.cast ?? []).map((n) => [n, 'Actor']), ...(doc.director ? doc.director.split(',').map((n) => [n.trim(), 'Director']) : [])]
        .filter(([n]) => re.test(n))
        .forEach(([n, role]) => {
          const p = people.get(n) ?? { name: n, role, titles: 0 };
          p.titles += 1;
          people.set(n, p);
        });
    });
  }

  // Episodes of visible shows whose episode title matches
  let episodes = [];
  if (re && (!type || type !== 'movie')) {
    const showTypes = types.filter((t) => t !== 'movie');
    const shows = new Map();
    for (const t of showTypes) {
      (await TITLE_MODELS[t].find(base).select('slug title minAge').lean()).forEach((s) => shows.set(s._id.toString(), { ...s, type: t }));
    }
    const eps = await Episode.find({ show: { $in: [...shows.keys()] }, title: re, minAge: { $lte: maxAge } }).sort({ seasonNumber: 1, number: 1 }).limit(20).lean();
    episodes = eps.map((e) => {
      const show = shows.get(e.show.toString());
      return { showId: show.slug, showTitle: show.title, season: e.seasonNumber, number: e.number, title: e.title, duration: e.durationMin, age: e.ageRating };
    });
  }

  return {
    titles: titles.slice(0, limit).map(({ doc, type: t }) => toSummary(doc, t)),
    episodes,
    people: [...people.values()].sort((a, b) => b.titles - a.titles).slice(0, 10),
    genres: genreDocs.map((g) => ({ name: g.name, slug: g.slug })),
    languages: langDocs.map((l) => ({ name: l.name, code: l.code })),
    total: titles.length + episodes.length,
  };
}

// Small, fast payload for the live-suggestion dropdown
export async function suggest(q, maxAge) {
  const r = await search(q, { maxAge, limit: 6 });
  return {
    titles: r.titles.slice(0, 6).map((t) => ({ id: t.id, title: t.title, type: t.type, year: t.year, age: t.age, palette: t.palette, image: t.image })),
    people: r.people.slice(0, 3),
    genres: r.genres.slice(0, 2),
    episodes: r.episodes.slice(0, 2),
  };
}

export async function recordSearch(term, hits, user, profileId) {
  const t = normalizeTerm(term).toLowerCase();
  if (t.length < 2) return;
  await SearchTerm.updateOne({ term: t }, { $inc: { count: 1 }, $set: { lastSearchedAt: new Date(), hits } }, { upsert: true });
  if (user && profileId) {
    await SearchHistory.updateOne({ profile: profileId, term: normalizeTerm(term) }, { $set: { user: user._id }, $currentDate: { updatedAt: true } }, { upsert: true });
    const old = await SearchHistory.find({ profile: profileId }).sort({ updatedAt: -1 }).skip(20).select('_id').lean();
    if (old.length) await SearchHistory.deleteMany({ _id: { $in: old.map((o) => o._id) } });
  }
}

// Only terms that actually returned results are shown as "popular"
export const popularSearches = () => cached('popular-searches', 5 * 60_000, async () => (
  await SearchTerm.find({ hits: { $gt: 0 }, count: { $gte: 1 } }).sort({ count: -1 }).limit(10).select('term -_id').lean()
).map((t) => t.term));
