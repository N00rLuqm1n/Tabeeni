// SPDX-License-Identifier: MIT OR Apache-2.0

const MDBLIST_KEY_STORAGE = 'tabeeni.mdblistApiKey';

export function getMdblistApiKey(): string {
  try {
    return localStorage.getItem(MDBLIST_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setMdblistApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(MDBLIST_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(MDBLIST_KEY_STORAGE);
    }
  } catch {
    // ignore
  }
}

export interface MultiRatings {
  imdb?: string | undefined;
  rottenTomatoes?: string | undefined;
  metacritic?: string | undefined;
}

interface MdbListResponse {
  ratings?: { source?: string; value?: number | null }[];
}

export async function fetchMultiRatings(imdbId: string | null | undefined): Promise<MultiRatings | null> {
  const apiKey = getMdblistApiKey();
  if (!apiKey || !imdbId) return null;

  try {
    const url = `https://mdblist.com/api/?apikey=${encodeURIComponent(apiKey)}&i=${encodeURIComponent(imdbId)}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = (await res.json()) as MdbListResponse;
    const out: MultiRatings = {};
    for (const r of data.ratings ?? []) {
      if (r.value === null || r.value === undefined) continue;
      const src = (r.source ?? '').toLowerCase();
      if (src === 'imdb') out.imdb = r.value.toFixed(1);
      if (src === 'tomatoes') out.rottenTomatoes = `${Math.round(r.value)}%`;
      if (src === 'metacritic') out.metacritic = String(Math.round(r.value));
    }
    if (!out.imdb && !out.rottenTomatoes && !out.metacritic) return null;
    return out;
  } catch {
    return null;
  }
}
