// SPDX-License-Identifier: MIT OR Apache-2.0

import { fetchUrlBytes, fetchUrlText } from '../ipc';
import { normalizeAddonUrl } from './addonDirectory';

export interface RemoteSubtitle {
  id: string;
  lang: string;
  langLabel: string;
  url: string;
  addonName: string;
  fileName?: string | undefined;
  isArabic: boolean;
  isBest: boolean;
  matchScore: number;
}

const BUILTIN_SUBTITLE_ADDONS = [
  'https://opensubtitles-v3.strem.io/manifest.json',
  'https://opensubtitlesv3-pro.dexter21767.com/manifest.json',
  'https://subdl.strem.top/manifest.json',
];

export function isPersianOrUrduLang(lang: string): boolean {
  const l = lang.trim().toLowerCase();
  if (!l) return false;
  return (
    l === 'fa' ||
    l === 'fas' ||
    l === 'per' ||
    l === 'pes' ||
    l === 'farsi' ||
    l === 'persian' ||
    l.startsWith('fa-') ||
    l.startsWith('fa_') ||
    l.includes('فارسی') ||
    l === 'ur' ||
    l === 'urd' ||
    l === 'urdu' ||
    l.startsWith('ur-') ||
    l.startsWith('ur_') ||
    l.includes('اردو')
  );
}

export function isArabicLang(lang: string): boolean {
  const l = lang.trim().toLowerCase();
  if (!l || isPersianOrUrduLang(l)) return false;
  return (
    l === 'ar' ||
    l === 'ara' ||
    l === 'arabic' ||
    l.startsWith('ar-') ||
    l.startsWith('ar_') ||
    l.includes('العربية') ||
    l.includes('عربي')
  );
}

/**
 * Detects Persian or Urdu subtitle text mislabeled as Arabic (`ara`/`ar`).
 * Checks for Persian/Urdu-only letters (گ چ پ ژ ک ی and Urdu variants),
 * the Persian `می‌` / `نمی‌` prefix, and high-frequency Persian stopwords.
 */
export function isLikelyPersianOrUrduText(text: string): boolean {
  const sample = text.slice(0, 12000);
  if (!sample.trim()) return false;

  // Hard Persian/Urdu letters that never appear in standard Arabic subtitles
  const hardPersianMatches = sample.match(/[\u067E\u0686\u0698\u06AF\u06A9\u06CC\u06BE\u06BA\u06D2\u06C1\u0691\u0688\u0679]/g);
  const hardCount = hardPersianMatches?.length ?? 0;

  // Persian verb prefix `می‌` / `نمی‌` (with ZWNJ \u200C or space before common verbs)
  const miPrefixMatches = sample.match(/(?:^|[\s\n])ن?می[\u200C\u200B](?=[\u0600-\u06FF])/g);
  const miCount = miPrefixMatches?.length ?? 0;

  // High-frequency Persian words that do not occur with this grammar in Arabic
  const persianWords = sample.match(
    /(?:^|[\s.,!?،؟«»"'\n])(است|هست|نیست|نيست|میشه|بشه|خیلی|اینجا|اونجا|دیگه|چطور|چرا|می‌تونی|نمی‌تونی|باشه|دارم|داری|داره|کردن|کردم|بگو|بیا|برو)(?=$|[\s.,!?،؟«»"'\n])/g,
  );
  const wordCount = persianWords?.length ?? 0;

  if (hardCount >= 3 || miCount >= 2 || wordCount >= 3) {
    return true;
  }

  // Fallback ratio check for very short samples
  const arabicScriptChars = sample.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  if (arabicScriptChars >= 20 && (hardCount + miCount) / arabicScriptChars > 0.04) {
    return true;
  }

  return false;
}

/**
 * Detects non-Arabic subtitles (e.g. Czech, Polish, English) mislabeled as Arabic.
 * Rejects text that lacks meaningful Arabic script or is dominated by Latin/diacritic letters.
 */
export function isMislabeledArabicSubtitle(text: string): boolean {
  const sample = text.slice(0, 12000);
  if (!sample.trim()) return true;
  if (isLikelyPersianOrUrduText(sample)) return true;

  const arabicChars = sample.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const latinChars = sample.match(/[A-Za-z\u00C0-\u024F]/g)?.length ?? 0;
  // Require meaningful Arabic content and prevent predominantly Latin (Czech/Polish/English) files
  if (arabicChars < 15) return true;
  if (latinChars > arabicChars * 1.5) return true;
  return false;
}

const RELEASE_TOKENS = [
  '2160p',
  '4k',
  'uhd',
  '1080p',
  '720p',
  '480p',
  'web-dl',
  'webdl',
  'webrip',
  'bluray',
  'bdrip',
  'brrip',
  'remux',
  'hdrip',
  'yts',
  'rarbg',
  'eztv',
  'x265',
  'hevc',
  'x264',
  'h264',
  'h265',
  'hdr',
];

export function scoreSubtitleMatch(
  candidateText: string,
  releaseName?: string | null,
): number {
  if (!releaseName) return 0;
  const rel = releaseName.toLowerCase();
  const cand = candidateText.toLowerCase();
  let score = 0;

  for (const tok of RELEASE_TOKENS) {
    if (rel.includes(tok) && cand.includes(tok)) {
      if (tok === '2160p' || tok === '1080p' || tok === '720p') {
        score += 30;
      } else if (tok === 'web-dl' || tok === 'webdl' || tok === 'bluray' || tok === 'remux') {
        score += 25;
      } else {
        score += 10;
      }
    }
  }

  // Bonus for matching release group or filename words (>= 4 chars)
  const relWords = rel
    .split(/[\s._\-\[\]()]+/)
    .filter((w) => w.length >= 4 && !RELEASE_TOKENS.includes(w));
  for (const w of relWords) {
    if (cand.includes(w)) score += 3;
  }

  return score;
}

export function sortAndMarkSubtitles(
  subs: RemoteSubtitle[],
  releaseName?: string | null,
): RemoteSubtitle[] {
  const scored = subs.map((s) => ({
    ...s,
    isBest: false,
    matchScore: s.isArabic
      ? scoreSubtitleMatch(`${s.id} ${s.fileName ?? ''} ${s.url}`, releaseName)
      : 0,
  }));

  scored.sort((a, b) => {
    if (a.isArabic !== b.isArabic) return a.isArabic ? -1 : 1;
    if (a.isArabic && b.isArabic && a.matchScore !== b.matchScore) {
      return b.matchScore - a.matchScore;
    }
    return a.langLabel.localeCompare(b.langLabel);
  });

  if (scored[0]?.isArabic) {
    scored[0].isBest = true;
  }

  return scored;
}

function formatLangLabel(lang: string): string {
  const l = lang.trim().toLowerCase();
  if (isArabicLang(l)) return 'العربية (Arabic)';
  if (isPersianOrUrduLang(l)) {
    return l.startsWith('ur') || l === 'urd' || l === 'urdu' ? 'اردو (Urdu)' : 'فارسی (Persian)';
  }
  if (l === 'en' || l === 'eng') return 'English';
  if (l === 'fr' || l === 'fre' || l === 'fra') return 'Français';
  if (l === 'es' || l === 'spa') return 'Español';
  if (l === 'de' || l === 'ger' || l === 'deu') return 'Deutsch';
  if (l === 'tr' || l === 'tur') return 'Türkçe';
  return lang.toUpperCase() || 'Unknown';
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

export async function fetchBytesSmart(url: string): Promise<Uint8Array> {
  try {
    const arr = await fetchUrlBytes(url);
    return new Uint8Array(arr);
  } catch {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
}

interface SubManifest {
  resources?: (string | { name?: string })[];
}

function supportsSubtitlesResource(manifest: SubManifest): boolean {
  if (!manifest.resources || manifest.resources.length === 0) return false;
  return manifest.resources.some((r) => (typeof r === 'string' ? r === 'subtitles' : r.name === 'subtitles'));
}

function isKnownStreamOnlyAddon(url: string): boolean {
  return /torrentio|comet|mediafusion|knightcrawler|annatar|jackettio|cinemeta|cyberflix/i.test(url);
}

export async function fetchStremioSubtitles(
  installedAddons: string[],
  mediaType: 'movie' | 'tv',
  imdbId: string | null | undefined,
  season = 1,
  episode = 1,
  releaseName?: string | null,
): Promise<RemoteSubtitle[]> {
  if (!imdbId) return [];

  const urls = Array.from(
    new Set([...BUILTIN_SUBTITLE_ADDONS, ...installedAddons].map((u) => normalizeAddonUrl(u))),
  );
  const stremioType = mediaType === 'tv' ? 'series' : 'movie';
  const subId = mediaType === 'tv' ? `${imdbId}:${season}:${episode}` : imdbId;

  const list: RemoteSubtitle[] = [];
  const seenUrls = new Set<string>();

  await Promise.allSettled(
    urls.map(async (manifestUrl) => {
      if (isKnownStreamOnlyAddon(manifestUrl)) return;

      const base = manifestUrl.replace(/\/manifest\.json$/i, '');
      const addonName = base.includes('opensubtitlesv3-pro')
        ? 'OpenSubtitles Pro'
        : base.includes('opensubtitles')
          ? 'OpenSubtitles v3'
          : base.includes('subdl')
            ? 'SubDL'
            : base.includes('podnapisi')
              ? 'Podnapisi'
              : base.includes('subscene')
                ? 'Subscene'
                : base.replace(/^https?:\/\//, '').split('/')[0] ?? 'Addon';

      try {
        const manifestRaw = await fetchTextSmart(manifestUrl);
        const manifest = JSON.parse(manifestRaw) as SubManifest;
        if (!supportsSubtitlesResource(manifest)) return;
      } catch {
        if (!base.includes('opensubtitles') && !base.includes('subdl')) {
          return;
        }
      }

      const endpoint = `${base}/subtitles/${stremioType}/${encodeURIComponent(subId)}.json`;
      try {
        const raw = await fetchTextSmart(endpoint);
        const parsed = JSON.parse(raw) as {
          subtitles?: { id?: string; url?: string; lang?: string; name?: string; title?: string }[];
        };
        for (const sub of parsed.subtitles ?? []) {
          if (!sub.url || seenUrls.has(sub.url)) continue;
          seenUrls.add(sub.url);
          const lang = sub.lang ?? 'und';
          // Exclude Persian/Urdu entirely from Arabic auto-selection
          const isAr = isArabicLang(lang);
          list.push({
            id: sub.id ?? sub.url,
            lang,
            langLabel: formatLangLabel(lang),
            url: sub.url,
            addonName,
            fileName: sub.name ?? sub.title,
            isArabic: isAr,
            isBest: false,
            matchScore: 0,
          });
        }
      } catch {
        // quiet fallback
      }
    }),
  );

  return sortAndMarkSubtitles(list, releaseName);
}

/**
 * Decodes subtitle bytes as UTF-8, automatically falling back to Windows-1256
 * (Arabic legacy encoding) when invalid UTF-8 sequences are detected.
 */
export function decodeSubtitleBytes(bytes: Uint8Array): string {
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true });
    return utf8.decode(bytes);
  } catch {
    try {
      const win1256 = new TextDecoder('windows-1256');
      return win1256.decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

/** Converts .srt (or already-.vtt) subtitle text into clean WEBVTT text. */
export function srtToVtt(raw: string): string {
  const clean = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (clean.startsWith('WEBVTT')) {
    return clean + '\n';
  }
  const blocks = clean.split(/\n{2,}/);
  const out: string[] = ['WEBVTT', ''];

  for (const block of blocks) {
    const lines = block.split('\n');
    if (lines.length === 0) continue;
    let idx = 0;
    if (/^\d+$/.test((lines[0] ?? '').trim())) {
      idx = 1;
    }
    const timeLine = lines[idx];
    if (!timeLine || !timeLine.includes('-->')) continue;
    const vttTime = timeLine.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    out.push(vttTime);
    for (let i = idx + 1; i < lines.length; i++) {
      out.push(lines[i] ?? '');
    }
    out.push('');
  }

  return out.join('\n');
}

function parseVttTimestamp(ts: string): number {
  const m = ts.trim().match(/^(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})$/);
  if (!m) return 0;
  const h = Number(m[1] ?? '0');
  const min = Number(m[2] ?? '0');
  const s = Number(m[3] ?? '0');
  const ms = Number(m[4] ?? '0');
  return h * 3600 + min * 60 + s + ms / 1000;
}

function formatVttTimestamp(secs: number): string {
  const clamped = Math.max(0, secs);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  const pad2 = (n: number): string => String(n).padStart(2, '0');
  const pad3 = (n: number): string => String(n).padStart(3, '0');
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}.${pad3(ms)}`;
}

/** Shifts all WEBVTT cue timestamps by `offsetSecs` and applies vertical line position. */
export function applyVttOffset(
  vttText: string,
  offsetSecs: number,
  position: 'low' | 'default' | 'high' = 'default',
): string {
  const lineSetting = position === 'high' ? ' line:78%' : position === 'low' ? ' line:94%' : ' line:86%';
  return vttText.replace(
    /((?:\d+:)?\d{2}:\d{2}\.\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}\.\d{3})([^\n]*)/g,
    (_, start: string, end: string, rest: string) => {
      const s =
        Math.abs(offsetSecs) < 0.001
          ? start
          : formatVttTimestamp(parseVttTimestamp(start) + offsetSecs);
      const e =
        Math.abs(offsetSecs) < 0.001
          ? end
          : formatVttTimestamp(parseVttTimestamp(end) + offsetSecs);
      const cleanRest = rest.replace(/\s*line:\S+/g, '').trimEnd();
      return `${s} --> ${e}${cleanRest}${lineSetting}`;
    },
  );
}

export function createVttBlobUrl(vttText: string): string {
  const blob = new Blob([vttText], { type: 'text/vtt;charset=utf-8' });
  return URL.createObjectURL(blob);
}
