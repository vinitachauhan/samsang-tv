import mongoose from 'mongoose';

// Playback position per profile + title (+ episode). Powers Resume and Continue Watching.
const watchHistorySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    profile: { type: mongoose.Schema.Types.ObjectId, ref: 'Profile', required: true },
    contentId: { type: String, required: true, maxlength: 100 }, // becomes an ObjectId ref in Phase 6
    season: { type: Number, default: 0, min: 0 }, // 0 = movie
    episode: { type: Number, default: 0, min: 0 },
    position: { type: Number, required: true, min: 0 },
    duration: { type: Number, required: true, min: 0 },
    completed: { type: Boolean, default: false },
    lastWatchedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

watchHistorySchema.index({ profile: 1, contentId: 1, season: 1, episode: 1 }, { unique: true });
watchHistorySchema.index({ profile: 1, lastWatchedAt: -1 });
watchHistorySchema.index({ user: 1 });

watchHistorySchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    contentId: this.contentId,
    season: this.season,
    episode: this.episode,
    position: this.position,
    duration: this.duration,
    completed: this.completed,
    lastWatchedAt: this.lastWatchedAt,
  };
};

export const WatchHistory = mongoose.model('WatchHistory', watchHistorySchema);
