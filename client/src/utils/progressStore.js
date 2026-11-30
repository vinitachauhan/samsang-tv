import { readJSON, writeJSON } from './storage';

// Playback positions, cached per profile in localStorage so Resume / Continue Watching
// render instantly. For logged-in users every change is also pushed to MongoDB
// (POST /api/watch-history) and the server copy is merged in on login / profile switch.
//
// Keys: "<titleId>" for movies, "<titleId>:s<season>e<episode>" for episodes.
// Value: { time, duration, updatedAt }

const LEGACY_KEY = 'stv:progress';
const PUSH_INTERVAL = 10_000;

let profileId = null;
let version = 0;
let pusher = null; // (entry, { keepalive }) => Promise
const listeners = new Set();
const pending = new Map();
let timer = null;

const storageKey = () => `stv:progress:${profileId || 'guest'}`;
const emit = () => {
  version += 1;
  listeners.forEach((fn) => fn());
};

// One-time move of progress saved before per-profile storage existed
(() => {
  const legacy = readJSON(LEGACY_KEY, null);
  if (legacy && typeof legacy === 'object') {
    writeJSON('stv:progress:guest', { ...readJSON('stv:progress:guest', {}), ...legacy });
    try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
  }
})();

export const subscribeProgress = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const getProgressVersion = () => version;

export function parseProgressKey(key) {
  const [contentId, ep] = key.split(':');
  const m = ep?.match(/^s(\d+)e(\d+)$/);
  return { contentId, season: m ? Number(m[1]) : 0, episode: m ? Number(m[2]) : 0 };
}
const keyOf = (contentId, season, episode) => (season ? `${contentId}:s${season}e${episode}` : contentId);

export const getAllProgress = () => readJSON(storageKey(), {});
export const getProgress = (key) => getAllProgress()[key] ?? null;

function flushPending({ keepalive = false } = {}) {
  clearTimeout(timer);
  timer = null;
  if (!pusher || !profileId) return;
  const entries = [...pending.entries()];
  pending.clear();
  entries.forEach(([key, p]) => {
    if (!(p.duration > 0)) return;
    pusher({ profileId, ...parseProgressKey(key), position: Math.floor(p.time), duration: Math.ceil(p.duration) }, { keepalive }).catch(() => {});
  });
}

export function setProgress(key, time, duration, { flush = false } = {}) {
  if (!(duration > 0) || Number.isNaN(time)) return;
  const all = getAllProgress();
  all[key] = { time, duration, updatedAt: Date.now() };
  writeJSON(storageKey(), all);
  emit();
  if (!profileId || !pusher) return;
  pending.set(key, all[key]);
  if (flush) flushPending({ keepalive: true });
  else if (!timer) timer = setTimeout(flushPending, PUSH_INTERVAL);
}

// Remove a whole title (the movie, or every episode of a show) - "✕" on Continue Watching.
let remover = null;
export function setProgressRemover(fn) {
  remover = fn;
}
export function removeTitleProgress(contentId) {
  const all = getAllProgress();
  Object.keys(all).forEach((key) => {
    if (key === contentId || key.startsWith(`${contentId}:`)) delete all[key];
  });
  [...pending.keys()].forEach((key) => {
    if (key === contentId || key.startsWith(`${contentId}:`)) pending.delete(key);
  });
  writeJSON(storageKey(), all);
  emit();
  if (profileId && remover) remover(profileId, contentId).catch(() => {});
}

export function removeProgress(key) {
  const all = getAllProgress();
  delete all[key];
  writeJSON(storageKey(), all);
  emit();
}

// Called by AuthContext. id = active profile id, or null for guests.
export function setProgressProfile(id) {
  if (id === profileId) return;
  flushPending({ keepalive: true });
  profileId = id;
  emit();
}

export function setProgressPusher(fn) {
  pusher = fn;
}

// Merge server history (newer entry wins).
export function mergeServerHistory(items) {
  const all = getAllProgress();
  items.forEach((it) => {
    const key = keyOf(it.contentId, it.season, it.episode);
    const serverAt = new Date(it.lastWatchedAt).getTime();
    if (!all[key] || all[key].updatedAt < serverAt) all[key] = { time: it.position, duration: it.duration, updatedAt: serverAt };
  });
  writeJSON(storageKey(), all);
  emit();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => flushPending({ keepalive: true }));
}
