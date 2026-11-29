import mongoose from 'mongoose';

// A processed (HLS) video asset. Movies / episodes reference it by `key` (Phase 6-7).
const videoSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9][a-z0-9-]{1,80}$/ },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    status: { type: String, enum: ['queued', 'processing', 'ready', 'failed'], default: 'queued', index: true },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    error: String,

    durationSec: Number,
    sourceHeight: Number,
    renditions: [{ _id: false, height: Number, bitrateKbps: Number }],
    audioTracks: [{ _id: false, lang: String, name: String }],
    subtitles: [{ _id: false, lang: String, label: String }],

    storage: { type: String, enum: ['local', 's3'], default: 'local' },
    prefix: { type: String, required: true }, // folder / key prefix holding master.m3u8
    sizeBytes: { type: Number, default: 0 },
    hasPoster: { type: Boolean, default: false },
    ptsOffset: Number, // first video PTS (90 kHz) used to align added subtitles

    // Offline download only when the content licence allows it
    downloadable: { type: Boolean, default: false },
    license: { type: String, default: '' },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    processedAt: Date,
  },
  { timestamps: true },
);

videoSchema.methods.toPublic = function toPublic() {
  return {
    key: this.key,
    title: this.title,
    status: this.status,
    progress: this.progress,
    error: this.error,
    durationSec: this.durationSec,
    renditions: this.renditions,
    audioTracks: this.audioTracks,
    subtitles: this.subtitles,
    downloadable: this.downloadable,
    license: this.license,
    sizeBytes: this.sizeBytes,
    updatedAt: this.updatedAt,
  };
};

export const Video = mongoose.model('Video', videoSchema);
