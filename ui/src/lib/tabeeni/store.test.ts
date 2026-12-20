// SPDX-License-Identifier: MIT OR Apache-2.0

import { beforeEach, describe, expect, it, vi } from 'vitest';

const storageMap = vi.hoisted(() => {
  const map = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  });
  return map;
});

import { DEFAULT_STREMIO_ADDONS, seedDefaultAddonsIfNeeded, store } from './store.svelte';

describe('first-run default addon seeding & store persistence', () => {
  beforeEach(() => {
    storageMap.clear();
    store.updateSources({ emberglowEnabled: true, stremioAddons: [] });
  });

  it('seeds Emberglow and the 4 essential Stremio addons once on first launch', () => {
    const seeded = seedDefaultAddonsIfNeeded();
    expect(seeded).toBe(true);
    expect(store.sources.emberglowEnabled).toBe(true);
    for (const url of DEFAULT_STREMIO_ADDONS) {
      expect(store.sources.stremioAddons).toContain(url);
    }
    expect(localStorage.getItem('tabeeni.defaultsSeeded.v1')).toBe('true');
  });

  it('does not re-add removed addons on subsequent launches', () => {
    expect(seedDefaultAddonsIfNeeded()).toBe(true);

    store.updateSources({
      stremioAddons: store.sources.stremioAddons.filter((u) => !u.includes('torrentio')),
    });

    expect(seedDefaultAddonsIfNeeded()).toBe(false);
    expect(store.sources.stremioAddons.some((u) => u.includes('torrentio'))).toBe(false);
  });

  it('saves, updates, and removes Continue Watching items', () => {
    store.saveContinueProgress({
      id: 999,
      mediaType: 'tv',
      kind: 'tv',
      title: 'Test Show',
      overview: 'Demo',
      posterUrl: null,
      backdropUrl: null,
      rating: 8.5,
      year: '2025',
      genres: [18],
      currentTime: 120,
      duration: 2400,
      season: 2,
      episode: 5,
      updatedAt: Date.now(),
    });

    expect(store.continueWatching).toHaveLength(1);
    expect(store.continueWatching[0]?.season).toBe(2);
    expect(store.continueWatching[0]?.episode).toBe(5);

    store.removeContinueItem(999, 'tv');
    expect(store.continueWatching).toHaveLength(0);
  });

  it('persists subtitle styling preferences', () => {
    store.updatePlayerPrefs({
      subFontPx: 30,
      subOffsetSecs: 1.5,
      subColor: '#facc15',
      subBgOpacity: 0.5,
      subShadow: true,
      autoLoadArabicSub: true,
    });
    expect(store.playerPrefs.subFontPx).toBe(30);
    expect(store.playerPrefs.subOffsetSecs).toBe(1.5);
    expect(store.playerPrefs.subColor).toBe('#facc15');
    expect(store.playerPrefs.subBgOpacity).toBe(0.5);
    expect(store.playerPrefs.subShadow).toBe(true);
  });

  it('starts with empty profiles and supports creating with avatar & PIN', () => {
    expect(store.profiles).toHaveLength(0);
    const created = store.addProfile('Noor', '#e50914', 'crimson', '1234');
    expect(created?.name).toBe('Noor');
    expect(created?.pin).toBe('1234');
    expect(store.activeProfile?.id).toBe(created?.id);
  });

  it('isolates favorites/history per profile and round-trips JSON backups', () => {
    const p1 = store.addProfile('Alice', '#e50914', 'crimson');
    expect(p1).not.toBeNull();
    const movie = {
      id: 101,
      mediaType: 'movie' as const,
      kind: 'movie' as const,
      title: 'Alice Movie',
      overview: '',
      posterUrl: null,
      backdropUrl: null,
      rating: 8,
      year: '2024',
      genres: [],
    };
    store.toggleFavorite(movie);
    expect(store.favorites).toHaveLength(1);

    const p2 = store.addProfile('Bob', '#2563eb', 'azure');
    expect(p2).not.toBeNull();
    expect(store.favorites).toHaveLength(0);

    const backup = store.exportBackup();
    store.toggleFavorite({ ...movie, id: 202, title: 'Bob Movie' });
    expect(store.favorites).toHaveLength(1);

    const res = store.importBackup(backup);
    expect(res.ok).toBe(true);
    expect(store.favorites).toHaveLength(0);

    if (p1) {
      store.setActiveProfile(p1.id);
      expect(store.favorites.map((f) => f.id)).toEqual([101]);
    }
  });
});
