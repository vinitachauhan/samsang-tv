import { config } from '../config/env.js';
import { CATALOG as BASE_CATALOG } from './data/catalog.js';
import { LIVE_CHANNELS } from './data/liveChannels.js';
import { CATEGORY_SEED, GENRE_SEED, LANGUAGE_SEED } from './data/categories.js';
import { Category, Genre, Language, slugify } from '../models/taxonomy.js';
import { ensureDailyEpisodes } from '../services/dailyEpisodes.service.js';
import { Episode, LiveChannel, Movie, Season, SHOW_MODEL_NAME, TITLE_MODELS, minAgeOf } from '../models/content.js';

// Optional git-ignored extras (server/seed/data/catalog.local.js) for local demos only.
// Loaded only with the local dev database (no MONGODB_URI): never into Atlas / production,
// and never by the test suite, which relies on the fixed base catalogue.
let local = {};
if (config.NODE_ENV !== 'test' && !config.MONGODB_URI) {
  try {
    local = await import('./data/catalog.local.js');
  } catch (err) {
    if (err.code !== 'ERR_MODULE_NOT_FOUND' || !String(err.message).includes('catalog.local')) throw err;
  }
}
const CATALOG = [...BASE_CATALOG, ...(local.CATALOG ?? [])];
const CATEGORIES = Object.fromEntries(Object.entries(CATEGORY_SEED).map(([k, v]) => [k, [...(local.CATEGORIES?.[k] ?? []), ...v]]));

// Idempotent: upserts by slug, so it can run on every deploy without duplicating data.
// Existing titles keep admin edits unless `force` is true.
export async function seedContent({ force = false, log = console.log } = {}) {
  // Genres & languages (also any that appear in the catalog)
  const genreNames = new Set([...GENRE_SEED, ...CATALOG.flatMap((t) => t.genres)]);
  const langNames = new Map(LANGUAGE_SEED);
  CATALOG.flatMap((t) => t.languages).forEach((l) => !langNames.has(l) && langNames.set(l, l));

  for (const name of genreNames) {
    await Genre.updateOne({ slug: slugify(name) }, { $setOnInsert: { name, slug: slugify(name) } }, { upsert: true });
  }
  for (const [name, nativeName] of langNames) {
    await Language.updateOne({ code: slugify(name) }, { $setOnInsert: { name, code: slugify(name), nativeName } }, { upsert: true });
  }
  const genreId = new Map((await Genre.find().lean()).map((g) => [g.name, g._id]));
  const langId = new Map((await Language.find().lean()).map((l) => [l.name, l._id]));

  // Categories
  for (const [section, list] of Object.entries(CATEGORIES)) {
    for (const [i, c] of list.entries()) {
      const slug = c.slug ?? slugify(c.name);
      const filter = {
        industry: c.filter?.industry,
        channel: c.filter?.channel,
        genres: (c.filter?.genres ?? []).map((n) => genreId.get(n)).filter(Boolean),
        languages: (c.filter?.languages ?? []).map((n) => langId.get(n)).filter(Boolean),
        yearFrom: c.filter?.yearFrom,
        yearTo: c.filter?.yearTo,
      };
      await Category.updateOne({ section, slug }, { $setOnInsert: { name: c.name, slug, section, filter, sort: c.sort ?? null, order: i, row: !!c.row } }, { upsert: true });
    }
  }

  // Titles
  let created = 0;
  for (const t of CATALOG) {
    const Model = TITLE_MODELS[t.type];
    const exists = await Model.exists({ slug: t.id });
    if (exists && !force) continue;
    const doc = {
      slug: t.id,
      title: t.title,
      description: t.description,
      year: t.year,
      ageRating: t.age,
      industry: t.industry,
      genres: t.genres.map((n) => genreId.get(n)),
      languages: t.languages.map((n) => langId.get(n)),
      director: t.director ?? '',
      cast: t.cast ?? [],
      license: t.license,
      palette: t.palette,
      image: t.image ?? '',
      banner: t.banner ?? '',
      channel: t.channel ?? '',
      spotlight: t.spotlight ?? '',
      trailerUrl: t.trailerUrl ?? '',
      watchOn: t.watchOn ?? { label: '', url: '' },
      tags: t.tags ?? [],
      ...(t.type !== 'movie' && { daily: t.daily ?? { from: null } }),
      featured: !!t.featured,
      kids: !!t.kids,
      kidsCategory: t.kidsCategory ? slugify(t.kidsCategory) : null,
      trendingScore: t.trending ?? 0,
      status: 'published',
      publishedAt: new Date(t.addedAt),
      unlisted: !!t.unlisted,
    };
    if (t.type === 'movie') {
      Object.assign(doc, { durationMin: t.duration, videoKey: t.videoKey ?? null, videoUrl: t.videoUrl ?? null, offline: !!t.offline, downloadUrl: t.downloadUrl ?? null });
    }
    const saved = await Model.findOneAndUpdate({ slug: t.id }, doc, { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true });
    // pre('validate') hooks don't run on findOneAndUpdate, so derive minAge here too
    await Model.updateOne({ _id: saved._id }, { minAge: minAgeOf(t.age) });
    created += 1;

    if (t.seasons) {
      const showModel = SHOW_MODEL_NAME[t.type];
      await Episode.deleteMany({ show: saved._id });
      await Season.deleteMany({ show: saved._id });
      for (const s of t.seasons) {
        const season = await Season.create({ show: saved._id, showModel, number: s.number, title: s.title ?? '', year: s.year });
        await Episode.insertMany(s.episodes.map((e) => ({
          show: saved._id, showModel, season: season._id, seasonNumber: s.number, number: e.number,
          title: e.title, description: e.description, durationMin: e.duration, year: e.year ?? s.year,
          ageRating: e.age ?? t.age, minAge: minAgeOf(e.age ?? t.age), advisory: !!e.advisory, airDate: e.airDate ?? null,
          videoKey: e.videoKey ?? null, videoUrl: e.videoUrl ?? null,
        })));
      }
    }
  }

  await ensureDailyEpisodes({ log });

  // Live channels
  for (const [i, c] of LIVE_CHANNELS.entries()) {
    const exists = await LiveChannel.exists({ slug: c.id });
    if (exists && !force) continue;
    const ch = await LiveChannel.findOneAndUpdate(
      { slug: c.id },
      { slug: c.id, name: c.name, category: c.category, language: c.language, ageRating: c.age, description: c.description, streamUrl: c.streamUrl, license: c.license, palette: c.palette, order: i },
      { upsert: true, new: true },
    );
    await LiveChannel.updateOne({ _id: ch._id }, { minAge: minAgeOf(c.age) });
  }

  log(`[seed] Content ready: ${created} title(s) written, ${await Movie.countDocuments()} movies, `
    + `${await TITLE_MODELS.tv.countDocuments()} TV shows, ${await Episode.countDocuments()} episodes, ${await Category.countDocuments()} categories`);
}

export async function seedIfEmpty() {
  if (await Movie.estimatedDocumentCount()) return;
  await seedContent();
}
