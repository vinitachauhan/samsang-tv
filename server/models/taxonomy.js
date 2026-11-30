import mongoose from 'mongoose';

export const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 80);

// ---------------------------------------------------------------- Genre
const genreSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40, unique: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
genreSchema.pre('validate', function setSlug(next) {
  if (!this.slug && this.name) this.slug = slugify(this.name);
  next();
});
export const Genre = mongoose.model('Genre', genreSchema);

// ---------------------------------------------------------------- Language
const languageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40, unique: true },
    code: { type: String, required: true, unique: true, lowercase: true, maxlength: 40 }, // url-safe id, e.g. "hindi"
    nativeName: { type: String, trim: true, maxlength: 40 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
languageSchema.pre('validate', function setCode(next) {
  if (!this.code && this.name) this.code = slugify(this.name);
  next();
});
export const Language = mongoose.model('Language', languageSchema);

// ---------------------------------------------------------------- Category
// A named filter for one section (e.g. Movies → "Hollywood", TV → "Old Serials").
export const SECTIONS = ['movie', 'tv', 'web-series', 'kids'];
const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 50 },
    slug: { type: String, required: true, lowercase: true },
    section: { type: String, enum: SECTIONS, required: true },
    filter: {
      industry: { type: String, maxlength: 40 },
      channel: { type: String, maxlength: 60 },
      genres: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Genre' }],
      languages: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Language' }],
      yearFrom: Number,
      yearTo: Number,
    },
    sort: { type: String, enum: ['trending', 'newest', 'year-desc', 'year-asc', 'title', null], default: null },
    order: { type: Number, default: 0 },
    row: { type: Boolean, default: false }, // also shown as a row on the section page
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
categorySchema.index({ section: 1, slug: 1 }, { unique: true });
categorySchema.index({ section: 1, order: 1 });
categorySchema.pre('validate', function setSlug(next) {
  if (!this.slug && this.name) this.slug = slugify(this.name);
  next();
});
export const Category = mongoose.model('Category', categorySchema);
