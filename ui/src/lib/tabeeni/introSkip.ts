// SPDX-License-Identifier: MIT OR Apache-2.0

import { fetchUrlText } from '../ipc';

export interface IntroInterval {
  start: number;
  end: number;
  kind: 'intro' | 'op';
}

interface IntroDbResponse {
  start_sec?: number;
  end_sec?: number;
  start?: number;
  end?: number;
}

interface AniSkipResponse {
  found?: boolean;
  results?: {
    skipType?: string;
    interval?: { startTime?: number; endTime?: number };
  }[];
}

async function fetchQuietJson<T>(url: string): Promise<T | null> {
  try {
    const raw = await fetchUrlText(url);
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Fetches intro/opening skip intervals for TV shows (IntroDB) or anime (AniSkip)
 * via Rust fetchUrlText so browser CORS warnings never pollute the Console.
 */
export async function fetchIntroInterval(params: {
  imdbId?: string | null | undefined;
  malId?: number | null | undefined;
  season?: number | undefined;
  episode?: number | undefined;
}): Promise<IntroInterval | null> {
  const { imdbId, malId, season = 1, episode = 1 } = params;

  if (malId) {
    const data = await fetchQuietJson<AniSkipResponse>(
      `https://api.aniskip.com/v2/skip-times/${malId}/${episode}?types[]=op&episodeLength=0`,
    );
    const op = data?.results?.find((r) => r.skipType === 'op');
    const start = op?.interval?.startTime;
    const end = op?.interval?.endTime;
    if (typeof start === 'number' && typeof end === 'number' && end > start) {
      return { start, end, kind: 'op' };
    }
  }

  if (imdbId) {
    const data = await fetchQuietJson<IntroDbResponse>(
      `https://api.introdb.app/intro?imdb_id=${encodeURIComponent(imdbId)}&season=${season}&episode=${episode}`,
    );
    const start = data?.start_sec ?? data?.start;
    const end = data?.end_sec ?? data?.end;
    if (typeof start === 'number' && typeof end === 'number' && end > start) {
      return { start, end, kind: 'intro' };
    }
  }

  return null;
}
