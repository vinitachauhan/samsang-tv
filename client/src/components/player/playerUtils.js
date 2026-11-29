import { readJSON, writeJSON } from '../../utils/storage';

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
export const SEEK_STEP = 10;

// Map a rendition to a standard label. Wide (cinema) frames use their width:
// 1680x750 is a 1080p-class stream even though it is only 750px tall.
export function qualityLabel(level) {
  const h = Math.max(level.height || 0, Math.round(((level.width || 0) * 9) / 16));
  if (!h) return `${Math.round((level.bitrate || 0) / 1000)} kbps`;
  if (h >= 2000) return '4K';
  if (h >= 1300) return '1440p';
  if (h >= 900) return '1080p';
  if (h >= 650) return '720p';
  if (h >= 430) return '480p';
  if (h >= 300) return '360p';
  return '240p';
}

// One option per label (highest bitrate wins), best first.
export function qualityOptions(levels) {
  const best = new Map();
  levels.forEach((l, index) => {
    if (!l.height && !l.width) return; // audio-only variants
    const label = qualityLabel(l);
    if (!best.has(label) || best.get(label).bitrate < l.bitrate) best.set(label, { index, label, bitrate: l.bitrate, height: l.height });
  });
  return [...best.values()].sort((a, b) => b.bitrate - a.bitrate);
}

export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

const PREFS_KEY = 'stv:player';
const DEFAULT_PREFS = { volume: 1, muted: false, rate: 1, subLang: null, audioLang: null };
export const loadPrefs = () => ({ ...DEFAULT_PREFS, ...readJSON(PREFS_KEY, {}) });
export const savePrefs = (patch) => writeJSON(PREFS_KEY, { ...loadPrefs(), ...patch });

export const LANG_LABEL = { hi: 'Hindi', hin: 'Hindi', en: 'English', eng: 'English', ta: 'Tamil', tam: 'Tamil', te: 'Telugu', tel: 'Telugu', bn: 'Bengali', ben: 'Bengali', und: 'Original' };
export const trackLabel = (t) => t.name && !/^audio_\d+$/.test(t.name) ? t.name : LANG_LABEL[t.lang] ?? t.lang ?? 'Track';
export const sameLang = (a, b) => !!a && !!b && (a === b || LANG_LABEL[a] === LANG_LABEL[b]);
