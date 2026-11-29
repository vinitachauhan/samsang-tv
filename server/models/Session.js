import mongoose from 'mongoose';

// One document per logged-in device. Stores only the SHA-256 hash of the refresh token.
const sessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true }, // rotation chain id, for reuse detection
    userAgent: { type: String, maxlength: 300 },
    ip: String,
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    rotatedAt: Date, // set when replaced by a newer token (not on logout)
  },
  { timestamps: true },
);

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB TTL cleanup

export const Session = mongoose.model('Session', sessionSchema);
