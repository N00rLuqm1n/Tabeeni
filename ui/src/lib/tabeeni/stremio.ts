// SPDX-License-Identifier: MIT OR Apache-2.0

import { fetchUrlText } from '../ipc';
import { normalizeAddonUrl } from './addonDirectory';
import {
  rankStremioStreams,
  type RankedStream,
  type RankMatchContext,
  type RawStremioStream,
} from './ranker';

interface AddonManifest {
  name?: string;
  types?: string[];
  resources?: (string | { name?: string })[];
}

function supportsStreamResource(manifest: AddonManifest): boolean {
  if (!manifest.resources || manifest.resources.length === 0) return true;
  return manifest.resources.some((r) => (typeof r === 'string' ? r === 'stream' : r.name === 'stream'));
}

function isSubtitleOnlyUrl(url: string): boolean {
  return /opensubtitles|subsource|subdl/i.test(url);
}

const ADDON_TIMEOUT_MS = 7000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error('addon timeout')), ms);
    }),
  ]);
}

async function fetchJson<T>(url: string): Promise<T> {
  let text: string;
  try {
    text = await withTimeout(fetchUrlText(url), ADDON_TIMEOUT_MS);
  } catch {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ADDON_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      text = await res.text();
    } finally {
      clearTimeout(timer);
    }
  }
  return JSON.parse(text) as T;
}

export async function queryStremioAddons(
  manifestUrls: string[],
  mediaType: 'movie' | 'tv',
  imdbId: string,
  season = 1,
  episode = 1,
  originalLanguage?: string,
  year?: string,
): Promise<RankedStream[]> {
  if (!imdbId || manifestUrls.length === 0) return [];

  const stremioType = mediaType === 'tv' ? 'series' : 'movie';
  const streamId = mediaType === 'tv' ? `${imdbId}:${season}:${episode}` : imdbId;

  const collected: { addonName: string; stream: RawStremioStream }[] = [];

  await Promise.allSettled(
    manifestUrls.map(async (rawUrl) => {
      const manifestUrl = normalizeAddonUrl(rawUrl);
      if (isSubtitleOnlyUrl(manifestUrl)) return;

      const baseUrl = manifestUrl.replace(/\/manifest\.json$/i, '');
      let addonName = baseUrl.replace(/^https?:\/\//, '').split('/')[0] ?? 'Addon';

      try {
        const manifest = await fetchJson<AddonManifest>(manifestUrl);
        if (manifest.name) addonName = manifest.name;
        if (!supportsStreamResource(manifest)) {
          return;
        }
      } catch {
        // Proceed only if it doesn't look like a subtitle/catalog-only addon
      }

      const streamEndpoint = `${baseUrl}/stream/${stremioType}/${encodeURIComponent(streamId)}.json`;
      try {
        const data = await fetchJson<{ streams?: RawStremioStream[] }>(streamEndpoint);
        for (const stream of data.streams ?? []) {
          collected.push({ addonName, stream });
        }
      } catch {
        // Silence transient CORS / 403 addon errors (e.g. Comet)
      }
    }),
  );

  const matchContext: RankMatchContext = {
    season: mediaType === 'tv' ? season : undefined,
    episode: mediaType === 'tv' ? episode : undefined,
    year,
  };
  return rankStremioStreams(collected, originalLanguage, matchContext);
}
