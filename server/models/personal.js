import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// ---------------------------------------------------------------- Watchlist (per profile)
const watchlistSchema = new mongoose.Schema({
  user: { type: ObjectId, ref: 'User', required: true, index: true },
  profile: { type: ObjectId, ref: 'Profile', required: true },
  contentId: { type: String, required: true, maxlength: 100 }, // title slug
  addedAt: { type: Date, default: Date.now },
});
watchlistSchema.index({ profile: 1, contentId: 1 }, { unique: true });
watchlistSchema.index({ profile: 1, addedAt: -1 });
export const Watchlist = mongoose.model('Watchlist', watchlistSchema);

// ---------------------------------------------------------------- Like / Dislike (per profile)
const reactionSchema = new mongoose.Schema({
  user: { type: ObjectId, ref: 'User', required: true, index: true },
  profile: { type: ObjectId, ref: 'Profile', required: true },
  contentId: { type: String, required: true, maxlength: 100, index: true },
  value: { type: Number, enum: [1, -1], required: true }, // 1 = like, -1 = dislike
}, { timestamps: true });
reactionSchema.index({ profile: 1, contentId: 1 }, { unique: true });
reactionSchema.index({ profile: 1, value: 1, updatedAt: -1 });
export const Reaction = mongoose.model('Reaction', reactionSchema);

// ---------------------------------------------------------------- Search history (per profile, last 20)
const searchHistorySchema = new mongoose.Schema({
  user: { type: ObjectId, ref: 'User', required: true },
  profile: { type: ObjectId, ref: 'Profile', required: true },
  term: { type: String, required: true, maxlength: 80 },
}, { timestamps: true });
searchHistorySchema.index({ profile: 1, term: 1 }, { unique: true });
searchHistorySchema.index({ profile: 1, updatedAt: -1 });
export const SearchHistory = mongoose.model('SearchHistory', searchHistorySchema);

// ---------------------------------------------------------------- Popular searches (global counter)
const searchTermSchema = new mongoose.Schema({
  term: { type: String, required: true, unique: true, maxlength: 80 },
  count: { type: Number, default: 0 },
  lastSearchedAt: Date,
  hits: { type: Number, default: 0 }, // results found the last time (0 = content gap)
});
searchTermSchema.index({ count: -1 });
export const SearchTerm = mongoose.model('SearchTerm', searchTermSchema);
