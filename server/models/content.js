import mongoose from 'mongoose';
import { slugify } from './taxonomy.js';

const { ObjectId } = mongoose.Schema.Types;

// Age ratings (Indian CBFC style) and the minimum viewer age each one needs.
export const AGE_RATINGS = { U: 0, 'U/A 7+': 7, 'U/A 13+': 13, 'U/A 16+': 16, A: 18 };
export const minAgeOf = (rating) => AGE_RATINGS[rating] ?? 18;
export const INDUSTRIES = ['Bollywood', 'Hollywood', 'Tollywood', 'Kollywood', 'Mollywood', 'Sandalwood', 'Bhojpuri', 'Punjabi', 'Bengali', 'Marathi', 'International'];

const hex = { type: String, match: /^#[0-9a-fA-F]{6}$/ };

// Fields shared by Movies, TV Shows and Web Series
const titleFields = {
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9][a-z0-9-]{0,99}$/ },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  year: { type: Number, min: 1880, max: 2100, required: true },
  ageRating: { type: String, enum: Object.keys(AGE_RATINGS), default: 'U/A 13+' },
  minAge: { type: Number, default: 13, index: true },
  industry: { type: String, enum: INDUSTRIES, default: 'International' },
  genres: [{ type: ObjectId, ref: 'Genre', index: true }],
  languages: [{ type: ObjectId, ref: 'Language', index: true }],
  director: { type: String, trim: true, maxlength: 200, default: '' },
  cast: [{ type: String, trim: true, maxlength: 100 }],
  license: { type: String, trim: true, maxlength: 200, required: true }, // every title must state its licence
  image: { type: String, default: '' }, // poster / thumbnail URL (Phase 7 uploads)
  banner: { type: String, default: '' },
  channel: { type: String, trim: true, maxlength: 60, default: '' }, // channel / collection label, used by category filters
  tags: [{ type: String, trim: true, maxlength: 60 }], // extra collection labels (a title can be in several)
  trailerUrl: { type: String, trim: true, maxlength: 300, default: '' }, // official trailer on YouTube
  watchOn: { // official service where the full title streams (shown as a link, nothing is re-hosted)
    label: { type: String, trim: true, maxlength: 40, default: '' },
    url: { type: String, trim: true, maxlength: 500, default: '' },
  },
  spotlight: { type: String, trim: true, maxlength: 40, default: '' }, // e.g. "Special Movie": shown first in the home banner with this label
  palette: { type: [hex], default: ['#1d6ff2', '#0b1222'] }, // generated artwork colours when no image
  featured: { type: Boolean, default: false, index: true },
  kids: { type: Boolean, default: false, index: true },
  kidsCategory: { type: String, default: null }, // slug of a "kids" Category
  trendingScore: { type: Number, default: 0, index: true },
  views: { type: Number, default: 0 },
  status: { type: String, enum: ['draft', 'pending', 'published'], default: 'draft', index: true },
  review: { // content approval trail
    submittedBy: { type: ObjectId, ref: 'User' },
    submittedAt: Date,
    decidedBy: { type: ObjectId, ref: 'User' },
    decidedAt: Date,
    note: { type: String, maxlength: 500 },
  },
  publishedAt: { type: Date, index: true },
  unlisted: { type: Boolean, default: false }, // playable by link, hidden from lists
  createdBy: { type: ObjectId, ref: 'User' },
};

function withTitleHooks(schema) {
  schema.pre('validate', function derive(next) {
    if (!this.slug && this.title) this.slug = slugify(this.title);
    this.minAge = minAgeOf(this.ageRating);
    if (this.status === 'published' && !this.publishedAt) this.publishedAt = new Date();
    next();
  });
  schema.index({ status: 1, unlisted: 1, minAge: 1, trendingScore: -1 });
  schema.index({ title: 'text', description: 'text', cast: 'text', director: 'text' }, { weights: { title: 10, cast: 4, director: 3, description: 1 } });
  return schema;
}

// ---------------------------------------------------------------- Movie
const movieSchema = withTitleHooks(new mongoose.Schema({
  ...titleFields,
  durationMin: { type: Number, min: 1, max: 600, required: true },
  videoKey: { type: String, lowercase: true, default: null }, // processed video (Video.key)
  videoUrl: { type: String, default: null }, // or an external licensed HLS / MP4 URL
  offline: { type: Boolean, default: false }, // licence allows download
  downloadUrl: { type: String, default: null },
}, { timestamps: true }));
export const Movie = mongoose.model('Movie', movieSchema);

// ---------------------------------------------------------------- TV Shows & Web Series
// Same structure, separate collections (as in the spec).
const showFields = {
  ...titleFields,
  // Daily serial: one new episode per day in the latest season (services/dailyEpisodes.service.js)
  daily: {
    from: { type: Date, default: null }, // air date of episode 1
    durationMin: { type: Number, min: 1, max: 600, default: 20 },
    videoKey: { type: String, lowercase: true, default: null },
    videoUrl: { type: String, default: null },
  },
};
export const TVShow = mongoose.model('TVShow', withTitleHooks(new mongoose.Schema(showFields, { timestamps: true })));
export const WebSeries = mongoose.model('WebSeries', withTitleHooks(new mongoose.Schema(showFields, { timestamps: true })));

// ---------------------------------------------------------------- Season
const seasonSchema = new mongoose.Schema({
  show: { type: ObjectId, required: true, refPath: 'showModel' },
  showModel: { type: String, required: true, enum: ['TVShow', 'WebSeries'] },
  number: { type: Number, required: true, min: 1, max: 100 },
  title: { type: String, trim: true, maxlength: 120, default: '' },
  year: { type: Number, min: 1880, max: 2100 },
}, { timestamps: true });
seasonSchema.index({ show: 1, number: 1 }, { unique: true });
export const Season = mongoose.model('Season', seasonSchema);

// ---------------------------------------------------------------- Episode
const episodeSchema = new mongoose.Schema({
  show: { type: ObjectId, required: true, refPath: 'showModel', index: true },
  showModel: { type: String, required: true, enum: ['TVShow', 'WebSeries'] },
  season: { type: ObjectId, ref: 'Season', required: true },
  seasonNumber: { type: Number, required: true, min: 1 },
  number: { type: Number, required: true, min: 1, max: 1000 },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  durationMin: { type: Number, min: 1, max: 600, required: true },
  year: Number,
  ageRating: { type: String, enum: Object.keys(AGE_RATINGS), required: true },
  minAge: { type: Number, default: 13 },
  advisory: { type: Boolean, default: false }, // contains dated / sensitive content
  airDate: { type: Date, default: null, index: true }, // daily serials
  thumbnail: { type: String, default: '' },
  videoKey: { type: String, lowercase: true, default: null },
  videoUrl: { type: String, default: null },
  views: { type: Number, default: 0 },
}, { timestamps: true });
episodeSchema.index({ season: 1, number: 1 }, { unique: true });
episodeSchema.index({ show: 1, seasonNumber: 1, number: 1 });
episodeSchema.pre('validate', function derive(next) {
  this.minAge = minAgeOf(this.ageRating);
  next();
});
export const Episode = mongoose.model('Episode', episodeSchema);

// ---------------------------------------------------------------- Live channel
const liveChannelSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, lowercase: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  category: { type: String, trim: true, maxlength: 40, default: 'General' },
  language: { type: String, trim: true, maxlength: 40, default: 'English' },
  ageRating: { type: String, enum: Object.keys(AGE_RATINGS), default: 'U' },
  minAge: { type: Number, default: 0 },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  streamUrl: { type: String, required: true },
  license: { type: String, required: true, maxlength: 200 },
  palette: { type: [hex], default: ['#1d6ff2', '#0b1222'] },
  order: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });
liveChannelSchema.pre('validate', function derive(next) {
  this.minAge = minAgeOf(this.ageRating);
  next();
});
export const LiveChannel = mongoose.model('LiveChannel', liveChannelSchema);

// Type ↔ model helpers. Public "type" names match the frontend routes.
export const TITLE_MODELS = { movie: Movie, tv: TVShow, 'web-series': WebSeries };
export const SHOW_MODEL_NAME = { tv: 'TVShow', 'web-series': 'WebSeries' };
export const TYPE_OF_MODEL = { Movie: 'movie', TVShow: 'tv', WebSeries: 'web-series' };
