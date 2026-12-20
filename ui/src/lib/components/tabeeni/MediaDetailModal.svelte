<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    addTorrentLink,
    cancelSearch,
    errorMessage,
    openLink,
    searchTorrentsProgressive,
    startStream,
    type SearchResultDto,
    type StreamInfo,
    type TorrentSummary,
  } from '../../ipc';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { hasAnyDebridKey, resolveDebridStream } from '../../tabeeni/debrid';
  import { fetchMultiRatings, type MultiRatings } from '../../tabeeni/mdblist';
  import { infoHashToMagnet, rankEmberglowResults, type RankedStream } from '../../tabeeni/ranker';
  import { queryStremioAddons } from '../../tabeeni/stremio';
  import { store, type ContinueItem, type MediaItem } from '../../tabeeni/store.svelte';
  import { watchParty } from '../../tabeeni/watchParty.svelte';
  import {
    fetchFullDetails,
    fetchSeasonEpisodes,
    type EpisodeItem,
    type FullMediaDetails,
  } from '../../tabeeni/tmdb';
  import PosterCard from './PosterCard.svelte';
  import type { PlayerMetadata } from './TabeeniPlayer.svelte';

  interface Props {
    item: MediaItem | null;
    torrentOnly?: boolean;
    initialSeason?: number | undefined;
    initialEpisode?: number | undefined;
    preferredInfoHash?: string | undefined;
    autoPlayNext?: boolean;
    onClose: () => void;
    onSelectItem?: (next: MediaItem) => void;
    onSelectPerson?: (personId: number, personName: string) => void;
    onStreamReady: (stream: StreamInfo, meta: PlayerMetadata) => void;
  }

  let {
    item,
    torrentOnly = false,
    initialSeason,
    initialEpisode,
    preferredInfoHash,
    autoPlayNext = false,
    onClose,
    onSelectItem,
    onSelectPerson,
    onStreamReady,
  }: Props = $props();

  const MAX_DISPLAY_STREAMS = 20;
  let autoPlayTriggered = false;

  let linkInput = $state('');
  let busy = $state(false);
  let err = $state<string | null>(null);
  let summary = $state<TorrentSummary | null>(null);

  let details = $state<FullMediaDetails | null>(null);
  let multiRatings = $state<MultiRatings | null>(null);
  let selectedSeason = $state(1);
  let selectedEpisode = $state(1);
  let episodes = $state<EpisodeItem[]>([]);
  let loadingEpisodes = $state(false);
  let trailerPopupOpen = $state(false);
  let castRow = $state<HTMLDivElement | null>(null);

  // Dual search state
  let searchTab = $state<'emberglow' | 'stremio'>('emberglow');
  let autoFallbackStremio = $state(true);
  let searchingEmberglow = $state(false);
  let searchingStremio = $state(false);
  let emberglowResults = $state<SearchResultDto[]>([]);
  let stremioResults = $state<RankedStream[]>([]);

  const favored = $derived(item ? store.isFavorite(item.id, item.mediaType) : false);
  const later = $derived(item ? store.isWatchLater(item.id, item.mediaType) : false);

  $effect(() => {
    trailerPopupOpen = false;
    emberglowResults = [];
    stremioResults = [];
    err = null;
    summary = null;

    if (!item || torrentOnly) {
      details = null;
      multiRatings = null;
      episodes = [];
      return;
    }

    const cwMatch = store.continueWatching.find(
      (c) => c.id === item.id && c.mediaType === item.mediaType,
    );
    autoPlayTriggered = false;
    selectedSeason = initialSeason ?? cwMatch?.season ?? 1;
    selectedEpisode = initialEpisode ?? cwMatch?.episode ?? 1;

    const currentItem = item;
    const lang = i18n.lang;
    fetchFullDetails(currentItem, lang).then((res) => {
      details = res;
      if (res.imdbId) {
        void fetchMultiRatings(res.imdbId).then((r) => (multiRatings = r));
      }
      if (currentItem.mediaType === 'tv') {
        const initialDefaultSeason = res.seasons[0]?.seasonNumber ?? selectedSeason;
        if (!initialSeason && !cwMatch?.season) selectedSeason = initialDefaultSeason;
        void loadEpisodes(currentItem.id, selectedSeason, lang);
      }
      // Auto-search streams immediately on modal open
      void runDualSearch(res.imdbId, res.originalLanguage).then(() => {
        if (autoPlayNext && !autoPlayTriggered && (emberglowResults.length > 0 || stremioResults.length > 0)) {
          autoPlayTriggered = true;
          playBestNow();
        }
      });
    });
  });

  async function loadEpisodes(tvId: number, seasonNum: number, lang: 'ar' | 'en'): Promise<void> {
    loadingEpisodes = true;
    try {
      episodes = await fetchSeasonEpisodes(tvId, seasonNum, lang);
    } finally {
      loadingEpisodes = false;
    }
  }

  onDestroy(() => {
    void cancelSearch().catch(() => undefined);
  });

  function scrollCast(dir: -1 | 1): void {
    if (!castRow) return;
    castRow.scrollBy({ left: 360 * (i18n.dir === 'rtl' ? -dir : dir), behavior: 'smooth' });
  }

  async function runDualSearch(explicitImdbId?: string | null, explicitOrigLang?: string): Promise<void> {
    if (!item) return;
    // Always use original English title + year/episode for Emberglow
    const q = item.originalTitle?.trim() || item.title.trim();
    if (!q) return;

    const imdbId = explicitImdbId ?? details?.imdbId ?? null;
    const origLang = explicitOrigLang ?? details?.originalLanguage;
    searchingEmberglow = true;
    emberglowResults = [];
    err = null;

    const categories = item.kind === 'anime' ? [5070] : item.mediaType === 'tv' ? [5000] : [2000];
    const epTag =
      item.mediaType === 'tv'
        ? `S${String(selectedSeason).padStart(2, '0')}E${String(selectedEpisode).padStart(2, '0')}`
        : item.year;
    const emberglowQuery = `${q} ${epTag}`.trim();

    const stremioPromise =
      imdbId && autoFallbackStremio
        ? runStremioSearch(imdbId, origLang)
        : Promise.resolve();

    // If Emberglow is slow (>3s) and has 0 results while Stremio already has streams, switch immediately.
    const slowFallbackTimer = setTimeout(() => {
      if (emberglowResults.length === 0 && stremioResults.length > 0 && autoFallbackStremio) {
        searchTab = 'stremio';
      }
    }, 3000);

    try {
      const matchCtx = {
        season: item.mediaType === 'tv' ? selectedSeason : undefined,
        episode: item.mediaType === 'tv' ? selectedEpisode : undefined,
        year: item.year,
      };
      const res = await searchTorrentsProgressive(
        emberglowQuery,
        (prog) => {
          emberglowResults = rankEmberglowResults(prog.response.results, origLang, matchCtx);
        },
        categories,
      );
      let merged = res.results;

      // Secondary anime query: fansub groups often use "Title 05" instead of "Title S01E05".
      if (item.kind === 'anime' && merged.length < 3) {
        const animeQuery = `${q} ${String(selectedEpisode).padStart(2, '0')}`.trim();
        try {
          const animeRes = await searchTorrentsProgressive(
            animeQuery,
            () => undefined,
            [5070],
          );
          const seenKeys = new Set(merged.map((x) => x.infoHash || x.key || x.title));
          const extra = animeRes.results.filter(
            (x) => !seenKeys.has(x.infoHash || x.key || x.title),
          );
          merged = [...merged, ...extra];
        } catch {
          // ignore secondary anime query errors
        }
      }

      emberglowResults = rankEmberglowResults(merged, origLang, matchCtx);
    } catch (e) {
      err = errorMessage(e);
    } finally {
      clearTimeout(slowFallbackTimer);
      searchingEmberglow = false;
    }

    await stremioPromise;

    if (emberglowResults.length === 0 && autoFallbackStremio && stremioResults.length > 0) {
      searchTab = 'stremio';
    }
  }

  async function runStremioSearch(explicitImdbId?: string | null, explicitOrigLang?: string): Promise<void> {
    const imdbId = explicitImdbId ?? details?.imdbId;
    if (!item || !imdbId) return;
    searchingStremio = true;
    stremioResults = [];
    try {
      stremioResults = await queryStremioAddons(
        store.sources.stremioAddons,
        item.mediaType,
        imdbId,
        selectedSeason,
        selectedEpisode,
        explicitOrigLang ?? details?.originalLanguage,
        item.year,
      );
    } catch {
      // ignore
    } finally {
      searchingStremio = false;
    }
  }

  const hasAnyStream = $derived(emberglowResults.length > 0 || stremioResults.length > 0);

  let partyShareMsg = $state<string | null>(null);

  function shareAndWatchTogether(): void {
    if (!item || !watchParty.connected) return;
    const topStremio = stremioResults[0];
    const topEmberglow = emberglowResults[0];
    const topHash = topStremio?.infoHash ?? topEmberglow?.infoHash ?? null;
    const topMagnet =
      topStremio?.magnetUrl ??
      topEmberglow?.magnet ??
      (topHash ? infoHashToMagnet(topHash, item.title) : null);
    const topDirectUrl = isDirectHttpUrl(topStremio?.directUrl) ? topStremio.directUrl : null;
    const sourceName = topStremio?.addonName ?? (topEmberglow ? 'Emberglow P2P' : null);

    watchParty.shareMedia({
      mediaItem: {
        id: item.id,
        mediaType: item.mediaType,
        kind: item.kind,
        title: item.title,
        originalTitle: item.originalTitle,
        overview: item.overview,
        posterUrl: item.posterUrl,
        backdropUrl: item.backdropUrl,
        rating: item.rating,
        year: item.year,
        genres: Array.isArray(item.genres) ? [...item.genres] : [],
        ...(item.accentColor !== undefined ? { accentColor: item.accentColor } : {}),
      },
      imdbId: details?.imdbId ?? null,
      season: item.mediaType === 'tv' ? selectedSeason : undefined,
      episode: item.mediaType === 'tv' ? selectedEpisode : undefined,
      infoHash: topHash,
      magnet: topMagnet,
      streamUrl: topDirectUrl,
      sourceName,
    });
    partyShareMsg =
      i18n.lang === 'ar'
        ? `تم إرسال "${item.title}" إلى الغرفة ${watchParty.roomCode}`
        : `Sent "${item.title}" to room ${watchParty.roomCode}`;
    setTimeout(() => {
      partyShareMsg = null;
    }, 3500);
    if (hasAnyStream) {
      playBestNow();
    }
  }

  function playBestNow(): void {
    const cwMatch = item
      ? store.continueWatching.find((c) => c.id === item.id && c.mediaType === item.mediaType)
      : undefined;
    const targetHash = (preferredInfoHash ?? cwMatch?.preferredInfoHash)?.toLowerCase();
    if (targetHash) {
      const stSaved = stremioResults.find((s) => s.infoHash?.toLowerCase() === targetHash);
      if (stSaved) {
        playStremioResult(stSaved);
        return;
      }
      const egSaved = emberglowResults.find((r) => r.infoHash?.toLowerCase() === targetHash);
      if (egSaved) {
        playEmberglowResult(egSaved);
        return;
      }
    }
    const topStremio = stremioResults[0];
    const topEmberglow = emberglowResults[0];
    if (topStremio?.cached) {
      playStremioResult(topStremio);
    } else if (topEmberglow) {
      playEmberglowResult(topEmberglow);
    } else if (topStremio) {
      playStremioResult(topStremio);
    }
  }

  let lastSourceLabel = $state<string>('Emberglow P2P');
  let lastQualityLabel = $state<string>('HD');
  let lastReleaseName = $state<string>('');
  let lastInfoHash = $state<string>('');

  function buildMeta(): PlayerMetadata {
    const cwMatch = item
      ? (store.continueWatching.find((c) => c.id === item.id && c.mediaType === item.mediaType) as
          | ContinueItem
          | undefined)
      : undefined;
    const currentIdx = episodes.findIndex((e) => e.episodeNumber === selectedEpisode);
    const epObj = currentIdx >= 0 ? episodes[currentIdx] : undefined;
    const nextEpObj =
      item?.mediaType === 'tv' && currentIdx >= 0 && currentIdx + 1 < episodes.length
        ? episodes[currentIdx + 1]
        : undefined;
    const epSuffix =
      item?.mediaType === 'tv'
        ? ` — S${String(selectedSeason).padStart(2, '0')}E${String(selectedEpisode).padStart(2, '0')}`
        : '';
    return {
      title: `${item?.title ?? summary?.name ?? 'Tabeeni Stream'}${epSuffix}`,
      backdropUrl: item?.backdropUrl ?? null,
      logoUrl: details?.logoUrl ?? null,
      sourceLabel: lastSourceLabel,
      qualityLabel: lastQualityLabel,
      releaseName: lastReleaseName || undefined,
      infoHash: lastInfoHash || undefined,
      imdbId: details?.imdbId ?? null,
      mediaType: item?.mediaType ?? 'movie',
      season: item?.mediaType === 'tv' ? selectedSeason : undefined,
      episode: item?.mediaType === 'tv' ? selectedEpisode : undefined,
      episodeTitle: epObj?.name,
      nextEpisode: nextEpObj?.episodeNumber,
      nextEpisodeTitle: nextEpObj?.name,
      mediaItem: item ?? undefined,
      resumeAt:
        cwMatch && (!cwMatch.season || (cwMatch.season === selectedSeason && cwMatch.episode === selectedEpisode))
          ? cwMatch.currentTime
          : undefined,
    };
  }

  function findEpisodeVideoFile(
    files: TorrentSummary['files'],
    season: number,
    episode: number,
  ): TorrentSummary['files'][number] | undefined {
    const s2 = String(season).padStart(2, '0');
    const e2 = String(episode).padStart(2, '0');
    const exactPatterns = [
      new RegExp(`s0?${season}[._\\s-]*e0?${episode}(?!\\d)`, 'i'),
      new RegExp(`\\b${season}x0?${episode}(?!\\d)`, 'i'),
      new RegExp(`\\bs${s2}e${e2}(?!\\d)`, 'i'),
    ];
    for (const re of exactPatterns) {
      const hit = files.find((f) => re.test(f.path));
      if (hit) return hit;
    }
    // Only allow seasonless Ep/E patterns if the path does not explicitly name a DIFFERENT season.
    const anySeasonRe = /\bs(\d{1,2})[._\s-]*e\d{1,3}|\b(\d{1,2})x\d{1,3}/i;
    const epOnlyPatterns = [
      new RegExp(`\\b(?:ep|episode)[._\\s-]*0?${episode}(?!\\d)`, 'i'),
      new RegExp(`(?:^|[._\\s\\-\\[])e${e2}(?!\\d)`, 'i'),
    ];
    for (const re of epOnlyPatterns) {
      const hit = files.find((f) => {
        if (!re.test(f.path)) return false;
        const m = f.path.match(anySeasonRe);
        if (!m) return true;
        return Number(m[1] ?? m[2]) === season;
      });
      if (hit) return hit;
    }
    return undefined;
  }

  function formatStreamError(reason: unknown): string {
    const raw = errorMessage(reason);
    const low = raw.toLowerCase();
    const isAr = i18n.lang === 'ar';
    if (low.includes('space') || low.includes('disk') || low.includes('enospc') || low.includes('quota')) {
      return isAr
        ? `مساحة القرص غير كافية لتشغيل هذه النسخة — فرّغ الكاش من الإعدادات أو اختر نسخة أصغر. (${raw})`
        : `Not enough disk space for this release — clear cache in Settings or pick a smaller file. (${raw})`;
    }
    if (low.includes('timeout') || low.includes('timed out') || low.includes('peer') || low.includes('seed') || low.includes('metadata')) {
      return isAr
        ? `تعذّر الاتصال بالمصادر (قلة Seeders أو انتهت المهلة) — جرّب نسخة أخرى من القائمة. (${raw})`
        : `Could not connect to enough peers (low seeders or timeout) — try another release. (${raw})`;
    }
    if (low.includes('read') || low.includes('io') || low.includes('corrupt')) {
      return isAr
        ? `تعذّرت قراءة ملف الفيديو — جرّب نسخة بديلة من القائمة. (${raw})`
        : `Failed to read the video stream — try an alternative release. (${raw})`;
    }
    return isAr
      ? `تعذّر تشغيل هذا المصدر — جرّب نسخة أخرى من القائمة. (${raw})`
      : `Could not play this source — try another release from the list. (${raw})`;
  }

  function withUiTimeout<T>(promise: Promise<T>, ms: number, msg: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([
      promise.finally(() => clearTimeout(timer)),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(msg)), ms);
      }),
    ]);
  }

  async function launchMagnetOrUrl(
    rawLink: string,
    sourceLabel = 'P2P Magnet',
    qualityLabel = 'HD',
    releaseName = '',
    infoHashHint = '',
  ): Promise<void> {
    const link = rawLink.trim();
    if (!link) return;
    lastSourceLabel = sourceLabel;
    lastQualityLabel = qualityLabel;
    lastReleaseName = releaseName;
    lastInfoHash = infoHashHint || (link.match(/btih:([a-fA-F0-9]{40})/i)?.[1]?.toLowerCase() ?? '');
    busy = true;
    err = null;
    summary = null;
    try {
      const res = await withUiTimeout(
        addTorrentLink(link),
        12_000,
        'timeout connecting to torrent metadata',
      );
      const videoFiles = res.files.filter((f) => f.kind === 'video');
      const firstVideo = videoFiles[0];
      if (videoFiles.length === 0) {
        err =
          i18n.lang === 'ar'
            ? 'لا يحتوي هذا التورنت على ملفات فيديو قابلة للتشغيل — جرّب نسخة أخرى.'
            : 'This torrent has no playable video files — try another release.';
      } else if (videoFiles.length === 1 && firstVideo) {
        const stream = await startStream(res.id, firstVideo.index);
        if (item) store.addHistory(item);
        onStreamReady(stream, buildMeta());
      } else {
        // Season Pack / multi-file torrent: strictly match the requested season & episode.
        const matchedEpisode =
          item?.mediaType === 'tv'
            ? findEpisodeVideoFile(videoFiles, selectedSeason, selectedEpisode)
            : undefined;
        if (matchedEpisode) {
          const stream = await startStream(res.id, matchedEpisode.index);
          if (item) store.addHistory(item);
          onStreamReady(stream, buildMeta());
        } else if (item?.mediaType === 'tv') {
          err =
            i18n.lang === 'ar'
              ? `هذا التورنت لا يحتوي على الحلقة المطلوبة (S${String(selectedSeason).padStart(2, '0')}E${String(selectedEpisode).padStart(2, '0')}) — جرّب نسخة أخرى من القائمة.`
              : `This torrent does not contain the requested episode (S${String(selectedSeason).padStart(2, '0')}E${String(selectedEpisode).padStart(2, '0')}) — try another release.`;
          summary = res;
        } else {
          summary = res;
          setTimeout(() => {
            document.querySelector('.files-list')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }, 80);
        }
      }
    } catch (e) {
      err = formatStreamError(e);
    } finally {
      busy = false;
    }
  }

  const CAM_RE = /\b(cam|hdcam|camrip|hdts|telesync|ts)\b/i;
  function isCamRelease(title: string): boolean {
    return CAM_RE.test(title);
  }

  function isDirectHttpUrl(url: string | null | undefined): url is string {
    return Boolean(url && /^https?:\/\//i.test(url.trim()));
  }

  function launchDirectHttpStream(
    rawUrl: string,
    sourceLabel: string,
    qualityLabel: string,
    releaseName: string,
  ): void {
    const url = rawUrl.trim();
    lastSourceLabel = sourceLabel;
    lastQualityLabel = qualityLabel;
    lastReleaseName = releaseName;
    busy = false;
    err = null;
    if (item) store.addHistory(item);
    onStreamReady(
      {
        streamId: 0,
        url,
        fileName: releaseName || item?.title || 'Direct Stream',
        length: 0,
        resumePositionSecs: null,
      },
      buildMeta(),
    );
  }

  function playEmberglowResult(r: SearchResultDto): void {
    const fallbackLink =
      r.link || r.magnet || (r.infoHash ? infoHashToMagnet(r.infoHash, r.title) : r.download);
    const qLabel = r.quality.resolution ?? (r.quality.label || 'HD');
    if (r.infoHash && hasAnyDebridKey(store.debrid)) {
      busy = true;
      void resolveDebridStream(r.infoHash, store.debrid)
        .then((debrid) => {
          if (isDirectHttpUrl(debrid?.url) && debrid) {
            launchDirectHttpStream(debrid.url, `${debrid.provider} (Cached)`, qLabel, r.title);
            return;
          }
          if (fallbackLink) {
            return launchMagnetOrUrl(fallbackLink, 'Emberglow P2P', qLabel, r.title);
          }
        })
        .catch(() => {
          if (fallbackLink) {
            void launchMagnetOrUrl(fallbackLink, 'Emberglow P2P', qLabel, r.title);
          }
        });
      return;
    }
    if (fallbackLink) void launchMagnetOrUrl(fallbackLink, 'Emberglow P2P', qLabel, r.title);
  }

  function playStremioResult(s: RankedStream): void {
    const releaseName = s.subtitle || s.title;
    if (isDirectHttpUrl(s.directUrl)) {
      launchDirectHttpStream(s.directUrl, s.addonName, s.quality, releaseName);
      return;
    }
    const fallbackLink =
      s.magnetUrl ?? (s.infoHash ? infoHashToMagnet(s.infoHash, releaseName) : undefined);
    if (s.infoHash && hasAnyDebridKey(store.debrid)) {
      busy = true;
      void resolveDebridStream(s.infoHash, store.debrid)
        .then((debrid) => {
          if (isDirectHttpUrl(debrid?.url) && debrid) {
            launchDirectHttpStream(
              debrid.url,
              `${debrid.provider} (Cached)`,
              s.quality,
              releaseName,
            );
            return;
          }
          if (fallbackLink) {
            return launchMagnetOrUrl(fallbackLink, s.addonName, s.quality, releaseName);
          }
        })
        .catch(() => {
          if (fallbackLink) {
            void launchMagnetOrUrl(fallbackLink, s.addonName, s.quality, releaseName);
          }
        });
      return;
    }
    if (fallbackLink) void launchMagnetOrUrl(fallbackLink, s.addonName, s.quality, releaseName);
  }

  async function playFile(fileIndex: number): Promise<void> {
    if (!summary) return;
    busy = true;
    err = null;
    try {
      const stream = await startStream(summary.id, fileIndex);
      if (item) store.addHistory(item);
      onStreamReady(stream, buildMeta());
    } catch (e) {
      const fallbackMsg =
        i18n.lang === 'ar'
          ? 'تعذّر تشغيل هذا المصدر — جرّب المصدر التالي من القائمة.'
          : 'Could not play this source — try the next one from the list.';
      err = `${fallbackMsg} (${errorMessage(e)})`;
    } finally {
      busy = false;
    }
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape') {
      if (trailerPopupOpen) {
        trailerPopupOpen = false;
      } else {
        onClose();
      }
    }
  }}
/>

<div class="modal-backdrop" onclick={onClose} role="presentation">
  <div
    class="modal-card"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.key === 'Escape' && onClose()}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <button type="button" class="close-btn" onclick={onClose} aria-label={i18n.t.close}>✕</button>

    {#if item && !torrentOnly}
      <div class="modal-hero">
        <div
          class="hero-backdrop"
          style:background-image={item.backdropUrl
            ? `url(${item.backdropUrl})`
            : item.posterUrl
              ? `url(${item.posterUrl})`
              : `linear-gradient(135deg, ${item.accentColor ?? '#b91c1c'}, #111114)`}
        ></div>

        <div class="modal-scrim"></div>

        <div class="modal-title-wrap">
          <div class="badges">
            <span>★ TMDB {item.rating.toFixed(1)}</span>
            {#if multiRatings?.imdb}
              <span class="ext-badge">IMDb {multiRatings.imdb}</span>
            {/if}
            {#if multiRatings?.rottenTomatoes}
              <span class="ext-badge">🍅 {multiRatings.rottenTomatoes}</span>
            {/if}
            {#if multiRatings?.metacritic}
              <span class="ext-badge">MC {multiRatings.metacritic}</span>
            {/if}
            <span>{item.year}</span>
            {#if details?.runtimeMins}
              <span>{details.runtimeMins} min</span>
            {/if}
            {#if details?.imdbId}
              <span class="imdb-pill">{details.imdbId}</span>
            {/if}
          </div>
          {#if details?.logoUrl}
            <img src={details.logoUrl} alt={item.title} class="modal-logo" />
          {:else}
            <h2>{item.title}</h2>
          {/if}
        </div>
      </div>

      <div class="modal-body">
        <p class="overview">{item.overview}</p>

        <div class="quick-actions">
          <button
            type="button"
            class="primary-btn"
            disabled={busy || (!hasAnyStream && (searchingEmberglow || searchingStremio))}
            onclick={() => (hasAnyStream ? playBestNow() : void runDualSearch())}
          >
            {#if searchingEmberglow || searchingStremio}
              <svg class="btn-icon spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke-opacity="0.28" />
                <path d="M21 12a9 9 0 0 0-9-9" stroke-linecap="round" />
              </svg>
              <span>{i18n.lang === 'ar' ? 'جاري جلب أفضل المصادر...' : 'Finding best streams...'}</span>
            {:else if hasAnyStream}
              <span>▶ {i18n.lang === 'ar' ? 'تشغيل الأفضل الآن' : 'Play Best Now'}</span>
            {:else}
              <span>⚡ {i18n.t.searchNow}</span>
            {/if}
          </button>
          <button type="button" class="action-btn" onclick={() => item && store.toggleFavorite(item)}>
            {favored ? '♥ ' + i18n.t.inFavorites : '♡ ' + i18n.t.addFavorite}
          </button>
          <button type="button" class="action-btn" onclick={() => item && store.toggleWatchLater(item)}>
            {later ? '✓ ' + i18n.t.inWatchLater : '+ ' + i18n.t.addWatchLater}
          </button>
          {#if details?.trailerKey}
            <button type="button" class="action-btn" onclick={() => (trailerPopupOpen = true)}>
              <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="m10 9 5 3-5 3V9Z" fill="currentColor" stroke="none" />
              </svg>
              <span>{i18n.lang === 'ar' ? 'الإعلان' : 'Trailer'}</span>
            </button>
          {/if}
          <button
            type="button"
            class="action-btn"
            disabled={searchingEmberglow || searchingStremio}
            onclick={() => void runDualSearch()}
          >
            ↻ {i18n.lang === 'ar' ? 'تحديث المصادر' : 'Refresh Sources'}
          </button>
          {#if watchParty.connected && watchParty.role === 'host'}
            <button
              type="button"
              class="party-btn"
              onclick={shareAndWatchTogether}
            >
              {i18n.lang === 'ar' ? 'إرسال للغرفة ومشاهدة معاً' : 'Share to Room & Watch'}
            </button>
          {/if}
        </div>

        {#if partyShareMsg}
          <p class="party-share-toast" role="status">{partyShareMsg}</p>
        {/if}

        {#if trailerPopupOpen && details?.trailerKey}
          <div class="trailer-modal-box">
            <div class="trailer-modal-head">
              <strong>
                <svg class="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m10 9 5 3-5 3V9Z" fill="currentColor" stroke="none" />
                </svg>
                <span>{item.title}</span>
              </strong>
              <div class="trailer-modal-btns">
                <button
                  type="button"
                  onclick={() =>
                    void openLink(`https://www.youtube.com/watch?v=${details?.trailerKey ?? ''}`)}
                >
                  {i18n.lang === 'ar' ? 'فتح في المتصفح ↗' : 'Open in Browser ↗'}
                </button>
                <button type="button" onclick={() => (trailerPopupOpen = false)}>✕</button>
              </div>
            </div>
            <button
              type="button"
              class="trailer-thumb-btn"
              onclick={() =>
                void openLink(`https://www.youtube.com/watch?v=${details?.trailerKey ?? ''}`)}
              aria-label={i18n.lang === 'ar' ? 'تشغيل الإعلان في المتصفح' : 'Watch trailer in browser'}
            >
              <img
                class="trailer-thumb-img"
                src={`https://img.youtube.com/vi/${details.trailerKey}/hqdefault.jpg`}
                alt={`${item.title} trailer`}
                loading="lazy"
              />
              <span class="trailer-thumb-scrim"></span>
              <span class="trailer-play-circle" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="currentColor" width="32" height="32">
                  <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14Z" />
                </svg>
              </span>
              <span class="trailer-thumb-hint">
                {i18n.lang === 'ar' ? 'انقر لمشاهدة الإعلان في المتصفح الافتراضي' : 'Click to watch trailer in your default browser'}
              </span>
            </button>
          </div>
        {/if}

        {#if item.mediaType === 'tv' && details && details.seasons.length > 0}
          <section class="seasons-box">
            <div class="seasons-head">
              <h3>{i18n.t.seasonsTitle}</h3>
              {#if details.seasons.length > 6}
                <select
                  class="season-select"
                  value={String(selectedSeason)}
                  onchange={(e) => {
                    const nextSeason = Number((e.currentTarget as HTMLSelectElement).value);
                    selectedSeason = nextSeason;
                    selectedEpisode = 1;
                    if (item) void loadEpisodes(item.id, nextSeason, i18n.lang);
                  }}
                >
                  {#each details.seasons as s (s.seasonNumber)}
                    <option value={String(s.seasonNumber)}>{s.name}</option>
                  {/each}
                </select>
              {:else}
                <div class="season-pills">
                  {#each details.seasons as s (s.seasonNumber)}
                    <button
                      type="button"
                      class:active={selectedSeason === s.seasonNumber}
                      onclick={() => {
                        selectedSeason = s.seasonNumber;
                        selectedEpisode = 1;
                        if (item) void loadEpisodes(item.id, s.seasonNumber, i18n.lang);
                      }}
                    >
                      {s.name}
                    </button>
                  {/each}
                </div>
              {/if}
            </div>

            {#if loadingEpisodes}
              <p class="muted">...</p>
            {:else if episodes.length > 0}
              <div class="episodes-list">
                {#each episodes as ep (ep.episodeNumber)}
                  <button
                    type="button"
                    class="ep-card"
                    class:selected={selectedEpisode === ep.episodeNumber}
                    onclick={() => {
                      selectedEpisode = ep.episodeNumber;
                      void runDualSearch();
                    }}
                  >
                    {#if ep.stillUrl}
                      <img src={ep.stillUrl} alt={ep.name} class="ep-still" loading="lazy" />
                    {:else}
                      <div class="ep-still-fallback">E{ep.episodeNumber}</div>
                    {/if}
                    <div class="ep-info">
                      <strong>{ep.episodeNumber}. {ep.name}</strong>
                      {#if ep.overview}
                        <p>{ep.overview}</p>
                      {/if}
                    </div>
                  </button>
                {/each}
              </div>
            {/if}
          </section>
        {/if}

        <!-- Dual Search Tabs (Emberglow Primary + Stremio Secondary) -->
        <section class="streams-panel">
          <div class="streams-head">
            <div class="tab-bar">
              <button
                type="button"
                class:active={searchTab === 'emberglow'}
                onclick={() => (searchTab = 'emberglow')}
              >
                {i18n.t.searchTabEmberglow} ({emberglowResults.length})
              </button>
              <button
                type="button"
                class:active={searchTab === 'stremio'}
                onclick={() => {
                  searchTab = 'stremio';
                  if (stremioResults.length === 0 && details?.imdbId) void runStremioSearch();
                }}
              >
                {i18n.t.searchTabStremio} ({stremioResults.length})
              </button>
            </div>
            <label class="fallback-toggle">
              <input type="checkbox" bind:checked={autoFallbackStremio} />
              <span>{i18n.t.autoFallbackStremio}</span>
            </label>
          </div>

          {#if err}
            <p class="err stream-err-banner" role="alert">{err}</p>
          {/if}

          {#if searchTab === 'emberglow'}
            {#if searchingEmberglow && emberglowResults.length === 0}
              <p class="muted">{i18n.lang === 'ar' ? 'جاري جلب أفضل المصادر...' : i18n.t.searchingStreams}</p>
            {:else if emberglowResults.length === 0}
              <p class="muted">{i18n.t.noStreamsFound}</p>
            {:else}
              <div class="stream-list">
                {#each emberglowResults.slice(0, MAX_DISPLAY_STREAMS) as r, idx (`eg-${r.key}-${idx}`)}
                  <div
                    class="stream-row"
                    class:best-pick={idx === 0}
                    role="button"
                    tabindex="0"
                    onclick={() => playEmberglowResult(r)}
                    onkeydown={(e) => e.key === 'Enter' && playEmberglowResult(r)}
                  >
                    <div class="s-main">
                      <div class="s-badges">
                        {#if idx === 0}
                          <span class="pick-badge">★ {i18n.lang === 'ar' ? 'الأفضل / Best Match' : 'Best Match'}</span>
                        {/if}
                        {#if isCamRelease(r.title)}
                          <span class="cam-badge">
                            {i18n.lang === 'ar' ? 'CAM — تصوير سينما' : 'CAM — Cinema Rip'}
                          </span>
                        {/if}
                        {#if r.quality.resolution}
                          <span class="q-badge">{r.quality.resolution}</span>
                        {/if}
                        {#if r.quality.source}
                          <span class="q-badge">{r.quality.source}</span>
                        {/if}
                        {#if r.quality.codec}
                          <span class="q-badge">{r.quality.codec}</span>
                        {/if}
                      </div>
                      <strong>{r.title}</strong>
                      {#if r.indexers.length > 0}
                        <span class="s-sub">{r.indexers.join(', ')}</span>
                      {/if}
                    </div>
                    <div class="s-meta">
                      <span>👤 {r.seeders ?? 0}</span>
                      <span>{r.sizeBytes ? `${(r.sizeBytes / (1024 * 1024 * 1024)).toFixed(2)} GB` : ''}</span>
                      <button
                        type="button"
                        class="pick-version-btn"
                        disabled={busy}
                        onclick={(e) => {
                          e.stopPropagation();
                          playEmberglowResult(r);
                        }}
                      >
                        {i18n.lang === 'ar' ? 'مشاهدة هذه النسخة' : 'Watch This'}
                      </button>
                    </div>
                  </div>
                {/each}
              </div>
              {#if emberglowResults.length > MAX_DISPLAY_STREAMS}
                <p class="streams-cap-note">
                  {i18n.lang === 'ar'
                    ? `يُعرض أفضل ${MAX_DISPLAY_STREAMS} من أصل ${emberglowResults.length}`
                    : `Showing top ${MAX_DISPLAY_STREAMS} of ${emberglowResults.length}`}
                </p>
              {/if}
            {/if}
          {:else}
            {#if searchingStremio}
              <p class="muted">{i18n.t.searchingStreams}</p>
            {:else if stremioResults.length === 0}
              <p class="muted">{i18n.t.noStreamsFound}</p>
            {:else}
              <div class="stream-list">
                {#each stremioResults.slice(0, MAX_DISPLAY_STREAMS) as s (s.id)}
                  <div
                    class="stream-row"
                    class:best-pick={s.autoBestPick}
                    role="button"
                    tabindex="0"
                    onclick={() => playStremioResult(s)}
                    onkeydown={(e) => e.key === 'Enter' && playStremioResult(s)}
                  >
                    <div class="s-main">
                      <div class="s-badges">
                        {#if s.autoBestPick}
                          <span class="pick-badge">★ {i18n.t.autoBestPick}</span>
                        {/if}
                        {#if s.cached}
                          <span class="cached-badge">⚡ {i18n.t.cachedBadge}</span>
                        {/if}
                        {#if isCamRelease(`${s.title} ${s.subtitle}`)}
                          <span class="cam-badge">
                            {i18n.lang === 'ar' ? 'CAM — تصوير سينما' : 'CAM — Cinema Rip'}
                          </span>
                        {/if}
                        <span class="q-badge">{s.quality}</span>
                      </div>
                      <strong>{s.title}</strong>
                      {#if s.subtitle}
                        <span class="s-sub">{s.subtitle}</span>
                      {/if}
                    </div>
                    <div class="s-meta">
                      {#if s.seeders > 0}
                        <span>👤 {s.seeders}</span>
                      {/if}
                      {#if s.sizeLabel}
                        <span>{s.sizeLabel}</span>
                      {/if}
                      <button
                        type="button"
                        class="pick-version-btn"
                        disabled={busy}
                        onclick={(e) => {
                          e.stopPropagation();
                          playStremioResult(s);
                        }}
                      >
                        {i18n.lang === 'ar' ? 'مشاهدة هذه النسخة' : 'Watch This'}
                      </button>
                    </div>
                  </div>
                {/each}
              </div>
              {#if stremioResults.length > MAX_DISPLAY_STREAMS}
                <p class="streams-cap-note">
                  {i18n.lang === 'ar'
                    ? `يُعرض أفضل ${MAX_DISPLAY_STREAMS} من أصل ${stremioResults.length}`
                    : `Showing top ${MAX_DISPLAY_STREAMS} of ${stremioResults.length}`}
                </p>
              {/if}
            {/if}
          {/if}
        </section>

        {#if details}
          <!-- Production Info -->
          <section class="info-grid">
            {#if details.director}
              <div><span>{i18n.t.directorLabel}</span><strong>{details.director}</strong></div>
            {/if}
            {#if details.writers.length > 0}
              <div><span>{i18n.t.writersLabel}</span><strong>{details.writers.join(', ')}</strong></div>
            {/if}
            {#if details.production.length > 0}
              <div><span>{i18n.t.productionLabel}</span><strong>{details.production.join(', ')}</strong></div>
            {/if}
            <div><span>{i18n.t.origLangLabel}</span><strong>{details.originalLanguage.toUpperCase()}</strong></div>
            {#if details.status}
              <div><span>{i18n.t.statusLabel}</span><strong>{details.status}</strong></div>
            {/if}
          </section>

          <!-- Cast with Left/Right Scroll Buttons -->
          {#if details.cast.length > 0}
            <section class="sub-section">
              <div class="sub-head">
                <h3>{i18n.t.castTitle}</h3>
                <div class="scroll-btns">
                  <button type="button" onclick={() => scrollCast(-1)}>‹</button>
                  <button type="button" onclick={() => scrollCast(1)}>›</button>
                </div>
              </div>
              <div class="cast-row" bind:this={castRow}>
                {#each details.cast as actor (actor.id)}
                  <button
                    type="button"
                    class="cast-card"
                    onclick={() => onSelectPerson?.(actor.id, actor.name)}
                  >
                    {#if actor.profileUrl}
                      <img src={actor.profileUrl} alt={actor.name} loading="lazy" />
                    {:else}
                      <div class="cast-fallback">{actor.name.slice(0, 1)}</div>
                    {/if}
                    <strong>{actor.name}</strong>
                    <span>{actor.character}</span>
                  </button>
                {/each}
              </div>
            </section>
          {/if}

          <!-- Collection First -->
          {#if details.collectionParts.length > 0}
            <section class="sub-section">
              <h3>{details.collectionName ?? i18n.t.collectionTitle}</h3>
              <div class="cards-row">
                {#each details.collectionParts as part (part.id)}
                  <PosterCard
                    item={part}
                    onSelect={(m) => onSelectItem?.(m)}
                    onPlay={(m) => onSelectItem?.(m)}
                  />
                {/each}
              </div>
            </section>
          {/if}

          <!-- Recommendations -->
          {#if details.recommendations.length > 0}
            <section class="sub-section">
              <h3>{i18n.t.recommendationsTitle}</h3>
              <div class="cards-row">
                {#each details.recommendations as rec (rec.id)}
                  <PosterCard
                    item={rec}
                    onSelect={(m) => onSelectItem?.(m)}
                    onPlay={(m) => onSelectItem?.(m)}
                  />
                {/each}
              </div>
            </section>
          {/if}
        {/if}
      </div>
    {/if}

    <div class="engine-box">
      <h3>{i18n.t.streamWithEngine}</h3>
      <div class="link-row">
        <input
          type="text"
          bind:value={linkInput}
          placeholder={i18n.t.magnetOrLinkPlaceholder}
        />
        <button
          type="button"
          class="stream-btn"
          disabled={busy}
          onclick={() => void launchMagnetOrUrl(linkInput)}
        >
          {busy ? i18n.t.startingStream : i18n.t.startEngineStream}
        </button>
      </div>
      {#if err}
        <p class="err">{err}</p>
      {/if}
      {#if summary}
        <div class="files-list">
          <p>{i18n.t.chooseVideoFile}</p>
          {#each summary.files.filter((f) => f.kind === 'video') as f (f.index)}
            <button type="button" class="file-btn" onclick={() => void playFile(f.index)}>
              ▶ {f.path}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    background: rgba(0, 0, 0, 0.82);
    backdrop-filter: blur(8px);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .modal-card {
    position: relative;
    width: 100%;
    max-width: 920px;
    max-height: 92vh;
    overflow-y: auto;
    border-radius: 18px;
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
  }

  .close-btn {
    position: absolute;
    top: 14px;
    inset-inline-end: 14px;
    z-index: 10;
    width: 34px;
    height: 34px;
    border-radius: 999px;
    border: none;
    background: rgba(0, 0, 0, 0.7);
    color: #fff;
    cursor: pointer;
  }

  .modal-hero {
    position: relative;
    height: 340px;
    background: #000000;
    overflow: hidden;
    display: flex;
    align-items: flex-end;
    padding: 26px;
  }

  .hero-backdrop {
    position: absolute;
    inset: 0;
    z-index: 0;
    background-size: cover;
    background-position: center;
    opacity: 1;
    transition: opacity 0.35s ease;
  }

  .modal-scrim {
    position: absolute;
    inset: 0;
    z-index: 2;
    background: linear-gradient(to top, var(--bg-elevated) 4%, rgba(0, 0, 0, 0.35) 100%);
    pointer-events: none;
  }

  .trailer-modal-box {
    border-radius: 14px;
    overflow: hidden;
    border: 1px solid var(--border);
    background: #000;
  }

  .trailer-modal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    background: var(--surface);
    border-bottom: 1px solid var(--border);
  }

  .trailer-modal-head strong {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }

  .trailer-modal-btns {
    display: flex;
    gap: 8px;
  }

  .trailer-modal-btns button {
    padding: 5px 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    font-size: 0.8rem;
    cursor: pointer;
  }

  .trailer-thumb-btn {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    padding: 0;
    border: none;
    background: #000;
    cursor: pointer;
    overflow: hidden;
    display: block;
  }

  .trailer-thumb-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.3s ease, filter 0.3s ease;
  }

  .trailer-thumb-btn:hover .trailer-thumb-img {
    transform: scale(1.03);
    filter: brightness(0.85);
  }

  .trailer-thumb-scrim {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle, rgba(0, 0, 0, 0.2) 0%, rgba(0, 0, 0, 0.62) 100%);
    pointer-events: none;
  }

  .trailer-play-circle {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 72px;
    height: 72px;
    border-radius: 999px;
    background: rgba(229, 9, 20, 0.92);
    color: #fff;
    display: grid;
    place-items: center;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.65);
    transition: transform 0.2s ease, background 0.2s ease;
  }

  .trailer-thumb-btn:hover .trailer-play-circle {
    transform: translate(-50%, -50%) scale(1.08);
    background: #e50914;
  }

  .trailer-thumb-hint {
    position: absolute;
    bottom: 14px;
    left: 50%;
    transform: translateX(-50%);
    padding: 5px 14px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.72);
    color: rgba(255, 255, 255, 0.92);
    font-size: 0.78rem;
    font-weight: 600;
    white-space: nowrap;
    pointer-events: none;
  }

  .modal-title-wrap {
    position: relative;
    z-index: 3;
    color: #fff;
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    font-size: 0.84rem;
    font-weight: 700;
    color: var(--gold);
    margin-bottom: 6px;
  }

  .imdb-pill {
    padding: 1px 8px;
    border-radius: 6px;
    background: rgba(245, 197, 24, 0.16);
  }

  .ext-badge {
    padding: 1px 8px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.14);
    color: #ffffff;
  }

  .seasons-box {
    padding: 14px 16px;
    border-radius: 14px;
    background: var(--surface);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .seasons-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .seasons-head h3 {
    margin: 0;
    font-size: 1rem;
  }

  .season-select {
    min-width: 190px;
    height: 36px;
    padding: 0 12px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    font-size: 0.86rem;
    font-weight: 600;
    cursor: pointer;
  }

  .season-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .season-pills button {
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text-muted);
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }

  .season-pills button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .episodes-list {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 240px;
    overflow-y: auto;
  }

  .ep-card {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 10px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    text-align: start;
    cursor: pointer;
    pointer-events: auto;
  }

  .ep-card.selected {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .ep-still,
  .ep-still-fallback {
    width: 108px;
    height: 62px;
    border-radius: 8px;
    flex-shrink: 0;
    object-fit: cover;
    background: var(--surface-hover);
    display: grid;
    place-items: center;
    font-weight: 700;
  }

  .ep-info {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .ep-info strong {
    font-size: 0.88rem;
  }

  .ep-info p {
    margin: 0;
    font-size: 0.78rem;
    color: var(--text-muted);
    display: -webkit-box;
    line-clamp: 2;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .modal-title-wrap h2 {
    margin: 0;
    font-size: 1.85rem;
  }

  .modal-logo {
    max-width: 320px;
    max-height: 76px;
    object-fit: contain;
    display: block;
    filter: drop-shadow(0 4px 14px rgba(0, 0, 0, 0.75));
  }

  .modal-body {
    padding: 18px 26px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .overview {
    margin: 0;
    color: var(--text-muted);
    line-height: 1.6;
  }

  .quick-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .primary-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 10px 20px;
    border-radius: 10px;
    border: none;
    background: var(--accent);
    color: #fff;
    font-weight: 700;
    cursor: pointer;
  }

  .action-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 10px 16px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-weight: 600;
    cursor: pointer;
  }

  .party-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 10px 16px;
    border-radius: 10px;
    border: 1px solid rgba(16, 185, 129, 0.5);
    background: rgba(16, 185, 129, 0.16);
    color: #34d399;
    font-weight: 700;
    cursor: pointer;
  }

  .party-btn:hover {
    background: rgba(16, 185, 129, 0.26);
  }

  .party-share-toast {
    margin: 0;
    padding: 9px 14px;
    border-radius: 10px;
    border: 1px solid rgba(16, 185, 129, 0.45);
    background: rgba(16, 185, 129, 0.14);
    color: #34d399;
    font-size: 0.86rem;
    font-weight: 700;
  }

  .btn-icon {
    width: 16px;
    height: 16px;
    flex-shrink: 0;
  }

  .btn-icon.spin {
    animation: modal-spin 0.85s linear infinite;
  }

  @keyframes modal-spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }

  .streams-cap-note {
    margin: 2px 0 0;
    font-size: 0.78rem;
    color: var(--text-muted);
    text-align: center;
  }

  .streams-panel {
    padding: 16px;
    border-radius: 14px;
    background: var(--surface);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .streams-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .tab-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .tab-bar button {
    padding: 7px 14px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text-muted);
    font-weight: 600;
    cursor: pointer;
  }

  .tab-bar button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .fallback-toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.8rem;
    color: var(--text-muted);
  }

  .stream-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 280px;
    overflow-y: auto;
  }

  .stream-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    text-align: start;
    cursor: pointer;
  }

  .stream-row.best-pick {
    border-color: var(--gold);
  }

  .s-main {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .s-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 0.72rem;
    font-weight: 700;
  }

  .pick-badge {
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(245, 197, 24, 0.18);
    color: var(--gold);
  }

  .cached-badge {
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.18);
    color: #10b981;
  }

  .cam-badge {
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(249, 115, 22, 0.2);
    border: 1px solid rgba(249, 115, 22, 0.45);
    color: #fb923c;
  }

  .q-badge {
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--surface-hover);
  }

  .s-sub {
    font-size: 0.8rem;
    color: var(--text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .s-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    font-size: 0.8rem;
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .pick-version-btn {
    margin-top: 2px;
    padding: 5px 11px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: var(--surface);
    color: var(--text);
    font-size: 0.76rem;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.15s ease, border-color 0.15s ease;
  }

  .pick-version-btn:hover:not(:disabled) {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .pick-version-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .stream-err-banner {
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid rgba(248, 113, 113, 0.45);
    background: rgba(239, 68, 68, 0.14);
  }

  .info-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 12px;
    padding: 14px;
    border-radius: 12px;
    background: var(--surface);
    border: 1px solid var(--border);
  }

  .info-grid div {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .info-grid span {
    font-size: 0.76rem;
    color: var(--text-muted);
  }

  .info-grid strong {
    font-size: 0.88rem;
  }

  .sub-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .sub-section h3,
  .sub-head h3 {
    margin: 0;
    font-size: 1.05rem;
  }

  .sub-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .scroll-btns {
    display: flex;
    gap: 6px;
  }

  .scroll-btns button {
    width: 30px;
    height: 30px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    cursor: pointer;
  }

  .cast-row,
  .cards-row {
    display: flex;
    gap: 12px;
    overflow-x: auto;
    padding-bottom: 8px;
  }

  .cast-card {
    width: 108px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 0.8rem;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--text);
    text-align: start;
    cursor: pointer;
    transition: transform 0.16s ease;
  }

  .cast-card:hover {
    transform: translateY(-3px);
  }

  .cast-card img,
  .cast-fallback {
    width: 108px;
    height: 132px;
    border-radius: 10px;
    object-fit: cover;
    background: var(--surface);
    display: grid;
    place-items: center;
    font-size: 1.4rem;
    font-weight: 700;
  }

  .cast-card span {
    font-size: 0.74rem;
    color: var(--text-muted);
  }

  .muted {
    margin: 0;
    color: var(--text-muted);
    font-size: 0.88rem;
  }

  .engine-box {
    padding: 20px 26px 24px;
    border-top: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .engine-box h3 {
    margin: 0;
    font-size: 1rem;
  }

  .link-row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .link-row input {
    flex: 1;
    min-width: 220px;
    height: 42px;
    padding: 0 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
  }

  .stream-btn {
    height: 42px;
    padding: 0 20px;
    border-radius: 10px;
    border: none;
    background: var(--accent);
    color: #fff;
    font-weight: 700;
    cursor: pointer;
  }

  .err {
    margin: 0;
    color: #f87171;
    font-size: 0.88rem;
  }

  .files-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .file-btn {
    text-align: start;
    padding: 10px 14px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    cursor: pointer;
  }
</style>
