// SPDX-License-Identifier: MIT OR Apache-2.0

import { fetchUrlText } from '../ipc';

export interface AddonEntry {
  id: string;
  name: string;
  description: string;
  manifestUrl: string;
  icon?: string | undefined;
  categories: string[];
  version?: string | undefined;
  author?: string | undefined;
  stremioCount?: number | undefined;
  configurable?: boolean | undefined;
  configureUrl?: string | undefined;
}

export interface AddonCategory {
  id: string;
  name: string;
}

export interface DirectoryData {
  addons: AddonEntry[];
  categories: AddonCategory[];
  fromCache: boolean;
  isFallback: boolean;
  fetchedAt: number;
}

const CACHE_KEY = 'tabeeni.addonDirectory.v3';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const ADDONS_API = 'https://stremio-addons.net/api/v0/addons';
const CATEGORIES_API = 'https://stremio-addons.net/api/v0/categories';

const PRIORITY_BOOSTS: { match: RegExp; score: number }[] = [
  { match: /\btorrentio\b/i, score: 1000 },
  { match: /\bcomet\b/i, score: 960 },
  { match: /\bopensubtitles\s*v3\b/i, score: 950 },
  { match: /\bmediafusion\b/i, score: 940 },
  { match: /\bopensubtitles\s*pro\b/i, score: 930 },
  { match: /\bcinemeta\b/i, score: 920 },
  { match: /\b(the movie database|tmdb)\b/i, score: 910 },
  { match: /\bknightcrawler\b/i, score: 900 },
  { match: /\bsubdl\b/i, score: 895 },
  { match: /\btrakt\b/i, score: 890 },
  { match: /\bannatar\b/i, score: 880 },
  { match: /\bcyberflix\b/i, score: 865 },
  { match: /\bjackettio\b/i, score: 850 },
  { match: /\banime\s*kitsu\b/i, score: 840 },
  { match: /\borion\b/i, score: 820 },
  { match: /\bdebrid\s*search\b/i, score: 800 },
  { match: /\bstreaming\s*catalogs\b/i, score: 790 },
];

export function getAddonPriorityScore(addon: AddonEntry): number {
  let score = addon.stremioCount ?? 0;
  const text = `${addon.name} ${addon.manifestUrl}`;
  for (const rule of PRIORITY_BOOSTS) {
    if (rule.match.test(text)) {
      score += rule.score;
      break;
    }
  }
  if (addon.icon) score += 25;
  if (addon.description && addon.description.trim().length > 20) score += 20;
  if (/\b(test|example|dummy|localhost|127\.0\.0\.1)\b/i.test(text)) score -= 500;
  return score;
}

export const FALLBACK_ADDONS: AddonEntry[] = [
  {
    id: 'torrentio',
    name: 'Torrentio',
    description: 'Provides torrent streams from scraped torrent providers (YTS, EZTV, 1337x, RARBG, etc).',
    manifestUrl: 'https://torrentio.strem.fun/manifest.json',
    icon: 'https://torrentio.strem.fun/images/logo_v1.png',
    categories: ['Streams', 'Torrents'],
    configurable: true,
    configureUrl: 'https://torrentio.strem.fun/configure',
  },
  {
    id: 'mediafusion',
    name: 'MediaFusion',
    description: 'Universal Stremio add-on for movies, series, live sports & debrid caching.',
    manifestUrl: 'https://mediafusion.elfhosted.com/manifest.json',
    icon: 'https://raw.githubusercontent.com/mhdzumair/MediaFusion/main/resources/images/mediafusion_logo.png',
    categories: ['Streams', 'Debrid'],
    configurable: true,
    configureUrl: 'https://mediafusion.elfhosted.com/configure',
  },
  {
    id: 'comet',
    name: 'Comet',
    description: 'Fast Stremio torrent/debrid search add-on with Jackett & Zilean support.',
    manifestUrl: 'https://comet.elfhosted.com/manifest.json',
    icon: 'https://raw.githubusercontent.com/g0ldyy/comet/main/comet/assets/icon.png',
    categories: ['Streams', 'Debrid'],
    configurable: true,
    configureUrl: 'https://comet.elfhosted.com/configure',
  },
  {
    id: 'jackettio',
    name: 'Jackettio',
    description: 'Stremio addon resolving streams via Jackett and Debrid services.',
    manifestUrl: 'https://jackettio.elfhosted.com/manifest.json',
    categories: ['Streams', 'Debrid'],
    configurable: true,
    configureUrl: 'https://jackettio.elfhosted.com/configure',
  },
  {
    id: 'knightcrawler',
    name: 'KnightCrawler',
    description: 'Community-powered torrent & debrid stream indexer for Stremio.',
    manifestUrl: 'https://knightcrawler.elfhosted.com/manifest.json',
    categories: ['Streams', 'Torrents'],
    configurable: true,
    configureUrl: 'https://knightcrawler.elfhosted.com/configure',
  },
  {
    id: 'annatar',
    name: 'Annatar',
    description: 'Fast cached debrid stream finder for movies and series.',
    manifestUrl: 'https://annatar.elfhosted.com/manifest.json',
    categories: ['Streams', 'Debrid'],
    configurable: true,
    configureUrl: 'https://annatar.elfhosted.com/configure',
  },
  {
    id: 'cyberflix',
    name: 'Cyberflix Catalog',
    description: 'Catalogs from Netflix, Disney+, Prime Video, Apple TV+, and more.',
    manifestUrl: 'https://cyberflix.elfhosted.com/manifest.json',
    categories: ['Catalogs'],
  },
  {
    id: 'cinemeta',
    name: 'Cinemeta',
    description: 'Official metadata and catalogs for movies and series.',
    manifestUrl: 'https://v3-cinemeta.strem.io/manifest.json',
    categories: ['Metadata', 'Catalogs'],
  },
  {
    id: 'opensubtitles-v3',
    name: 'OpenSubtitles v3',
    description: 'Official OpenSubtitles subtitle provider for Stremio.',
    manifestUrl: 'https://opensubtitles-v3.strem.io/manifest.json',
    categories: ['Subtitles'],
  },
  {
    id: 'anime-kitsu',
    name: 'Anime Kitsu',
    description: 'Anime catalog and metadata powered by Kitsu.',
    manifestUrl: 'https://anime-kitsu.strem.fun/manifest.json',
    categories: ['Anime', 'Catalogs'],
  },
  {
    id: 'consumet',
    name: 'Consumet Anime',
    description: 'Anime streams and episode catalogs.',
    manifestUrl: 'https://consumet.strem.fun/manifest.json',
    categories: ['Anime', 'Streams'],
  },
  {
    id: 'tmdb-addon',
    name: 'The Movie Database Addon',
    description: 'Rich TMDB metadata and localized catalogs.',
    manifestUrl: 'https://tmdb.elfhosted.com/manifest.json',
    categories: ['Metadata', 'Catalogs'],
  },
  {
    id: 'streaming-catalogs',
    name: 'Streaming Catalogs',
    description: 'Trending movies and shows by streaming platform.',
    manifestUrl: 'https://7a82163c306e-stremio-netflix-catalog-addon.baby-beamup.club/manifest.json',
    categories: ['Catalogs'],
  },
  {
    id: 'trakt-tv',
    name: 'Trakt TV',
    description: 'Sync watch history, lists, and recommendations with Trakt.',
    manifestUrl: 'https://trakt.dexter21767.com/manifest.json',
    categories: ['Catalogs', 'Metadata'],
  },
];

export const FALLBACK_CATEGORIES: AddonCategory[] = [
  { id: 'Streams', name: 'Streams' },
  { id: 'Torrents', name: 'Torrents' },
  { id: 'Debrid', name: 'Debrid' },
  { id: 'Catalogs', name: 'Catalogs' },
  { id: 'Subtitles', name: 'Subtitles' },
  { id: 'Anime', name: 'Anime' },
  { id: 'Metadata', name: 'Metadata' },
];

export function normalizeAddonUrl(raw: string): string {
  let url = raw.trim();
  if (url.startsWith('stremio://')) {
    url = 'https://' + url.slice('stremio://'.length);
  }
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = 'https://' + url;
  }
  if (!url.endsWith('manifest.json')) {
    url = url.replace(/\/+$/, '') + '/manifest.json';
  }
  return url;
}

async function fetchTextSmart(url: string): Promise<string> {
  try {
    return await fetchUrlText(url);
  } catch {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  }
}

interface RawAddon {
  id?: string;
  _id?: string;
  name?: string;
  description?: string;
  manifestUrl?: string;
  transportUrl?: string;
  icon?: string;
  logo?: string;
  categories?: (string | { name?: string })[];
  version?: string;
  author?: string;
  installs?: number;
  manifest?: {
    id?: string;
    name?: string;
    description?: string;
    logo?: string;
    version?: string;
    behaviorHints?: {
      configurable?: boolean;
      configurationRequired?: boolean;
    };
  };
  behaviorHints?: {
    configurable?: boolean;
    configurationRequired?: boolean;
  };
  configureUrl?: string;
}

function deriveConfigureUrl(manifestUrl: string, explicit?: string): string {
  if (explicit && /^https?:\/\//i.test(explicit)) return explicit;
  return manifestUrl.replace(/\/manifest\.json$/i, '/configure');
}

function mapRawAddon(raw: RawAddon): AddonEntry | null {
  const url = raw.manifestUrl ?? raw.transportUrl;
  const name = raw.name ?? raw.manifest?.name;
  if (!url || !name) return null;
  const normalizedUrl = normalizeAddonUrl(url);
  const hints = raw.behaviorHints ?? raw.manifest?.behaviorHints;
  const knownConfigurable = /torrentio|comet|mediafusion|jackettio|knightcrawler|annatar|subdl|orion|debrid/i.test(
    `${name} ${normalizedUrl}`,
  );
  const configurable = Boolean(
    hints?.configurable || hints?.configurationRequired || raw.configureUrl || knownConfigurable,
  );
  const cats = (raw.categories ?? [])
    .map((c) => (typeof c === 'string' ? c : c.name ?? ''))
    .filter(Boolean);
  return {
    id: raw.id ?? raw._id ?? raw.manifest?.id ?? normalizedUrl,
    name,
    description: raw.description ?? raw.manifest?.description ?? '',
    manifestUrl: normalizedUrl,
    icon: raw.icon ?? raw.logo ?? raw.manifest?.logo,
    categories: cats,
    version: raw.version ?? raw.manifest?.version,
    author: raw.author,
    stremioCount: raw.installs,
    configurable,
    configureUrl: configurable ? deriveConfigureUrl(normalizedUrl, raw.configureUrl) : undefined,
  };
}

export async function loadAddonDirectory(forceRefresh = false): Promise<DirectoryData> {
  if (!forceRefresh) {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as DirectoryData;
        if (Date.now() - parsed.fetchedAt < CACHE_TTL_MS && parsed.addons.length > 0) {
          return { ...parsed, fromCache: true };
        }
      }
    } catch {
      // ignore cache errors
    }
  }

  try {
    const categoriesPromise = fetchTextSmart(CATEGORIES_API)
      .then((txt) => {
        const json = JSON.parse(txt) as unknown;
        const arr = Array.isArray(json)
          ? json
          : ((json as { categories?: unknown[]; data?: unknown[] }).categories ??
            (json as { data?: unknown[] }).data ??
            []);
        return arr
          .map((c) => {
            if (typeof c === 'string') return { id: c, name: c };
            const obj = c as { id?: string; slug?: string; name?: string };
            const name = obj.name ?? obj.slug ?? obj.id ?? '';
            return name ? { id: obj.slug ?? obj.id ?? name, name } : null;
          })
          .filter((x): x is AddonCategory => x !== null);
      })
      .catch(() => FALLBACK_CATEGORIES);

    const addons: AddonEntry[] = [];
    const seen = new Set<string>();
    const MAX_PAGES = 15;

    for (let page = 1; page <= MAX_PAGES; page++) {
      const text = await fetchTextSmart(`${ADDONS_API}?page=${page}`);
      const json = JSON.parse(text) as {
        addons?: RawAddon[];
        data?: RawAddon[];
        results?: RawAddon[];
        next?: string | null;
        totalPages?: number;
        meta?: { totalPages?: number; page?: number };
        pagination?: { totalPages?: number; hasNextPage?: boolean; page?: number };
      } | RawAddon[];

      const list = Array.isArray(json)
        ? json
        : (json.addons ?? json.data ?? json.results ?? []);

      if (list.length === 0) break;

      for (const raw of list) {
        const mapped = mapRawAddon(raw);
        if (mapped && !seen.has(mapped.manifestUrl)) {
          seen.add(mapped.manifestUrl);
          addons.push(mapped);
        }
      }

      if (!Array.isArray(json)) {
        const totalPages = json.pagination?.totalPages ?? json.totalPages ?? json.meta?.totalPages;
        if (totalPages && page >= totalPages) break;
        if (json.pagination?.hasNextPage === false) break;
        if (json.next === null) break;
      }
    }

    const categories = await categoriesPromise;
    if (addons.length === 0) {
      throw new Error('Empty directory response');
    }

    const result: DirectoryData = {
      addons,
      categories: categories.length > 0 ? categories : FALLBACK_CATEGORIES,
      fromCache: false,
      isFallback: false,
      fetchedAt: Date.now(),
    };

    try {
      const compact: DirectoryData = {
        ...result,
        addons: result.addons.map((a) => ({
          id: a.id,
          name: a.name,
          description: a.description.slice(0, 120),
          manifestUrl: a.manifestUrl,
          icon: a.icon,
          categories: a.categories.slice(0, 4),
          stremioCount: a.stremioCount,
          configurable: a.configurable,
          configureUrl: a.configureUrl,
        })),
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(compact));
    } catch {
      // ignore quota errors
    }

    return result;
  } catch {
    return {
      addons: FALLBACK_ADDONS,
      categories: FALLBACK_CATEGORIES,
      fromCache: false,
      isFallback: true,
      fetchedAt: Date.now(),
    };
  }
}
