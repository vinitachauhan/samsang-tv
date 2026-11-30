import { z } from 'zod';
import { AGE_RATINGS, INDUSTRIES } from '../models/content.js';
import { SECTIONS } from '../models/taxonomy.js';
import { isHttpsUrl, isSafeAppPath } from '../utils/safeLink.js';

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{0,99}$/, 'Slugs may only contain a-z, 0-9 and -');
// https URLs, or paths served by this API (/uploads/..., /media/...)
const url = z.string().trim().max(1000).refine((v) => v === '' || isHttpsUrl(v) || (/^\/(uploads|media)\//.test(v) && isSafeAppPath(v)), 'An https:// URL is required');
// Official trailers must be YouTube links
const youTube = z.string().trim().max(300).refine((v) => v === '' || /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|embed\/|shorts\/)|youtu\.be\/)[\w-]{11}/.test(v), 'Use a YouTube link, e.g. https://www.youtube.com/watch?v=...');
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const year = z.coerce.number().int().min(1880).max(2100);
const age = z.enum(Object.keys(AGE_RATINGS));

const titleBase = {
  title: z.string().trim().min(1).max(200),
  slug: slug.optional(),
  description: z.string().trim().max(2000).optional(),
  year,
  ageRating: age,
  industry: z.enum(INDUSTRIES).optional(),
  genres: z.array(z.string().trim().min(1).max(60)).max(10).optional(), // names or slugs
  languages: z.array(z.string().trim().min(1).max(60)).max(10).optional(), // names or codes
  director: z.string().trim().max(200).optional(),
  cast: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  license: z.string().trim().min(2, 'A licence is required').max(200),
  image: url.optional(),
  banner: url.optional(),
  palette: z.array(hex).length(2).optional(),
  featured: z.boolean().optional(),
  kids: z.boolean().optional(),
  kidsCategory: slug.nullable().optional(),
  trendingScore: z.coerce.number().min(0).max(1000).optional(),
  status: z.enum(['draft', 'pending', 'published']).optional(),
  unlisted: z.boolean().optional(),
  trailerUrl: youTube.optional(),
  watchOn: z.object({ label: z.string().trim().max(40), url }).partial().optional(),
};

export const movieSchema = z.object({
  ...titleBase,
  durationMin: z.coerce.number().int().min(1).max(600),
  videoKey: slug.nullable().optional(),
  videoUrl: url.nullable().optional(),
  offline: z.boolean().optional(),
  downloadUrl: url.nullable().optional(),
}).refine((m) => !m.offline || m.downloadUrl, { message: 'A downloadUrl is required when offline viewing is allowed', path: ['downloadUrl'] });

export const showSchema = z.object(titleBase);

// PUT: every field optional
export const movieUpdateSchema = z.object({
  ...Object.fromEntries(Object.entries(titleBase).map(([k, v]) => [k, v.optional()])),
  durationMin: z.coerce.number().int().min(1).max(600).optional(),
  videoKey: slug.nullable().optional(),
  videoUrl: url.nullable().optional(),
  offline: z.boolean().optional(),
  downloadUrl: url.nullable().optional(),
});
export const showUpdateSchema = z.object(Object.fromEntries(Object.entries(titleBase).map(([k, v]) => [k, v.optional()])));

export const seasonSchema = z.object({
  number: z.coerce.number().int().min(1).max(100),
  title: z.string().trim().max(120).optional(),
  year: year.optional(),
});
export const seasonUpdateSchema = seasonSchema.partial();

export const episodeSchema = z.object({
  number: z.coerce.number().int().min(1).max(1000),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  durationMin: z.coerce.number().int().min(1).max(600),
  year: year.optional(),
  ageRating: age.optional(), // defaults to the show's rating
  advisory: z.boolean().optional(),
  thumbnail: url.optional(),
  videoKey: slug.nullable().optional(),
  videoUrl: url.nullable().optional(),
});
export const episodeUpdateSchema = episodeSchema.partial();

export const genreSchema = z.object({ name: z.string().trim().min(1).max(40), isActive: z.boolean().optional() });
export const languageSchema = z.object({ name: z.string().trim().min(1).max(40), nativeName: z.string().trim().max(40).optional(), isActive: z.boolean().optional() });
export const categorySchema = z.object({
  name: z.string().trim().min(1).max(50),
  slug: slug.optional(),
  section: z.enum(SECTIONS),
  filter: z.object({
    industry: z.enum(INDUSTRIES).optional(),
    genres: z.array(z.string()).optional(),
    languages: z.array(z.string()).optional(),
    yearFrom: year.optional(),
    yearTo: year.optional(),
  }).optional(),
  sort: z.enum(['trending', 'newest', 'year-desc', 'year-asc', 'title']).nullable().optional(),
  order: z.coerce.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional(),
});
export const categoryUpdateSchema = categorySchema.partial();

export const liveChannelSchema = z.object({
  slug: slug.optional(),
  name: z.string().trim().min(1).max(80),
  category: z.string().trim().max(40).optional(),
  language: z.string().trim().max(40).optional(),
  ageRating: age.optional(),
  description: z.string().trim().max(1000).optional(),
  streamUrl: url.refine((v) => v !== '', 'A stream URL is required'),
  license: z.string().trim().min(2).max(200),
  palette: z.array(hex).length(2).optional(),
  order: z.coerce.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional(),
});
export const liveChannelUpdateSchema = liveChannelSchema.partial();

export const listQuerySchema = z.object({
  category: z.string().max(60).optional(),
  genre: z.string().max(60).optional(),
  language: z.string().max(60).optional(),
  year: z.string().regex(/^\d{4}(-\d{4})?$/).optional(),
  sort: z.enum(['trending', 'newest', 'year-desc', 'year-asc', 'title']).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['draft', 'pending', 'published']).optional(),
  admin: z.enum(['1']).optional(),
  q: z.string().max(60).optional(),
  maxAge: z.coerce.number().optional(),
});
