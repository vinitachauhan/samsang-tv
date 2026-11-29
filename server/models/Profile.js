import mongoose from 'mongoose';

export const MAX_PROFILES = 5;

const profileSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 30 },
    type: { type: String, enum: ['adult', 'kids', 'family'], default: 'adult' },
    avatarColor: { type: String, default: '#1d6ff2' },
    language: { type: String, default: 'Hindi' },
    // Kids profiles only see content rated for this age or below (enforced in Phase 4)
    kidsAgeLimit: { type: Number, enum: [3, 7, 12], default: 7 },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

profileSchema.index({ user: 1, name: 1 }, { unique: true });

profileSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    name: this.name,
    type: this.type,
    avatarColor: this.avatarColor,
    language: this.language,
    kidsAgeLimit: this.type === 'kids' ? this.kidsAgeLimit : null,
    isDefault: this.isDefault,
  };
};

export const Profile = mongoose.model('Profile', profileSchema);
