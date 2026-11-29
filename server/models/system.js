import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// ---------------------------------------------------------------- Audit log
const auditSchema = new mongoose.Schema({
  actor: { type: ObjectId, ref: 'User', index: true },
  actorEmail: String,
  actorRole: String,
  action: { type: String, required: true, index: true }, // e.g. "users.block", "content.update", "auth.login_failed"
  method: String,
  path: String,
  resource: String,
  resourceId: String,
  summary: { type: String, maxlength: 500 },
  status: Number,
  ip: String,
  userAgent: { type: String, maxlength: 300 },
}, { timestamps: { createdAt: true, updatedAt: false } });
auditSchema.index({ createdAt: -1 });
auditSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 }); // keep 180 days
export const AuditLog = mongoose.model('AuditLog', auditSchema);

// ---------------------------------------------------------------- System settings (single document)
const settingsSchema = new mongoose.Schema({
  key: { type: String, default: 'global', unique: true },
  site: {
    maintenanceMode: { type: Boolean, default: false },
    maintenanceMessage: { type: String, maxlength: 300, default: 'Samsang TV is under maintenance. Please come back in a little while.' },
    allowSignups: { type: Boolean, default: true },
    announcement: { type: String, maxlength: 200, default: '' }, // site-wide banner
    announcementLink: { type: String, maxlength: 300, default: '' },
    supportEmail: { type: String, maxlength: 120, default: '' },
    defaultLanguage: { type: String, default: 'Hindi' },
  },
  ads: {
    enabled: { type: Boolean, default: false },
    preRoll: { type: Boolean, default: true },
    midRoll: { type: Boolean, default: false },
    postRoll: { type: Boolean, default: false },
    midRollIntervalMin: { type: Number, min: 5, max: 120, default: 20 },
    maxAdsPerHour: { type: Number, min: 0, max: 30, default: 4 },
    showToGuests: { type: Boolean, default: true },
  },
  security: {
    apiRateLimit: { type: Number, min: 100, max: 100000, default: 1000 }, // per IP / 15 min
    authRateLimit: { type: Number, min: 5, max: 1000, default: 20 }, // login / reset per IP / 15 min
    maxUploadMb: { type: Number, min: 50, max: 20480, default: 4096 },
  },
  updatedBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
export const SystemSettings = mongoose.model('SystemSettings', settingsSchema);
