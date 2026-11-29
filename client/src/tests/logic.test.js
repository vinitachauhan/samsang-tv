import { beforeEach, describe, expect, test } from 'vitest';

// Minimal localStorage for the Node test environment
const memory = new Map();
globalThis.localStorage = {
  getItem: (k) => (memory.has(k) ? memory.get(k) : null),
  setItem: (k, v) => memory.set(k, String(v)),
  removeItem: (k) => memory.delete(k),
  clear: () => memory.clear(),
};

const { adjacentEpisodes, episodeList, getEpisode, isAllowed, progressKey } = await import('../services/catalogService');
const store = await import('../utils/progressStore');

const SHOW = {
  id: 'superman-1941',
  age: 'U/A 7+',
  seasons: [
    { number: 1, year: 1941, episodes: [{ number: 1, title: 'A' }, { number: 2, title: 'B' }] },
    { number: 2, year: 1942, episodes: [{ number: 1, title: 'C', age: 'U/A 13+' }, { number: 2, title: 'D' }] },
  ],
};

describe('episodes & parental controls', () => {
  test('getEpisode inherits the show rating and season year', () => {
    expect(getEpisode(SHOW, 1, 2)).toMatchObject({ title: 'B', age: 'U/A 7+', year: 1941, season: 1 });
    expect(getEpisode(SHOW, 3, 1)).toBeNull();
  });
  test('episodeList hides episodes above the age limit', () => {
    expect(episodeList(SHOW, 18).map((e) => e.title)).toEqual(['A', 'B', 'C', 'D']);
    expect(episodeList(SHOW, 7).map((e) => e.title)).toEqual(['A', 'B', 'D']);
  });
  test('next / previous skip locked episodes and cross seasons', () => {
    expect(adjacentEpisodes(SHOW, 1, 2, 18).next).toMatchObject({ season: 2, number: 1 });
    expect(adjacentEpisodes(SHOW, 1, 2, 7).next).toMatchObject({ season: 2, number: 2 });
    expect(adjacentEpisodes(SHOW, 1, 1, 18).prev).toBeNull();
    expect(adjacentEpisodes(SHOW, 2, 2, 18).next).toBeNull();
  });
  test('isAllowed', () => {
    expect(isAllowed({ age: 'A' }, 13)).toBe(false);
    expect(isAllowed({ age: 'U/A 13+' }, 13)).toBe(true);
  });
  test('progress keys', () => {
    expect(progressKey('sintel')).toBe('sintel');
    expect(progressKey('superman-1941', 2, 3)).toBe('superman-1941:s2e3');
  });
});

describe('progress store (per profile)', () => {
  beforeEach(() => memory.clear());

  test('saves positions per profile and parses keys', () => {
    store.setProgressProfile(null);
    store.setProgress('sintel', 100, 900);
    expect(store.getProgress('sintel')).toMatchObject({ time: 100, duration: 900 });
    store.setProgressProfile('p1');
    expect(store.getProgress('sintel')).toBeNull(); // guest progress is not shown to a profile
    store.setProgress('sintel', 300, 900);
    store.setProgressProfile('p2');
    expect(store.getAllProgress()).toEqual({});
    expect(store.parseProgressKey('superman-1941:s2e3')).toEqual({ contentId: 'superman-1941', season: 2, episode: 3 });
  });

  test('ignores invalid durations', () => {
    store.setProgressProfile(null);
    store.setProgress('x', 10, 0);
    store.setProgress('y', NaN, 100);
    expect(store.getAllProgress()).toEqual({});
  });

  test('server history merges, newer entry wins', () => {
    store.setProgressProfile('p3');
    store.setProgress('sintel', 50, 900);
    store.mergeServerHistory([
      { contentId: 'sintel', season: 0, episode: 0, position: 800, duration: 900, lastWatchedAt: new Date(Date.now() + 60_000).toISOString() },
      { contentId: 'charade', season: 0, episode: 0, position: 30, duration: 6000, lastWatchedAt: new Date(0).toISOString() },
    ]);
    expect(store.getProgress('sintel').time).toBe(800);
    expect(store.getProgress('charade').time).toBe(30);
  });

  test('version bumps notify subscribers', () => {
    let calls = 0;
    const off = store.subscribeProgress(() => { calls += 1; });
    const v = store.getProgressVersion();
    store.setProgress('z', 20, 100);
    expect(store.getProgressVersion()).toBeGreaterThan(v);
    expect(calls).toBeGreaterThan(0);
    off();
  });
});
