import mongoose from 'mongoose';
import { SystemSettings } from '../models/system.js';
import { config } from '../config/env.js';

// Settings are read on almost every request (maintenance mode, rate limits), so the
// current document is kept in memory and refreshed whenever it is saved.
const DEFAULTS = new SystemSettings().toObject();
let current = {
  ...DEFAULTS,
  security: { ...DEFAULTS.security, apiRateLimit: config.RATE_LIMIT_MAX },
};

export const getSettings = () => current;

export async function loadSettings() {
  if (mongoose.connection.readyState !== 1) return current;
  const doc = await SystemSettings.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global', 'security.apiRateLimit': config.RATE_LIMIT_MAX } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();
  current = doc;
  return current;
}

export async function updateSettings(patch, userId) {
  const set = { updatedBy: userId };
  for (const [section, values] of Object.entries(patch)) {
    for (const [k, v] of Object.entries(values ?? {})) set[`${section}.${k}`] = v;
  }
  const doc = await SystemSettings.findOneAndUpdate({ key: 'global' }, { $set: set }, { new: true, upsert: true, runValidators: true }).lean();
  current = doc;
  return current;
}

export const publicSettings = () => ({
  maintenanceMode: current.site.maintenanceMode,
  maintenanceMessage: current.site.maintenanceMessage,
  allowSignups: current.site.allowSignups,
  announcement: current.site.announcement,
  announcementLink: current.site.announcementLink,
  supportEmail: current.site.supportEmail,
  defaultLanguage: current.site.defaultLanguage,
});
