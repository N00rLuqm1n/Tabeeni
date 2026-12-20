<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import {
    convertAudio,
    loadSubtitles,
    reportPlayback,
    streamAudio,
    streamStats,
    streamSubtitles,
    type StreamInfo,
    type StreamStats,
  } from '../../ipc';
  import { startPlayback } from '../../autoplay';
  import { ConvertedPlayback } from '../../converted';
  import { SeekGate } from '../../seekgate';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { fetchIntroInterval, type IntroInterval } from '../../tabeeni/introSkip';
  import { scrobblePlayback } from '../../tabeeni/scrobbler';
  import { store, type MediaItem, type SubPosition } from '../../tabeeni/store.svelte';
  import { watchParty } from '../../tabeeni/watchParty.svelte';
  import {
    applyVttOffset,
    createVttBlobUrl,
    decodeSubtitleBytes,
    fetchBytesSmart,
    fetchStremioSubtitles,
    isArabicLang,
    isMislabeledArabicSubtitle,
    srtToVtt,
    type RemoteSubtitle,
  } from '../../tabeeni/subtitles';

  export interface PlayerMetadata {
    title: string;
    backdropUrl?: string | null | undefined;
    logoUrl?: string | null | undefined;
    sourceLabel?: string | undefined;
    qualityLabel?: string | undefined;
    releaseName?: string | undefined;
    infoHash?: string | undefined;
    imdbId?: string | null | undefined;
    mediaType?: 'movie' | 'tv' | undefined;
    season?: number | undefined;
    episode?: number | undefined;
    episodeTitle?: string | undefined;
    nextEpisode?: number | undefined;
    nextEpisodeTitle?: string | undefined;
    mediaItem?: MediaItem | undefined;
    resumeAt?: number | undefined;
  }

  interface Props {
    stream: StreamInfo;
    meta: PlayerMetadata;
    onBack: () => void;
    onPlayNext?: (season: number, episode: number) => void;
  }

  let { stream, meta, onBack, onPlayNext }: Props = $props();

  let containerEl = $state<HTMLDivElement | null>(null);
  let videoEl = $state<HTMLVideoElement | null>(null);
  let fileInputEl = $state<HTMLInputElement | null>(null);

  let videoSrc = $state('');
  let playing = $state(false);
  let startedOnce = $state(false);
  let buffering = $state(true);
  let currentTime = $state(0);
  let duration = $state(0);
  let bufferedEnd = $state(0);
  let volume = $state(store.playerPrefs.volume ?? 1);
  let muted = $state(store.playerPrefs.muted ?? false);
  let showVolume = $state(false);
  let isFullscreen = $state(false);

  // Auto-hide controls after 3s
  let controlsVisible = $state(true);
  let controlsHovered = $state(false);
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  // Stats polling
  let stats = $state<StreamStats | null>(null);
  let statsInterval: ReturnType<typeof setInterval> | undefined;
  let reportInterval: ReturnType<typeof setInterval> | undefined;

  // Subtitles state (persisted in store.playerPrefs)
  let subMenuOpen = $state(false);
  let remoteSubs = $state<RemoteSubtitle[]>([]);
  let selectedSubLangGroup = $state<string>('العربية');
  const subtitleLangGroups = $derived.by(() => {
    const map = new Map<string, RemoteSubtitle[]>();
    for (const s of remoteSubs) {
      const key = s.isArabic ? 'العربية' : s.langLabel || 'Other';
      const arr = map.get(key) ?? [];
      arr.push(s);
      map.set(key, arr);
    }
    const keys = Array.from(map.keys()).sort((a, b) => {
      if (a === 'العربية') return -1;
      if (b === 'العربية') return 1;
      return a.localeCompare(b);
    });
    return keys.map((lang) => ({ lang, items: map.get(lang) ?? [] }));
  });
  const activeSubGroupItems = $derived(
    subtitleLangGroups.find((g) => g.lang === selectedSubLangGroup)?.items ??
      subtitleLangGroups[0]?.items ??
      [],
  );
  let torrentSubs = $state<{ fileIndex: number; label: string; lang: string }[]>([]);
  let loadingSubs = $state(false);
  let activeSubId = $state<string>('off');
  let activeTrackLang = $state<string>('ar');
  const activeSubDir = $derived<'rtl' | 'ltr'>(isArabicLang(activeTrackLang) ? 'rtl' : 'ltr');
  let baseVttText = $state<string | null>(null);
  let activeTrackUrl = $state<string | null>(null);
  let subOffsetSecs = $state(store.playerPrefs.subOffsetSecs);
  let subFontPx = $state(store.playerPrefs.subFontPx);
  let subColor = $state(store.playerPrefs.subColor);
  let subBgOpacity = $state(store.playerPrefs.subBgOpacity);
  let subShadow = $state(store.playerPrefs.subShadow);
  let subPosition = $state<SubPosition>(store.playerPrefs.subPosition);

  // Intro Skip state
  let introInterval = $state<IntroInterval | null>(null);
  const showSkipIntro = $derived(
    introInterval !== null &&
      currentTime >= introInterval.start &&
      currentTime <= introInterval.end,
  );

  // Up Next countdown state (last 15s of episode)
  const UP_NEXT_THRESHOLD_SECS = 15;
  let upNextDismissed = $state(false);
  let upNextTriggered = false;
  const hasNextEpisode = $derived(
    store.playerPrefs.autoPlayNext &&
      meta.mediaType === 'tv' &&
      typeof meta.season === 'number' &&
      typeof meta.nextEpisode === 'number' &&
      Boolean(onPlayNext),
  );
  const remainingSecs = $derived(duration > 0 ? Math.max(0, duration - currentTime) : Infinity);
  const upNextCountdown = $derived(Math.max(1, Math.ceil(remainingSecs)));
  const showUpNext = $derived(
    hasNextEpisode &&
      !upNextDismissed &&
      startedOnce &&
      duration > UP_NEXT_THRESHOLD_SECS + 5 &&
      remainingSecs <= UP_NEXT_THRESHOLD_SECS,
  );

  let continueInterval: ReturnType<typeof setInterval> | undefined;
  let resumedOnce = false;
  let userPaused = false;
  let disposed = false;
  let fallbackMetaListener: { video: HTMLVideoElement; fn: () => void } | null = null;
  let convertedPlayback: ConvertedPlayback | null = null;
  let convertedFallbackDone = false;
  const seekGate = new SeekGate();
  let seekExpireTimer: ReturnType<typeof setTimeout> | undefined;
  let rvfcHandle: number | null = null;

  type VideoWithRvfc = HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: (_now: number, meta: { mediaTime: number }) => void) => number;
    cancelVideoFrameCallback?: (handle: number) => void;
  };

  function watchSeekFrame(): void {
    const v = videoEl as VideoWithRvfc | null;
    if (!v || typeof v.requestVideoFrameCallback !== 'function') return;
    if (rvfcHandle !== null && typeof v.cancelVideoFrameCallback === 'function') {
      v.cancelVideoFrameCallback(rvfcHandle);
      rvfcHandle = null;
    }
    rvfcHandle = v.requestVideoFrameCallback((_now, frameMeta) => {
      rvfcHandle = null;
      if (seekGate.framePainted(frameMeta.mediaTime)) {
        clearTimeout(seekExpireTimer);
        void attemptPlay();
      } else if (seekGate.holding) {
        watchSeekFrame();
      }
    });
  }

  async function attemptPlay(): Promise<void> {
    if (!videoEl || userPaused) return;
    const outcome = await startPlayback(videoEl, {
      stillWanted: () => Boolean(videoEl) && !userPaused && !seekGate.holding,
    });
    if (outcome === 'mutedByPolicy') {
      muted = true;
      showPartyToast(
        i18n.lang === 'ar'
          ? 'تم كتم الصوت مؤقتاً لبدء التشغيل التلقائي'
          : 'Muted automatically to start playback',
      );
    }
  }

  function startConvertedAudio(startAt: number): void {
    if (!videoEl || convertedPlayback || convertedFallbackDone || !ConvertedPlayback.supported()) {
      return;
    }
    const targetVideo = videoEl;
    const cp = new ConvertedPlayback(targetVideo, {
      convert: (s) => convertAudio(stream.streamId, s),
      onReady: () => {
        if (!userPaused) {
          void attemptPlay();
        }
      },
      onError: () => {
        if (convertedPlayback !== cp) return;
        convertedFallbackDone = true;
        const resumePos = targetVideo.currentTime || startAt;
        cp.destroy();
        convertedPlayback = null;
        videoSrc = stream.url;
        targetVideo.src = stream.url;
        if (resumePos > 1) {
          const onMeta = (): void => {
            fallbackMetaListener = null;
            if (disposed) return;
            targetVideo.currentTime = resumePos;
            if (!userPaused) void attemptPlay();
          };
          fallbackMetaListener = { video: targetVideo, fn: onMeta };
          targetVideo.addEventListener('loadedmetadata', onMeta, { once: true });
        } else if (!userPaused) {
          void attemptPlay();
        }
      },
    });
    convertedPlayback = cp;
    videoSrc = cp.src;
    targetVideo.src = cp.src;
    void cp.start(Math.max(0, startAt));
  }

  // Watch Party sync layer (active only when inside a room)
  let partyChatOpen = $state(false);
  let partyChatInput = $state('');
  let hostOnlyNotice = $state(false);
  let hostOnlyTimer: ReturnType<typeof setTimeout> | undefined;
  let partyToastText = $state<string | null>(null);
  let partyToastTimer: ReturnType<typeof setTimeout> | undefined;
  let suppressPartyEmit = false;
  let suppressPartyTimer: ReturnType<typeof setTimeout> | undefined;

  function showPartyToast(text: string): void {
    partyToastText = text;
    clearTimeout(partyToastTimer);
    partyToastTimer = setTimeout(() => {
      partyToastText = null;
    }, 3200);
  }

  function showHostOnlyNotice(): void {
    hostOnlyNotice = true;
    clearTimeout(hostOnlyTimer);
    hostOnlyTimer = setTimeout(() => {
      hostOnlyNotice = false;
    }, 2200);
  }

  function guardPartyControl(): boolean {
    if (!watchParty.canControlPlayback) {
      showHostOnlyNotice();
      return false;
    }
    return true;
  }

  function withSuppressedPartyEmit(fn: () => void): void {
    suppressPartyEmit = true;
    clearTimeout(suppressPartyTimer);
    fn();
    suppressPartyTimer = setTimeout(() => {
      suppressPartyEmit = false;
    }, 1000);
  }

  function sendPartyChat(): void {
    const txt = partyChatInput.trim();
    if (!txt || !watchParty.connected) return;
    watchParty.sendChat(txt);
    partyChatInput = '';
  }

  const downloadMbps = $derived(
    stats ? (stats.downloadBps / (1024 * 1024)).toFixed(2) : '0.00',
  );
  const peersCount = $derived(stats?.peersLive ?? 0);
  const progressPct = $derived(duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0);
  const bufferedPct = $derived(duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0);

  function scheduleHide(): void {
    clearTimeout(hideTimer);
    controlsVisible = true;
    if (playing && !controlsHovered && !subMenuOpen && !showVolume) {
      hideTimer = setTimeout(() => {
        controlsVisible = false;
      }, 3000);
    }
  }

  function handleMouseMove(): void {
    scheduleHide();
  }

  function formatTime(secs: number): string {
    if (!Number.isFinite(secs) || secs < 0) return '00:00';
    const total = Math.floor(secs);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number): string => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function togglePlay(): void {
    if (!videoEl || !guardPartyControl()) return;
    if (videoEl.paused || seekGate.holding) {
      userPaused = false;
      seekGate.cancel();
      clearTimeout(seekExpireTimer);
      void attemptPlay();
    } else {
      userPaused = true;
      seekGate.cancel();
      clearTimeout(seekExpireTimer);
      videoEl.pause();
    }
  }

  function skip(delta: number): void {
    if (!videoEl || !guardPartyControl()) return;
    const target = Math.max(0, Math.min(duration || 0, videoEl.currentTime + delta));
    videoEl.currentTime = target;
    currentTime = target;
    scheduleHide();
  }

  function handleScrub(e: MouseEvent): void {
    if (!guardPartyControl()) return;
    const bar = e.currentTarget as HTMLElement;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    if (videoEl && duration > 0) {
      const target = ratio * duration;
      videoEl.currentTime = target;
      currentTime = target;
    }
  }

  function toggleMute(): void {
    if (!videoEl) return;
    muted = !muted;
    videoEl.muted = muted;
    store.updatePlayerPrefs({ muted });
  }

  function setVolumeLevel(val: number): void {
    volume = val;
    muted = val === 0;
    if (videoEl) {
      videoEl.volume = val;
      videoEl.muted = muted;
    }
    store.updatePlayerPrefs({ volume, muted });
  }

  async function toggleFullscreen(): Promise<void> {
    if (!containerEl) return;
    if (!document.fullscreenElement) {
      await containerEl.requestFullscreen().catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
    }
  }

  function rebuildTrackUrl(): void {
    if (activeTrackUrl) {
      URL.revokeObjectURL(activeTrackUrl);
      activeTrackUrl = null;
    }
    if (!baseVttText) return;
    const shifted = applyVttOffset(baseVttText, subOffsetSecs, subPosition);
    activeTrackUrl = createVttBlobUrl(shifted);
  }

  function disableSubtitles(): void {
    activeSubId = 'off';
    baseVttText = null;
    if (activeTrackUrl) {
      URL.revokeObjectURL(activeTrackUrl);
      activeTrackUrl = null;
    }
  }

  async function selectRemoteSubtitle(sub: RemoteSubtitle, verifyArabic = false): Promise<boolean> {
    try {
      const bytes = await fetchBytesSmart(sub.url);
      if (disposed) return false;
      const decoded = decodeSubtitleBytes(bytes);
      if (verifyArabic && isMislabeledArabicSubtitle(decoded)) {
        return false;
      }
      if (disposed) return false;
      activeSubId = sub.id;
      activeTrackLang = sub.isArabic ? 'ar' : sub.lang || 'en';
      baseVttText = srtToVtt(decoded);
      rebuildTrackUrl();
      subMenuOpen = false;
      return true;
    } catch {
      if (!verifyArabic && !disposed) {
        disableSubtitles();
      }
      return false;
    }
  }

  async function selectTorrentSubtitle(fileIndex: number, id: string, langHint = ''): Promise<void> {
    activeSubId = id;
    activeTrackLang = isArabicLang(langHint) ? 'ar' : langHint || 'en';
    subMenuOpen = false;
    try {
      const cues = await loadSubtitles(stream.streamId, fileIndex);
      const lines = ['WEBVTT', ''];
      for (const c of cues.cues) {
        const fmt = (ms: number): string => {
          const s = ms / 1000;
          const h = Math.floor(s / 3600);
          const m = Math.floor((s % 3600) / 60);
          const sec = Math.floor(s % 60);
          const rem = Math.round(ms % 1000);
          const p2 = (n: number): string => String(n).padStart(2, '0');
          const p3 = (n: number): string => String(n).padStart(3, '0');
          return `${p2(h)}:${p2(m)}:${p2(sec)}.${p3(rem)}`;
        };
        lines.push(`${fmt(c.startMs)} --> ${fmt(c.endMs)}`);
        lines.push(c.text);
        lines.push('');
      }
      baseVttText = lines.join('\n');
      subOffsetSecs = 0;
      rebuildTrackUrl();
    } catch {
      disableSubtitles();
    }
  }

  async function handleLocalSubtitleFile(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    const decoded = decodeSubtitleBytes(buf);
    const arabicChars = decoded.slice(0, 4000).match(/[\u0600-\u06FF]/g)?.length ?? 0;
    const latinChars = decoded.slice(0, 4000).match(/[A-Za-z]/g)?.length ?? 0;
    activeTrackLang = arabicChars >= latinChars && arabicChars > 0 ? 'ar' : 'en';
    baseVttText = srtToVtt(decoded);
    subOffsetSecs = 0;
    activeSubId = `local:${file.name}`;
    rebuildTrackUrl();
    subMenuOpen = false;
  }

  function shiftSubTiming(delta: number): void {
    subOffsetSecs = Math.round((subOffsetSecs + delta) * 10) / 10;
    store.updatePlayerPrefs({ subOffsetSecs });
    rebuildTrackUrl();
  }

  function resetSubTiming(): void {
    subOffsetSecs = 0;
    store.updatePlayerPrefs({ subOffsetSecs: 0 });
    rebuildTrackUrl();
  }

  function toggleSubShadow(): void {
    subShadow = !subShadow;
    store.updatePlayerPrefs({ subShadow });
  }

  function setSubPosition(pos: SubPosition): void {
    subPosition = pos;
    store.updatePlayerPrefs({ subPosition: pos });
    rebuildTrackUrl();
  }

  function changeSubSize(delta: number): void {
    subFontPx = Math.max(14, Math.min(44, subFontPx + delta));
    store.updatePlayerPrefs({ subFontPx });
  }

  function setSubColor(color: string): void {
    subColor = color;
    store.updatePlayerPrefs({ subColor: color });
  }

  function setSubBgOpacity(opacity: number): void {
    subBgOpacity = opacity;
    store.updatePlayerPrefs({ subBgOpacity: opacity });
  }

  function persistContinue(): void {
    if (!meta.mediaItem || !videoEl || videoEl.currentTime < 5) return;
    store.saveContinueProgress({
      ...meta.mediaItem,
      currentTime: videoEl.currentTime,
      duration: Number.isFinite(videoEl.duration) ? videoEl.duration : duration,
      season: meta.season,
      episode: meta.episode,
      episodeTitle: meta.episodeTitle,
      preferredInfoHash: meta.infoHash,
      preferredSourceName: meta.sourceLabel,
      updatedAt: Date.now(),
    });
  }

  function skipIntro(): void {
    if (!videoEl || !introInterval) return;
    videoEl.currentTime = introInterval.end;
    currentTime = introInterval.end;
  }

  function triggerPlayNext(): void {
    if (upNextTriggered || !hasNextEpisode || !onPlayNext) return;
    if (typeof meta.season !== 'number' || typeof meta.nextEpisode !== 'number') return;
    upNextTriggered = true;
    persistContinue();
    onPlayNext(meta.season, meta.nextEpisode);
  }

  function cancelUpNext(): void {
    upNextDismissed = true;
  }

  function handleKeydown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'Escape' && subMenuOpen) {
      e.preventDefault();
      subMenuOpen = false;
    } else if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      void toggleFullscreen();
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      toggleMute();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      skip(10);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      skip(-10);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setVolumeLevel(Math.min(1, Math.round((volume + 0.1) * 10) / 10));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setVolumeLevel(Math.max(0, Math.round((volume - 0.1) * 10) / 10));
    }
  }

  onMount(() => {
    videoSrc = stream.url;

    // Check audio compatibility (Dolby/DTS conversion via MSE) only for P2P engine streams
    if (stream.streamId > 0) {
      streamAudio(stream.streamId)
        .then((audio) => {
          if (!disposed && audio.convertible && ConvertedPlayback.supported() && videoEl) {
            const startAt =
              videoEl.currentTime > 5
                ? videoEl.currentTime
                : meta.resumeAt && meta.resumeAt > 5
                  ? meta.resumeAt
                  : 0;
            startConvertedAudio(startAt);
          }
        })
        .catch(() => undefined);
    }

    // Fetch torrent subtitles + Stremio/OpenSubtitles
    loadingSubs = true;
    Promise.all([
      stream.streamId > 0
        ? streamSubtitles(stream.streamId)
            .then((s) => {
              torrentSubs = s.files.map((f) => ({
                fileIndex: f.fileIndex,
                label: f.label,
                lang: f.language ?? '',
              }));
            })
            .catch(() => undefined)
        : Promise.resolve(),
      fetchStremioSubtitles(
        store.sources.stremioAddons,
        meta.mediaType ?? 'movie',
        meta.imdbId,
        meta.season ?? 1,
        meta.episode ?? 1,
        meta.releaseName ?? meta.title,
      )
        .then(async (subs) => {
          if (disposed) return;
          remoteSubs = subs;
          if (activeSubId !== 'off') return;
          const prefLang = (store.playerPrefs.defaultSubLang || 'ar').toLowerCase();
          if (prefLang === 'ar' && store.playerPrefs.autoLoadArabicSub) {
            const arabicCandidates = subs.filter((s) => s.isArabic);
            for (const candidate of arabicCandidates) {
              if (disposed) return;
              const ok = await selectRemoteSubtitle(candidate, true);
              if (ok) break;
            }
          } else if (prefLang !== 'ar') {
            const match = subs.find((s) => s.lang.toLowerCase().startsWith(prefLang));
            if (match && !disposed) {
              await selectRemoteSubtitle(match, false);
            }
          }
        })
        .catch(() => undefined),
      meta.mediaType === 'tv'
        ? fetchIntroInterval({
            imdbId: meta.imdbId,
            season: meta.season,
            episode: meta.episode,
          })
            .then((iv) => {
              introInterval = iv;
            })
            .catch(() => undefined)
        : Promise.resolve(),
    ]).finally(() => {
      loadingSubs = false;
    });

    if (stream.streamId > 0) {
      statsInterval = setInterval(() => {
        streamStats(stream.streamId)
          .then((s) => (stats = s))
          .catch(() => undefined);
      }, 1000);
    }

    continueInterval = setInterval(() => {
      persistContinue();
    }, 5000);

    if (stream.streamId > 0) {
      reportInterval = setInterval(() => {
        if (videoEl && startedOnce) {
          void reportPlayback(
            stream.streamId,
            videoEl.currentTime,
            Number.isFinite(videoEl.duration) ? videoEl.duration : null,
          ).catch(() => undefined);
        }
      }, 1500);
    }

    const onFsChange = (): void => {
      isFullscreen = Boolean(document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', handleKeydown);
    const unsubParty = watchParty.onRemoteState((st) => {
      if (!videoEl || !watchParty.connected) return;
      withSuppressedPartyEmit(() => {
        if (!videoEl) return;
        if (Math.abs(videoEl.currentTime - st.time) > 2) {
          videoEl.currentTime = st.time;
          currentTime = st.time;
        }
        if (st.playing && videoEl.paused) {
          userPaused = false;
          seekGate.cancel();
          void attemptPlay();
        } else if (!st.playing && !videoEl.paused) {
          userPaused = true;
          seekGate.cancel();
          videoEl.pause();
        }
      });
    });
    if (watchParty.connected) {
      watchParty.updateMyStatus('watching');
    }
    const unsubNotice = watchParty.onNotice((text) => {
      showPartyToast(text);
    });
    return () => {
      unsubParty();
      unsubNotice();
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', handleKeydown);
    };
  });

  onDestroy(() => {
    disposed = true;
    if (fallbackMetaListener) {
      fallbackMetaListener.video.removeEventListener('loadedmetadata', fallbackMetaListener.fn);
      fallbackMetaListener = null;
    }
    clearTimeout(suppressPartyTimer);
    clearTimeout(hostOnlyTimer);
    clearTimeout(partyToastTimer);
    clearTimeout(seekExpireTimer);
    if (rvfcHandle !== null && videoEl) {
      const v = videoEl as VideoWithRvfc;
      if (typeof v.cancelVideoFrameCallback === 'function') {
        v.cancelVideoFrameCallback(rvfcHandle);
      }
      rvfcHandle = null;
    }
    seekGate.cancel();
    convertedPlayback?.destroy();
    convertedPlayback = null;
    if (watchParty.connected) {
      watchParty.updateMyStatus('ready');
    }
    persistContinue();
    void scrobblePlayback({
      action: 'stop',
      mediaType: meta.mediaType ?? 'movie',
      imdbId: meta.imdbId,
      title: meta.title,
      season: meta.season,
      episode: meta.episode,
      progressPct: duration > 0 ? (currentTime / duration) * 100 : 0,
    });
    clearTimeout(hideTimer);
    clearInterval(statsInterval);
    clearInterval(continueInterval);
    clearInterval(reportInterval);
    if (activeTrackUrl) URL.revokeObjectURL(activeTrackUrl);
  });
</script>

<div
  class="player-root"
  class:hide-cursor={!controlsVisible && playing}
  dir="ltr"
  role="region"
  aria-label="Video Player"
  bind:this={containerEl}
  onmousemove={handleMouseMove}
  onpointermove={handleMouseMove}
  style:--sub-size={`${subFontPx}px`}
  style:--sub-color={subColor}
  style:--sub-bg={`rgba(0, 0, 0, ${subBgOpacity})`}
  style:--sub-shadow={subShadow ? '0 2px 6px rgba(0, 0, 0, 0.95)' : 'none'}
  style:--sub-dir={activeSubDir}
>
  <!-- svelte-ignore a11y_media_has_caption -->
  <video
    bind:this={videoEl}
    src={videoSrc}
    data-sub-dir={activeSubDir}
    playsinline
    onclick={togglePlay}
    onloadedmetadata={() => {
      if (videoEl) {
        videoEl.volume = volume;
        videoEl.muted = muted;
      }
      if (!resumedOnce && videoEl && meta.resumeAt && meta.resumeAt > 5) {
        resumedOnce = true;
        if (!convertedPlayback) {
          videoEl.currentTime = meta.resumeAt;
        }
      }
      if (!convertedPlayback && !userPaused && !startedOnce) {
        void attemptPlay();
      }
    }}
    onplay={() => {
      playing = true;
      userPaused = false;
      scheduleHide();
      if (watchParty.connected && !suppressPartyEmit) {
        watchParty.sendState(true, videoEl?.currentTime ?? currentTime);
      }
      void scrobblePlayback({
        action: 'start',
        mediaType: meta.mediaType ?? 'movie',
        imdbId: meta.imdbId,
        title: meta.title,
        season: meta.season,
        episode: meta.episode,
        progressPct: duration > 0 ? (currentTime / duration) * 100 : 0,
      });
    }}
    onpause={() => {
      if (seekGate.holding) return;
      playing = false;
      controlsVisible = true;
      clearTimeout(hideTimer);
      persistContinue();
      if (watchParty.connected && !suppressPartyEmit) {
        watchParty.sendState(false, videoEl?.currentTime ?? currentTime);
      }
      void scrobblePlayback({
        action: 'pause',
        mediaType: meta.mediaType ?? 'movie',
        imdbId: meta.imdbId,
        title: meta.title,
        season: meta.season,
        episode: meta.episode,
        progressPct: duration > 0 ? (currentTime / duration) * 100 : 0,
      });
    }}
    onseeking={() => {
      convertedPlayback?.seeking();
      if (videoEl) {
        const shouldPause = seekGate.seeking(videoEl.paused, videoEl.currentTime);
        if (shouldPause) {
          videoEl.pause();
        }
        watchSeekFrame();
      }
    }}
    onseeked={() => {
      if (stream.streamId > 0 && videoEl) {
        void reportPlayback(
          stream.streamId,
          videoEl.currentTime,
          Number.isFinite(videoEl.duration) ? videoEl.duration : null,
        ).catch(() => undefined);
      }
      if (seekGate.seeked()) {
        clearTimeout(seekExpireTimer);
        void attemptPlay();
      } else if (seekGate.holding) {
        clearTimeout(seekExpireTimer);
        seekExpireTimer = setTimeout(() => {
          if (seekGate.expire()) {
            void attemptPlay();
          }
        }, 600);
      }
      if (watchParty.connected && !suppressPartyEmit) {
        watchParty.sendState(playing, videoEl?.currentTime ?? currentTime);
      }
    }}
    onplaying={() => {
      startedOnce = true;
      buffering = false;
      scheduleHide();
      if (watchParty.connected) {
        watchParty.sendBuffering(false);
      }
    }}
    onwaiting={() => {
      buffering = true;
      if (watchParty.connected) {
        watchParty.sendBuffering(true);
      }
    }}
    oncanplay={() => {
      buffering = false;
    }}
    ontimeupdate={() => {
      if (!videoEl) return;
      currentTime = videoEl.currentTime;
      if (videoEl.buffered.length > 0) {
        bufferedEnd = videoEl.buffered.end(videoEl.buffered.length - 1);
      }
    }}
    ondurationchange={() => {
      if (videoEl && Number.isFinite(videoEl.duration)) {
        duration = videoEl.duration;
      }
    }}
    onended={() => {
      if (hasNextEpisode && !upNextDismissed) {
        triggerPlayNext();
      }
    }}
  >
    {#if activeTrackUrl}
      <track kind="subtitles" src={activeTrackUrl} srclang={activeTrackLang} label="Subtitles" default />
    {/if}
  </video>

  <!-- Cinematic Loading Screen (unmounted once playback starts to stop blur/animation cost) -->
  {#if !(startedOnce && !buffering)}
    <div class="cinematic-loader">
      {#if meta.backdropUrl}
        <div
          class="loader-backdrop"
          style:background-image={`url(${meta.backdropUrl})`}
        ></div>
      {/if}
      <div class="loader-scrim"></div>
      <div class="loader-center">
        {#if meta.logoUrl}
          <img src={meta.logoUrl} alt={meta.title} class="loader-logo breathe" />
        {:else}
          <h1 class="loader-title breathe">{meta.title}</h1>
        {/if}
        <div class="loader-bar">
          <div class="loader-bar-fill"></div>
        </div>
        <div class="loader-meta">
          <span>{startedOnce ? 'Buffering…' : 'Connecting to swarm…'}</span>
          <span>•</span>
          <span>{downloadMbps} MB/s</span>
          <span>•</span>
          <span>{peersCount} Peers</span>
        </div>
      </div>
    </div>
  {/if}

  <!-- Skip Intro Floating Button -->
  {#if showSkipIntro}
    <button type="button" class="skip-intro-btn" onclick={skipIntro}>
      {i18n.t.skipIntro} ⏭
    </button>
  {/if}

  <!-- Up Next Countdown Card -->
  {#if showUpNext && typeof meta.season === 'number' && typeof meta.nextEpisode === 'number'}
    <aside class="up-next-card" dir={i18n.dir} aria-live="polite">
      <div class="up-next-text">
        <span class="up-next-kicker">
          {i18n.lang === 'ar' ? 'الحلقة التالية' : 'Up Next'} · S{String(meta.season).padStart(2, '0')}E{String(meta.nextEpisode).padStart(2, '0')}
        </span>
        {#if meta.nextEpisodeTitle}
          <strong class="up-next-title">{meta.nextEpisodeTitle}</strong>
        {/if}
        <span class="up-next-countdown">
          {i18n.lang === 'ar'
            ? `الحلقة التالية تبدأ خلال ${upNextCountdown} ثانية…`
            : `Next episode starts in ${upNextCountdown}s…`}
        </span>
      </div>
      <div class="up-next-progress">
        <div
          class="up-next-progress-fill"
          style:width={`${Math.max(0, Math.min(100, ((UP_NEXT_THRESHOLD_SECS - remainingSecs) / UP_NEXT_THRESHOLD_SECS) * 100))}%`}
        ></div>
      </div>
      <div class="up-next-actions">
        <button type="button" class="up-next-play-btn" onclick={triggerPlayNext}>
          {i18n.lang === 'ar' ? 'تشغيل الآن' : 'Play Now'}
        </button>
        <button type="button" class="up-next-cancel-btn" onclick={cancelUpNext}>
          {i18n.lang === 'ar' ? 'إلغاء' : 'Cancel'}
        </button>
      </div>
    </aside>
  {/if}

  <!-- Watch Party Host-Only Notice -->
  {#if hostOnlyNotice}
    <div class="host-only-toast" role="status">
      {i18n.lang === 'ar' ? 'التحكم للمضيف فقط' : 'Host controls playback'}
    </div>
  {:else if partyToastText}
    <div class="party-quiet-toast" role="status">
      {partyToastText}
    </div>
  {/if}

  <!-- Top Bar -->
  <header
    class="top-bar"
    class:hidden={!controlsVisible && playing}
    role="toolbar"
    aria-label="Player Header"
    tabindex="-1"
    onmouseenter={() => {
      controlsHovered = true;
      clearTimeout(hideTimer);
    }}
    onmouseleave={() => {
      controlsHovered = false;
      scheduleHide();
    }}
  >
    <div class="top-left">
      <button type="button" class="icon-btn" onclick={onBack} aria-label="Back">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
      </button>
      <span class="top-title">{meta.title}</span>
    </div>

    <div class="top-right">
      {#if watchParty.connected}
        <button
          type="button"
          class="pill-badge party-toggle-btn"
          onclick={() => (partyChatOpen = !partyChatOpen)}
        >
          {watchParty.roomCode} · {i18n.lang === 'ar' ? 'دردشة' : 'Chat'} ({watchParty.members.length})
        </button>
      {/if}
      {#if meta.qualityLabel}
        <span class="pill-badge">{meta.qualityLabel}</span>
      {/if}
      <span class="pill-badge">{meta.sourceLabel ?? 'Emberglow P2P'}</span>
    </div>
  </header>

  {#if watchParty.connected && partyChatOpen}
    <aside class="party-drawer" dir={i18n.dir} aria-label="Watch Party Chat">
      <div class="party-drawer-head">
        <strong>{watchParty.roomCode} ({watchParty.members.length})</strong>
        <button type="button" onclick={() => (partyChatOpen = false)}>✕</button>
      </div>
      <div class="party-drawer-log">
        {#each watchParty.messages.slice(-40) as m (m.id)}
          <div class="party-msg" class:system={m.system}>
            {#if m.system}
              <span>{m.text}</span>
            {:else}
              <strong>{m.sender}:</strong> <span>{m.text}</span>
            {/if}
          </div>
        {/each}
      </div>
      <div class="party-drawer-input">
        <input
          type="text"
          bind:value={partyChatInput}
          placeholder={i18n.lang === 'ar' ? 'رسالة...' : 'Message...'}
          onkeydown={(e) => {
            if (e.key === 'Enter') {
              e.stopPropagation();
              sendPartyChat();
            }
          }}
        />
        <button type="button" onclick={sendPartyChat}>
          {i18n.lang === 'ar' ? 'إرسال' : 'Send'}
        </button>
      </div>
    </aside>
  {/if}

  <!-- Bottom Controls & Scrubber -->
  <div
    class="bottom-wrap"
    class:hidden={!controlsVisible && playing}
    role="group"
    aria-label="Playback Controls"
    onmouseenter={() => {
      controlsHovered = true;
      clearTimeout(hideTimer);
    }}
    onmouseleave={() => {
      controlsHovered = false;
      scheduleHide();
    }}
  >
    <!-- Scrubber -->
    <div
      class="scrubber"
      onclick={handleScrub}
      role="slider"
      tabindex="0"
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={currentTime}
      onkeydown={(e) => {
        if (e.key === 'ArrowRight') skip(10);
        if (e.key === 'ArrowLeft') skip(-10);
      }}
    >
      <div class="scrubber-track">
        <div class="scrubber-buffered" style:width={`${bufferedPct}%`}></div>
        <div class="scrubber-fill" style:width={`${progressPct}%`}>
          <div class="scrubber-thumb"></div>
        </div>
      </div>
    </div>

    <div class="controls-bar">
      <!-- Left controls -->
      <div class="ctrl-left">
        <button type="button" class="icon-btn" onclick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
          {#if playing}
            <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5.25L19 12L7 18.75V5.25Z"/></svg>
          {/if}
        </button>

        <button type="button" class="skip-btn" onclick={() => skip(-10)}>-10s</button>
        <button type="button" class="skip-btn" onclick={() => skip(10)}>+10s</button>

        <div
          class="vol-wrap"
          role="group"
          aria-label="Volume"
          onmouseenter={() => (showVolume = true)}
          onmouseleave={() => (showVolume = false)}
        >
          <button type="button" class="icon-btn" onclick={toggleMute} aria-label="Volume">
            {#if muted || volume === 0}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6"/></svg>
            {:else}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
            {/if}
          </button>
          {#if showVolume}
            <div class="vol-popup">
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={muted ? 0 : volume}
                oninput={(e) => setVolumeLevel(Number((e.currentTarget as HTMLInputElement).value))}
              />
            </div>
          {/if}
        </div>

        <span class="time-display">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
      </div>

      <!-- Right controls -->
      <div class="ctrl-right">
        <span class="stats-pill">{downloadMbps} MB/s • {peersCount} Peers</span>

        <div class="sub-wrap">
          <button
            type="button"
            class="icon-btn"
            class:active-cc={activeSubId !== 'off'}
            onclick={() => (subMenuOpen = !subMenuOpen)}
            aria-label="Subtitles"
          >
            CC
          </button>

          {#if subMenuOpen}
            <div class="sub-menu" dir="rtl">
              <div class="sub-menu-head">
                <strong>الترجمة (Subtitles)</strong>
                <button type="button" class="off-btn" onclick={disableSubtitles}>إيقاف</button>
              </div>

              <input
                bind:this={fileInputEl}
                type="file"
                accept=".srt,.vtt"
                hidden
                onchange={(e) => void handleLocalSubtitleFile(e)}
              />
              <button
                type="button"
                class="upload-sub-btn"
                onclick={() => fileInputEl?.click()}
              >
                📁 رفع ملف ترجمة من جهازك (.srt / .vtt)
              </button>

              <div class="sub-tools">
                <div class="tool-group">
                  <span>التوقيت ({subOffsetSecs >= 0 ? `+${subOffsetSecs}` : subOffsetSecs}s)</span>
                  <div>
                    <button type="button" onclick={() => shiftSubTiming(-0.5)}>-0.5s</button>
                    <button type="button" onclick={resetSubTiming}>إعادة ضبط</button>
                    <button type="button" onclick={() => shiftSubTiming(0.5)}>+0.5s</button>
                  </div>
                </div>
                <div class="tool-group">
                  <span>الحجم ({subFontPx}px)</span>
                  <div>
                    <button type="button" onclick={() => changeSubSize(-2)}>A-</button>
                    <button type="button" onclick={() => changeSubSize(2)}>A+</button>
                  </div>
                </div>
                <div class="tool-group">
                  <span>{i18n.t.subColorLabel}</span>
                  <div>
                    <button type="button" onclick={() => setSubColor('#ffffff')} style="color:#ffffff">A</button>
                    <button type="button" onclick={() => setSubColor('#facc15')} style="color:#facc15">A</button>
                    <button type="button" onclick={() => setSubColor('#38bdf8')} style="color:#38bdf8">A</button>
                  </div>
                </div>
                <div class="tool-group">
                  <span>{i18n.t.subBgLabel}</span>
                  <div>
                    <button type="button" onclick={() => setSubBgOpacity(0)}>0%</button>
                    <button type="button" onclick={() => setSubBgOpacity(0.5)}>50%</button>
                    <button type="button" onclick={() => setSubBgOpacity(0.85)}>85%</button>
                    <button type="button" onclick={toggleSubShadow}>
                      {subShadow ? 'ظل ✓' : 'ظل ✕'}
                    </button>
                  </div>
                </div>
                <div class="tool-group">
                  <span>{i18n.lang === 'ar' ? 'الموضع' : 'Position'}</span>
                  <div>
                    <button
                      type="button"
                      class:active-opt={subPosition === 'low'}
                      onclick={() => setSubPosition('low')}
                    >
                      {i18n.lang === 'ar' ? 'أسفل' : 'Low'}
                    </button>
                    <button
                      type="button"
                      class:active-opt={subPosition === 'default'}
                      onclick={() => setSubPosition('default')}
                    >
                      {i18n.lang === 'ar' ? 'افتراضي' : 'Default'}
                    </button>
                    <button
                      type="button"
                      class:active-opt={subPosition === 'high'}
                      onclick={() => setSubPosition('high')}
                    >
                      {i18n.lang === 'ar' ? 'مرتفع' : 'High'}
                    </button>
                  </div>
                </div>
              </div>

              <div class="sub-list-columns">
                <div class="sub-lang-col" role="tablist" aria-label="Subtitle Languages">
                  {#if torrentSubs.length > 0}
                    <button
                      type="button"
                      class="lang-tab"
                      class:active={selectedSubLangGroup === '__torrent__'}
                      onclick={() => (selectedSubLangGroup = '__torrent__')}
                    >
                      <span>Torrent</span>
                      <span class="lang-count">{torrentSubs.length}</span>
                    </button>
                  {/if}
                  {#each subtitleLangGroups as grp (grp.lang)}
                    <button
                      type="button"
                      class="lang-tab"
                      class:active={selectedSubLangGroup === grp.lang ||
                        (selectedSubLangGroup !== '__torrent__' &&
                          !subtitleLangGroups.some((x) => x.lang === selectedSubLangGroup) &&
                          grp === subtitleLangGroups[0])}
                      onclick={() => (selectedSubLangGroup = grp.lang)}
                    >
                      <span>{grp.lang}</span>
                      <span class="lang-count">{grp.items.length}</span>
                    </button>
                  {/each}
                </div>

                <div class="sub-list">
                  {#if loadingSubs}
                    <p class="sub-empty">جاري جلب الترجمات...</p>
                  {:else if selectedSubLangGroup === '__torrent__' && torrentSubs.length > 0}
                    {#each torrentSubs as ts (`t-${ts.fileIndex}`)}
                      <button
                        type="button"
                        class="sub-item"
                        class:selected={activeSubId === `t-${ts.fileIndex}`}
                        onclick={() => void selectTorrentSubtitle(ts.fileIndex, `t-${ts.fileIndex}`, ts.lang || ts.label)}
                      >
                        <span>{ts.label}</span>
                        <span class="sub-tag">Torrent</span>
                      </button>
                    {/each}
                  {:else if activeSubGroupItems.length > 0}
                    {#each activeSubGroupItems as sub (sub.id)}
                      <button
                        type="button"
                        class="sub-item"
                        class:selected={activeSubId === sub.id}
                        onclick={() => void selectRemoteSubtitle(sub)}
                      >
                        <div class="sub-item-main">
                          <span class="sub-item-name">{sub.fileName || sub.langLabel}</span>
                          <span class="sub-tag">{sub.addonName}</span>
                        </div>
                        <div class="sub-tags">
                          {#if sub.isBest}
                            <span class="best-tag">{i18n.lang === 'ar' ? 'الأفضل' : 'Best'}</span>
                          {/if}
                        </div>
                      </button>
                    {/each}
                  {:else if torrentSubs.length === 0 && remoteSubs.length === 0}
                    <p class="sub-empty">لا توجد ترجمات سحابية متاحة، يمكنك رفع ملف من جهازك.</p>
                  {/if}
                </div>
              </div>
            </div>
          {/if}
        </div>

        <button type="button" class="icon-btn" onclick={() => void toggleFullscreen()} aria-label="Fullscreen">
          {#if isFullscreen}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
          {/if}
        </button>
      </div>
    </div>
  </div>
</div>

<style>
  .player-root {
    position: relative;
    width: 100%;
    height: 100%;
    background: #000000;
    color: #ffffff;
    overflow: hidden;
    user-select: none;
  }

  .player-root.hide-cursor {
    cursor: none;
  }

  video {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    background: #000000;
  }

  video::cue {
    font-size: var(--sub-size, 24px);
    background: var(--sub-bg, rgba(0, 0, 0, 0.72));
    color: var(--sub-color, #ffffff);
    text-shadow: var(--sub-shadow, 0 2px 6px rgba(0, 0, 0, 0.95));
    unicode-bidi: plaintext;
    direction: var(--sub-dir, ltr);
  }

  video[data-sub-dir='rtl']::cue {
    direction: rtl;
  }

  video[data-sub-dir='ltr']::cue {
    direction: ltr;
  }

  .skip-intro-btn {
    position: absolute;
    bottom: 102px;
    right: 28px;
    z-index: 25;
    padding: 10px 20px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.3);
    background: rgba(18, 18, 22, 0.94);
    color: #ffffff;
    font-weight: 700;
    font-size: 0.92rem;
    cursor: pointer;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
  }

  .skip-intro-btn:hover {
    background: #e50914;
    border-color: #e50914;
  }

  /* Up Next Countdown Card */
  .up-next-card {
    position: absolute;
    bottom: 102px;
    right: 28px;
    z-index: 26;
    width: min(320px, calc(100% - 56px));
    padding: 14px 16px;
    border-radius: 14px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(18, 18, 22, 0.95);
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.72);
    display: flex;
    flex-direction: column;
    gap: 10px;
    color: #ffffff;
  }

  .up-next-text {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .up-next-kicker {
    font-size: 0.74rem;
    font-weight: 700;
    color: #f87171;
    letter-spacing: 0.02em;
  }

  .up-next-title {
    font-size: 0.94rem;
    font-weight: 700;
    color: #ffffff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .up-next-countdown {
    font-size: 0.82rem;
    color: rgba(255, 255, 255, 0.8);
  }

  .up-next-progress {
    width: 100%;
    height: 3px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.16);
    overflow: hidden;
  }

  .up-next-progress-fill {
    height: 100%;
    border-radius: 999px;
    background: #e50914;
    transition: width 0.25s linear;
  }

  .up-next-actions {
    display: flex;
    gap: 8px;
  }

  .up-next-play-btn {
    flex: 1;
    padding: 8px 14px;
    border-radius: 9px;
    border: none;
    background: #e50914;
    color: #ffffff;
    font-size: 0.84rem;
    font-weight: 700;
    cursor: pointer;
    transition: filter 0.15s ease;
  }

  .up-next-play-btn:hover {
    filter: brightness(1.1);
  }

  .up-next-cancel-btn {
    padding: 8px 14px;
    border-radius: 9px;
    border: 1px solid rgba(255, 255, 255, 0.24);
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
    font-size: 0.84rem;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .up-next-cancel-btn:hover {
    background: rgba(255, 255, 255, 0.16);
  }

  /* Cinematic Loader */
  .cinematic-loader {
    position: absolute;
    inset: 0;
    z-index: 15;
    display: grid;
    place-items: center;
    background: #000000;
    pointer-events: none;
  }

  .loader-backdrop {
    position: absolute;
    inset: -24px;
    background-size: cover;
    background-position: center;
    filter: blur(18px) brightness(0.45);
  }

  .loader-scrim {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle, rgba(0, 0, 0, 0.35) 0%, rgba(0, 0, 0, 0.88) 100%);
  }

  .loader-center {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 18px;
    padding: 24px;
    text-align: center;
  }

  .loader-logo {
    max-width: 340px;
    max-height: 140px;
    object-fit: contain;
  }

  .loader-title {
    margin: 0;
    font-size: clamp(1.8rem, 4vw, 3rem);
    font-weight: 800;
  }

  .breathe {
    animation: tabeeni-breathe 2.4s ease-in-out infinite;
  }

  @keyframes tabeeni-breathe {
    0%, 100% { transform: scale(1); opacity: 0.86; }
    50% { transform: scale(1.04); opacity: 1; }
  }

  .loader-bar {
    width: 220px;
    height: 3px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.16);
    overflow: hidden;
  }

  .loader-bar-fill {
    width: 42%;
    height: 100%;
    background: #e50914;
    border-radius: 999px;
    animation: tabeeni-load 1.2s ease-in-out infinite;
  }

  @keyframes tabeeni-load {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(260%); }
  }

  .loader-meta {
    display: flex;
    gap: 10px;
    font-size: 0.86rem;
    color: rgba(255, 255, 255, 0.78);
  }

  /* Top & Bottom Bars */
  .top-bar {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20px 28px 36px;
    background: linear-gradient(to bottom, rgba(0, 0, 0, 0.85) 0%, transparent 100%);
    transition: opacity 0.28s ease;
  }

  .top-bar.hidden,
  .bottom-wrap.hidden {
    opacity: 0;
    pointer-events: none;
  }

  .top-left,
  .top-right,
  .ctrl-left,
  .ctrl-right {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .top-title {
    font-size: 1.08rem;
    font-weight: 700;
  }

  .pill-badge {
    padding: 4px 11px;
    border-radius: 999px;
    background: rgba(20, 20, 26, 0.72);
    font-size: 0.78rem;
    font-weight: 600;
  }

  .bottom-wrap {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    z-index: 20;
    padding: 36px 28px 20px;
    background: linear-gradient(to top, rgba(0, 0, 0, 0.9) 0%, transparent 100%);
    display: flex;
    flex-direction: column;
    gap: 12px;
    transition: opacity 0.28s ease;
  }

  .scrubber {
    padding-block: 6px;
    cursor: pointer;
  }

  .scrubber-track {
    position: relative;
    height: 4px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.24);
    transition: height 0.15s ease;
  }

  .scrubber:hover .scrubber-track {
    height: 6px;
  }

  .scrubber-buffered {
    position: absolute;
    inset-block: 0;
    left: 0;
    background: rgba(255, 255, 255, 0.42);
    border-radius: 999px;
  }

  .scrubber-fill {
    position: relative;
    height: 100%;
    background: #e50914;
    border-radius: 999px;
  }

  .scrubber-thumb {
    position: absolute;
    right: -7px;
    top: 50%;
    width: 12px;
    height: 12px;
    border-radius: 999px;
    background: #e50914;
    transform: translateY(-50%) scale(0.8);
    transition: transform 0.15s ease;
  }

  .scrubber:hover .scrubber-thumb {
    transform: translateY(-50%) scale(1.25);
  }

  .controls-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .icon-btn {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    border: none;
    background: transparent;
    color: #ffffff;
    display: grid;
    place-items: center;
    font-weight: 700;
    font-size: 0.85rem;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .icon-btn:hover {
    background: rgba(255, 255, 255, 0.14);
  }

  .icon-btn.active-cc {
    color: #e50914;
  }

  .icon-btn svg {
    width: 22px;
    height: 22px;
  }

  .skip-btn {
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
  }

  .vol-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  .vol-popup {
    padding: 6px 10px;
    border-radius: 10px;
    background: rgba(20, 20, 24, 0.9);
    border: 1px solid rgba(255, 255, 255, 0.14);
    display: flex;
    align-items: center;
  }

  .vol-popup input {
    width: 84px;
    accent-color: #e50914;
  }

  .time-display {
    font-size: 0.86rem;
    font-variant-numeric: tabular-nums;
    color: rgba(255, 255, 255, 0.86);
  }

  .stats-pill {
    font-size: 0.8rem;
    color: rgba(255, 255, 255, 0.8);
    padding: 4px 10px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.1);
  }

  /* Glassmorphic Subtitles Menu */
  .sub-wrap {
    position: relative;
  }

  .sub-menu {
    position: absolute;
    bottom: 48px;
    right: 0;
    width: min(560px, 90vw);
    max-height: 460px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px;
    border-radius: 16px;
    background: rgba(16, 16, 20, 0.96);
    border: 1px solid rgba(255, 255, 255, 0.16);
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.8);
    color: #fff;
  }

  .sub-list-columns {
    display: grid;
    grid-template-columns: 165px 1fr;
    gap: 10px;
    min-height: 180px;
    max-height: 220px;
  }

  .sub-lang-col {
    display: flex;
    flex-direction: column;
    gap: 4px;
    overflow-y: auto;
    padding-inline-end: 6px;
    border-inline-end: 1px solid rgba(255, 255, 255, 0.1);
  }

  .lang-tab {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 7px 9px;
    border-radius: 8px;
    border: 1px solid transparent;
    background: rgba(255, 255, 255, 0.04);
    color: rgba(255, 255, 255, 0.8);
    font-size: 0.8rem;
    font-weight: 600;
    cursor: pointer;
    text-align: start;
  }

  .lang-tab.active {
    background: rgba(229, 9, 20, 0.22);
    border-color: rgba(229, 9, 20, 0.65);
    color: #fff;
  }

  .lang-count {
    font-size: 0.7rem;
    color: rgba(255, 255, 255, 0.55);
  }

  .sub-item-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .sub-item-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.8rem;
  }

  .sub-menu-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .off-btn {
    padding: 4px 10px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: transparent;
    color: #fff;
    font-size: 0.78rem;
    cursor: pointer;
  }

  .sub-tools {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.06);
    font-size: 0.8rem;
  }

  .tool-group {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .tool-group div {
    display: flex;
    gap: 6px;
  }

  .tool-group button {
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(0, 0, 0, 0.4);
    color: #fff;
    cursor: pointer;
  }

  .tool-group button.active-opt {
    border-color: #e50914;
    background: rgba(229, 9, 20, 0.3);
  }

  .upload-sub-btn {
    padding: 9px 12px;
    border-radius: 10px;
    border: 1px dashed rgba(229, 9, 20, 0.7);
    background: rgba(229, 9, 20, 0.14);
    color: #fff;
    font-weight: 600;
    font-size: 0.82rem;
    cursor: pointer;
  }

  .sub-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow-y: auto;
    max-height: 220px;
  }

  .sub-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.05);
    color: #fff;
    font-size: 0.84rem;
    cursor: pointer;
    text-align: start;
  }

  .sub-item.selected {
    border-color: #e50914;
    background: rgba(229, 9, 20, 0.2);
  }

  .sub-tags {
    display: flex;
    gap: 6px;
    align-items: center;
  }

  .best-tag {
    padding: 2px 7px;
    border-radius: 999px;
    background: #10b981;
    color: #000;
    font-size: 0.7rem;
    font-weight: 800;
  }

  .sub-tag {
    font-size: 0.7rem;
    color: rgba(255, 255, 255, 0.68);
  }

  .sub-empty {
    margin: 0;
    font-size: 0.8rem;
    color: rgba(255, 255, 255, 0.65);
    text-align: center;
    padding: 10px 0;
  }

  /* Watch Party Optional Chat Drawer */
  .party-toggle-btn {
    border: 1px solid rgba(16, 185, 129, 0.5);
    background: rgba(16, 185, 129, 0.22);
    color: #ffffff;
    cursor: pointer;
  }

  .party-drawer {
    position: absolute;
    top: 72px;
    right: 24px;
    z-index: 28;
    width: 300px;
    max-height: calc(100% - 190px);
    display: flex;
    flex-direction: column;
    border-radius: 14px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(14, 14, 18, 0.95);
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.75);
    overflow: hidden;
  }

  .party-drawer-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    font-size: 0.84rem;
  }

  .party-drawer-head button {
    border: none;
    background: transparent;
    color: #fff;
    cursor: pointer;
  }

  .party-drawer-log {
    flex: 1;
    min-height: 180px;
    overflow-y: auto;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 0.82rem;
  }

  .party-msg.system {
    color: rgba(255, 255, 255, 0.6);
    font-size: 0.76rem;
    text-align: center;
  }

  .party-drawer-input {
    display: flex;
    gap: 6px;
    padding: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
  }

  .party-drawer-input input {
    flex: 1;
    min-width: 0;
    height: 34px;
    padding: 0 10px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    font-size: 0.82rem;
  }

  .party-drawer-input button {
    height: 34px;
    padding: 0 12px;
    border-radius: 8px;
    border: none;
    background: #e50914;
    color: #fff;
    font-size: 0.8rem;
    font-weight: 700;
    cursor: pointer;
  }

  .host-only-toast {
    position: absolute;
    top: 76px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 30;
    padding: 8px 18px;
    border-radius: 999px;
    border: 1px solid rgba(248, 113, 113, 0.5);
    background: rgba(20, 20, 24, 0.9);
    backdrop-filter: blur(12px);
    color: #fca5a5;
    font-size: 0.86rem;
    font-weight: 700;
    pointer-events: none;
  }

  .party-quiet-toast {
    position: absolute;
    top: 76px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 29;
    padding: 7px 16px;
    border-radius: 999px;
    border: 1px solid rgba(16, 185, 129, 0.45);
    background: rgba(16, 18, 22, 0.88);
    backdrop-filter: blur(12px);
    color: #6ee7b7;
    font-size: 0.82rem;
    font-weight: 600;
    pointer-events: none;
  }
</style>
