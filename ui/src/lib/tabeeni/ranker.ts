// SPDX-License-Identifier: MIT OR Apache-2.0

import type { SearchResultDto } from '../bindings/SearchResultDto';

export interface RawStremioStream {
  name?: string | undefined;
  title?: string | undefined;
  description?: string | undefined;
  url?: string | undefined;
  infoHash?: string | undefined;
  fileIdx?: number | undefined;
  sources?: string[] | undefined;
  behaviorHints?: {
    bingeGroup?: string | undefined;
    filename?: string | undefined;
    videoSize?: number | undefined;
  } | undefined;
}

export interface RankedStream {
  id: string;
  addonName: string;
  title: string;
  subtitle: string;
  quality: '4K' | '1080p' | '720p' | '480p' | 'SD';
  qualityScore: number;
  cached: boolean;
  seeders: number;
  sizeBytes: number;
  sizeLabel: string;
  infoHash?: string | undefined;
  magnetUrl?: string | undefined;
  directUrl?: string | undefined;
  watchScore: number;
  autoBestPick: boolean;
}

const FAKE_PATTERNS: RegExp[] = [
  /kindly\s+configure\s+this\s+addon/i,
  /please\s+configure\s+this\s+addon/i,
  /configure\s+this\s+addon/i,
  /not\s+configured/i,
  /invalid\s+(api\s*)?token/i,
  /api\s*key\s*required/i,
  /missing\s+api\s*key/i,
  /debrid\s+account\s+required/i,
  /unauthorized/i,
  /subscription\s+expired/i,
];

export function isFakeConfigMessage(text: string): boolean {
  return FAKE_PATTERNS.some((rx) => rx.test(text));
}

function parseQuality(text: string): { label: RankedStream['quality']; score: number } {
  if (/2160p|\b4k\b|\buhd\b/i.test(text)) return { label: '4K', score: 4 };
  if (/1080p|\bfhd\b/i.test(text)) return { label: '1080p', score: 3 };
  if (/720p|\bhd\b/i.test(text)) return { label: '720p', score: 2 };
  if (/480p/i.test(text)) return { label: '480p', score: 1 };
  return { label: 'SD', score: 0 };
}

function parseCached(text: string): boolean {
  return /\[(?:rd|ad|pm|dl|tb|oc)\+\]|⚡|cached/i.test(text);
}

function parseSeeders(text: string): number {
  const m =
    text.match(/👤\s*(\d+)/) ??
    text.match(/\bseed(?:er)?s?\s*[:=]?\s*(\d+)/i) ??
    text.match(/\bS\s*:\s*(\d+)/);
  return m?.[1] ? Number(m[1]) : 0;
}

function parseSize(text: string, hintBytes?: number): { bytes: number; label: string } {
  if (hintBytes && hintBytes > 0) {
    const gb = hintBytes / (1024 * 1024 * 1024);
    return {
      bytes: hintBytes,
      label: gb >= 1 ? `${gb.toFixed(2)} GB` : `${(hintBytes / (1024 * 1024)).toFixed(0)} MB`,
    };
  }
  const m = text.match(/(\d+(?:\.\d+)?)\s*(GB|GiB|MB|MiB)/i);
  if (!m?.[1] || !m[2]) return { bytes: 0, label: '' };
  const val = Number(m[1]);
  const unit = m[2].toUpperCase();
  const bytes = unit.startsWith('G') ? val * 1024 * 1024 * 1024 : val * 1024 * 1024;
  return { bytes, label: `${val} ${unit.startsWith('G') ? 'GB' : 'MB'}` };
}

const CYRILLIC_RE = /[\u0400-\u04FF]/;
const RUSSIAN_TRACKER_RE =
  /\b(noname[\s.-]*club|nnm[\s.-]*club|nnmclub|rutracker|lostfilm|alexfilm|amedia|kravec|hdrezka|rudub|ren-?tv|newstudio|baibako|jaskier|sdi|foxlife)\b/i;
const RUS_OR_DUB_TOKEN_RE = /\b(rus|russian|dub)\b/i;
const SUBTITLE_ONLY_RUS_RE = /\b(?:subs?|subtitles?)\b[^|\n]*\brus\b/i;

function computeLanguagePenalty(text: string, originalLanguage?: string): number {
  const lang = (originalLanguage ?? 'en').toLowerCase();
  const hasCyrillic = CYRILLIC_RE.test(text);
  const hasRussianTracker = RUSSIAN_TRACKER_RE.test(text);
  const isMultiOrEng = /\b(multi|dual[\s.-]?audio|eng|english)\b/i.test(text);
  const hasRusOrDubToken =
    RUS_OR_DUB_TOKEN_RE.test(text) && !SUBTITLE_ONLY_RUS_RE.test(text);
  const foreignDub =
    /\b(hindi|tamil|telugu|malayalam|kannada|bengali|punjabi|marathi|rus|russian|french|truefrench|vff|spanish|latino|castellano|italiano|ita|german|deutsch|turkish|dubbed)\b/i.test(
      text,
    );

  // Hard penalty for actual Cyrillic / Russian trackers, or RUS/DUB when original language
  // is not Russian and there is no English / dual-audio track indicator.
  // Never penalize `Multi-Sub` on English releases or English-dubbed anime (`ENG DUB`).
  if (lang !== 'ru') {
    if (hasCyrillic || hasRussianTracker) {
      return -5000;
    }
    if (hasRusOrDubToken && !isMultiOrEng) {
      return -5000;
    }
  }

  if (lang === 'en') {
    if (foreignDub && !isMultiOrEng) return -3500;
    let bonus = 0;
    if (/\benglish\b/i.test(text)) bonus += 80;
    if (!hasCyrillic && !foreignDub && /\b(web-?dl|bluray|blu-ray|webrip)\b/i.test(text)) {
      bonus += 250;
    }
    return bonus;
  } else if (lang === 'ja') {
    if (
      /\b(hindi|tamil|telugu|rus|russian|french|truefrench|spanish|latino|italiano|german)\b/i.test(
        text,
      ) &&
      !isMultiOrEng
    ) {
      return -2000;
    }
    if (/\b(dual[\s.-]?audio|jpn|japanese)\b/i.test(text)) return 100;
  } else if (foreignDub && !isMultiOrEng) {
    return -800;
  }
  return 0;
}

function computeStreamWatchScore(params: {
  cached: boolean;
  qualityScore: number;
  seeders: number;
  sizeBytes: number;
  text: string;
  originalLanguage?: string | undefined;
  camera?: boolean;
  suspectSize?: boolean;
  isSeasonPack?: boolean;
}): number {
  let score = 0;
  if (params.cached) score += 5000;
  score += params.qualityScore * 300;
  // Stronger seeder weighting for uncached P2P so fast healthy swarms beat dead giant files.
  const seederWeight = params.cached ? 120 : 280;
  score += Math.min(850, Math.log10(Math.max(0, params.seeders) + 1) * seederWeight);

  const isRemux = /\b(bd)?remux\b/i.test(params.text);
  if (isRemux) {
    score += params.cached ? 90 : -350;
  } else if (/bluray|blu-ray/i.test(params.text)) {
    score += 90;
  } else if (/web-?dl|webrip/i.test(params.text)) {
    score += 80;
  }

  if (/\b(av1|dovi|dolby[\s.-]*vision)\b/i.test(params.text) && !params.cached) {
    score -= 250;
  } else if (/x265|hevc|h\.?265/i.test(params.text)) {
    score += 50;
  } else if (/x264|h\.?264/i.test(params.text)) {
    score += 60;
  }

  score += computeLanguagePenalty(params.text, params.originalLanguage);

  const gb = params.sizeBytes / (1024 * 1024 * 1024);
  if (params.sizeBytes > 0 && gb < 0.15) score -= 400; // tiny fake/sample
  if (!params.cached && params.sizeBytes > 0) {
    const giantThreshold = params.isSeasonPack ? 40 : 15;
    if (gb > giantThreshold && params.seeders < 20) {
      score -= 1400;
    } else if (gb > 35 && params.seeders < 50) {
      score -= 600;
    }
  }
  if (gb > 70) score -= 350;
  if (params.camera || /\b(cam|ts|telesync|hdcam)\b/i.test(params.text)) score -= 1200;
  if (params.suspectSize) score -= 800;
  return score;
}

export interface RankMatchContext {
  season?: number | undefined;
  episode?: number | undefined;
  year?: string | undefined;
}

function computeEpisodeYearScore(text: string, ctx?: RankMatchContext): number {
  if (!ctx) return 0;
  let score = 0;

  if (typeof ctx.season === 'number' && typeof ctx.episode === 'number') {
    const seMatch =
      text.match(/\bs(\d{1,2})[._\s-]*e(\d{1,3})(?!\d)/i) ??
      text.match(/\b(\d{1,2})x(\d{1,3})(?!\d)/i);
    if (seMatch?.[1] && seMatch?.[2]) {
      const s = Number(seMatch[1]);
      const e = Number(seMatch[2]);
      if (s === ctx.season && e === ctx.episode) {
        score += 600;
      } else if (s !== ctx.season) {
        score -= 4000;
      } else if (e !== ctx.episode) {
        score -= 3000;
      }
    } else {
      const seasonPack = text.match(/\b(?:season|s)[._\s-]*(\d{1,2})(?!\d)/i);
      if (seasonPack?.[1]) {
        const s = Number(seasonPack[1]);
        if (s === ctx.season) score += 200;
        else score -= 4000;
      }
    }
  }

  const targetYear = ctx.year ? Number(ctx.year.slice(0, 4)) : 0;
  if (Number.isFinite(targetYear) && targetYear >= 1900) {
    const yearMatches = text.match(/\b(19\d{2}|20\d{2})\b/g);
    if (yearMatches && yearMatches.length > 0) {
      const years = yearMatches.map(Number);
      if (years.includes(targetYear)) {
        score += 300;
      } else if (years.some((y) => Math.abs(y - targetYear) >= 2)) {
        score -= 2200;
      }
    }
  }

  return score;
}

export function rankEmberglowResults(
  results: SearchResultDto[],
  originalLanguage?: string,
  matchContext?: RankMatchContext,
): SearchResultDto[] {
  const scored = results.map((r) => {
    const res = r.quality.resolution ?? '';
    const qScore =
      res === '2160p' ? 4 : res === '1080p' ? 3 : res === '720p' ? 2 : res === '480p' ? 1 : 0;
    const text = `${r.title} ${r.quality.label}`;
    const isSeasonPack = /\b(season|complete)\b/i.test(text) && !/\bs\d{1,2}e\d{1,3}\b/i.test(text);
    let score = computeStreamWatchScore({
      cached: false,
      qualityScore: qScore,
      seeders: r.seeders ?? 0,
      sizeBytes: r.sizeBytes ?? 0,
      text,
      originalLanguage,
      camera: r.quality.camera,
      suspectSize: r.quality.suspectSize,
      isSeasonPack,
    });
    score += computeEpisodeYearScore(text, matchContext);
    if (r.bestPick) score += 250;
    if (r.suspicious) score -= 600;
    return { r, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.r);
}
export function infoHashToMagnet(infoHash: string, title?: string, sources?: string[]): string {
  const dn = title ? `&dn=${encodeURIComponent(title)}` : '';
  const tr = (sources ?? [])
    .filter((s) => s.startsWith('tracker:'))
    .map((s) => `&tr=${encodeURIComponent(s.slice('tracker:'.length))}`)
    .join('');
  return `magnet:?xt=urn:btih:${infoHash.trim()}${dn}${tr}`;
}

export function rankStremioStreams(
  items: { addonName: string; stream: RawStremioStream }[],
  originalLanguage?: string,
  matchContext?: RankMatchContext,
): RankedStream[] {
  const ranked: RankedStream[] = [];

  for (let i = 0; i < items.length; i++) {
    const entry = items[i];
    if (!entry) continue;
    const { addonName, stream } = entry;
    const fullText = [stream.name ?? '', stream.title ?? '', stream.description ?? '']
      .filter(Boolean)
      .join(' | ');

    if (isFakeConfigMessage(fullText)) {
      continue;
    }

    if (!stream.infoHash && !stream.url) {
      continue;
    }

    const q = parseQuality(fullText);
    const cached = parseCached(fullText);
    const seeders = parseSeeders(fullText);
    const size = parseSize(fullText, stream.behaviorHints?.videoSize);

    const magnetUrl = stream.infoHash
      ? infoHashToMagnet(stream.infoHash, stream.behaviorHints?.filename ?? stream.title, stream.sources)
      : stream.url?.startsWith('magnet:')
        ? stream.url
        : undefined;

    const isSeasonPack =
      /\b(season|complete)\b/i.test(fullText) && !/\bs\d{1,2}e\d{1,3}\b/i.test(fullText);
    const watchScore =
      computeStreamWatchScore({
        cached,
        qualityScore: q.score,
        seeders,
        sizeBytes: size.bytes,
        text: fullText,
        originalLanguage,
        isSeasonPack,
      }) + computeEpisodeYearScore(fullText, matchContext);

    ranked.push({
      id: `${addonName}-${i}-${stream.infoHash ?? stream.url ?? ''}`,
      addonName,
      title: stream.name?.trim() || addonName,
      subtitle: (stream.title ?? stream.description ?? '').trim(),
      quality: q.label,
      qualityScore: q.score,
      cached,
      seeders,
      sizeBytes: size.bytes,
      sizeLabel: size.label,
      infoHash: stream.infoHash,
      magnetUrl,
      directUrl: magnetUrl ? undefined : stream.url,
      watchScore,
      autoBestPick: false,
    });
  }

  ranked.sort((a, b) => b.watchScore - a.watchScore);

  if (ranked[0]) {
    ranked[0].autoBestPick = true;
  }

  return ranked;
}
