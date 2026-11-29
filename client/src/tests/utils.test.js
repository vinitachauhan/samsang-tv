import { describe, expect, test } from 'vitest';
import { safePath } from '../utils/safePath';
import { episodeCode, formatDuration, metaLine, seasonCount, episodeCount } from '../utils/format';
import { formatTime, qualityLabel, qualityOptions, sameLang, trackLabel } from '../components/player/playerUtils';
import { ageOf } from '../data/taxonomy';

describe('safePath (open-redirect guard)', () => {
  const BS = String.fromCharCode(92);
  test.each([
    ['/title/sintel', '/title/sintel'],
    ['/watch/x?s=1&e=2', '/watch/x?s=1&e=2'],
    ['//evil.com', '/'],
    [`/${BS}evil.com`, '/'],
    ['https://evil.com', '/'],
    ['javascript:alert(1)', '/'],
    [undefined, '/'],
    [42, '/'],
  ])('%s → %s', (input, out) => expect(safePath(input)).toBe(out));

  test('custom fallback', () => expect(safePath('//x', null)).toBeNull());
});

describe('format', () => {
  test('durations', () => {
    expect(formatDuration(10)).toBe('10m');
    expect(formatDuration(94)).toBe('1h 34m');
    expect(formatDuration(0)).toBe('');
  });
  test('meta line for movies and shows', () => {
    expect(metaLine({ type: 'movie', year: 2008, duration: 10 })).toBe('2008 · 10m');
    expect(metaLine({ type: 'tv', year: 1941, seasons: [{ episodes: [1] }, { episodes: [1, 2] }] })).toBe('1941 · 2 Seasons');
    expect(metaLine({ type: 'tv', year: 2013, seasonsCount: 1 })).toBe('2013 · 1 Season');
  });
  test('season / episode counts from detail or list payloads', () => {
    expect(seasonCount({ seasons: [{ episodes: [1, 2] }] })).toBe(1);
    expect(episodeCount({ seasons: [{ episodes: [1, 2] }, { episodes: [3] }] })).toBe(3);
    expect(episodeCount({ episodesCount: 17 })).toBe(17);
  });
  test('episode code', () => expect(episodeCode(2, 5)).toBe('S2 E5'));
});

describe('player utils', () => {
  test('quality labels use the larger of height and width-derived height', () => {
    expect(qualityLabel({ height: 1080, width: 1920 })).toBe('1080p');
    expect(qualityLabel({ height: 750, width: 1680 })).toBe('1080p'); // cinema-scope frame
    expect(qualityLabel({ height: 720, width: 1280 })).toBe('720p');
    expect(qualityLabel({ height: 360, width: 640 })).toBe('360p');
    expect(qualityLabel({ height: 180, width: 320 })).toBe('240p');
  });
  test('quality options: one per label, highest bitrate, best first, audio-only dropped', () => {
    const opts = qualityOptions([
      { height: 360, width: 640, bitrate: 800e3 },
      { height: 720, width: 1280, bitrate: 2800e3 },
      { height: 720, width: 1280, bitrate: 3500e3 },
      { height: 0, width: 0, bitrate: 128e3 },
    ]);
    expect(opts.map((o) => o.label)).toEqual(['720p', '360p']);
    expect(opts[0].index).toBe(2);
  });
  test('time format', () => {
    expect(formatTime(5)).toBe('0:05');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(3725)).toBe('1:02:05');
    expect(formatTime(NaN)).toBe('0:00');
  });
  test('track labels and language matching', () => {
    expect(trackLabel({ name: 'audio_4', lang: 'hin' })).toBe('Hindi');
    expect(trackLabel({ name: 'Director commentary', lang: 'en' })).toBe('Director commentary');
    expect(sameLang('hi', 'hin')).toBe(true);
    expect(sameLang('en', 'hi')).toBe(false);
  });
});

describe('age ratings', () => {
  test.each([['U', 0], ['U/A 7+', 7], ['U/A 13+', 13], ['U/A 16+', 16], ['A', 18], ['unknown', 18]])('%s → %i', (r, n) => expect(ageOf(r)).toBe(n));
});
