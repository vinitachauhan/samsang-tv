import { Advertisement } from '../models/engagement.js';
import { getSettings } from './settings.service.js';

// Ad decisions. Rules, in order:
//   1. global switch + per-placement switch (Super Admin → Advertisement Settings)
//   2. never for Kids profiles (children's advertising rules) - also not for any profile below 13
//   3. guests only if "showToGuests"
//   4. frequency cap: max N ads per viewer per hour
//   5. active, within schedule, weighted random by priority

const HOUR = 60 * 60 * 1000;
const served = new Map(); // viewerKey → [timestamps of impressions]
const seenEvents = new Map(); // `${viewer}:${ad}:${type}` → time (dedupe impressions / clicks)

export const viewerKey = (req) => (req.user ? `u:${req.user._id}:${req.profile?._id ?? ''}` : `ip:${req.ip}`);

function recent(key) {
  const now = Date.now();
  const list = (served.get(key) ?? []).filter((t) => now - t < HOUR);
  served.set(key, list);
  return list;
}

// Periodic cleanup so the maps can't grow without bound
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of served) if (!v.some((t) => now - t < HOUR)) served.delete(k);
  for (const [k, t] of seenEvents) if (now - t > 30 * 60 * 1000) seenEvents.delete(k);
}, 10 * 60 * 1000).unref();

const PLACEMENT_SWITCH = { 'pre-roll': 'preRoll', 'mid-roll': 'midRoll', 'post-roll': 'postRoll', 'home-banner': 'enabled' };

export function adConfigFor(req) {
  const { ads } = getSettings();
  const kids = req.profile?.type === 'kids' || req.maxAge < 13;
  const allowed = !!ads.enabled && !kids && (req.user || ads.showToGuests);
  return {
    enabled: allowed,
    preRoll: allowed && ads.preRoll,
    midRoll: allowed && ads.midRoll,
    postRoll: allowed && ads.postRoll,
    homeBanner: allowed,
    midRollIntervalMin: ads.midRollIntervalMin,
  };
}

export async function pickAd(req, placement) {
  const cfg = adConfigFor(req);
  if (!cfg.enabled) return null;
  if (placement !== 'home-banner' && !getSettings().ads[PLACEMENT_SWITCH[placement]]) return null;
  if (placement !== 'home-banner' && recent(viewerKey(req)).length >= getSettings().ads.maxAdsPerHour) return null;

  const now = new Date();
  const candidates = await Advertisement.find({
    isActive: true,
    placement,
    type: placement === 'home-banner' ? 'banner' : 'video',
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $exists: false } }, { endsAt: { $gte: now } }] },
    ],
  }).lean();
  if (!candidates.length) return null;

  // weighted random: higher priority = shown more often
  const total = candidates.reduce((n, a) => n + a.priority + 1, 0);
  let r = Math.random() * total;
  const ad = candidates.find((a) => (r -= a.priority + 1) < 0) ?? candidates[0];
  return {
    id: ad._id.toString(), type: ad.type, placement: ad.placement, title: ad.title, advertiser: ad.advertiser,
    videoUrl: ad.videoUrl || null, imageUrl: ad.imageUrl || null, clickUrl: ad.clickUrl || null,
    durationSec: ad.durationSec, skipAfterSec: ad.skipAfterSec,
  };
}

// Returns true if the event was counted (not a duplicate within 30 min)
export async function trackAd(req, adId, type) {
  const key = `${viewerKey(req)}:${adId}:${type}`;
  if (seenEvents.has(key)) return false;
  seenEvents.set(key, Date.now());
  const r = await Advertisement.updateOne({ _id: adId, isActive: true }, { $inc: { [type === 'click' ? 'clicks' : 'impressions']: 1 } });
  if (type === 'impression' && r.matchedCount) recent(viewerKey(req)).push(Date.now());
  return r.matchedCount > 0;
}
