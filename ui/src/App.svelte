<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { listen } from '@tauri-apps/api/event';
  import { onDestroy, onMount } from 'svelte';
  import { setMinimizeToTrayEnabled, stopStream, type StreamInfo } from './lib/ipc';
  import CatalogView from './lib/components/tabeeni/CatalogView.svelte';
  import GlobalSearchModal from './lib/components/tabeeni/GlobalSearchModal.svelte';
  import HomeView from './lib/components/tabeeni/HomeView.svelte';
  import LibraryView from './lib/components/tabeeni/LibraryView.svelte';
  import LiveTvView from './lib/components/tabeeni/LiveTvView.svelte';
  import MediaDetailModal from './lib/components/tabeeni/MediaDetailModal.svelte';
  import PersonDetailModal from './lib/components/tabeeni/PersonDetailModal.svelte';
  import ProfileCreateModal from './lib/components/tabeeni/ProfileCreateModal.svelte';
  import ProfilesView from './lib/components/tabeeni/ProfilesView.svelte';
  import ProviderView from './lib/components/tabeeni/ProviderView.svelte';
  import Sidebar, { type PageId } from './lib/components/tabeeni/Sidebar.svelte';
  import TabeeniPlayer, { type PlayerMetadata } from './lib/components/tabeeni/TabeeniPlayer.svelte';
  import TabeeniSettingsView from './lib/components/tabeeni/TabeeniSettingsView.svelte';
  import ToastPopupView from './lib/components/tabeeni/ToastPopupView.svelte';
  import WatchTogetherView from './lib/components/tabeeni/WatchTogetherView.svelte';
  import WelcomeTmdbModal from './lib/components/tabeeni/WelcomeTmdbModal.svelte';
  import UpdateModal from './lib/components/tabeeni/UpdateModal.svelte';
  import { i18n } from './lib/tabeeni/i18n.svelte';
  import { startNotificationScheduler } from './lib/tabeeni/notifications';
  import { updater } from './lib/tabeeni/updater.svelte';
  import type { ProviderId } from './lib/tabeeni/providers';
  import { seedDefaultAddonsIfNeeded, store, type MediaItem } from './lib/tabeeni/store.svelte';
  import { getTmdbApiKey } from './lib/tabeeni/tmdb';
  import { watchParty } from './lib/tabeeni/watchParty.svelte';

  const isToastWindow =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('toast') === '1';

  let activePage = $state<PageId>('home');
  let activeProvider = $state<ProviderId>('netflix');
  let modalItem = $state<MediaItem | null>(null);
  let selectedPerson = $state<{ id: number; name: string } | null>(null);
  let modalInitialSeason = $state<number | undefined>(undefined);
  let modalInitialEpisode = $state<number | undefined>(undefined);
  let modalPreferredInfoHash = $state<string | undefined>(undefined);
  let modalAutoPlayNext = $state(false);
  let torrentModalOpen = $state(false);
  let activeStream = $state<{ info: StreamInfo; meta: PlayerMetadata } | null>(null);
  let showWelcomeTmdb = $state(false);
  let showProfileSetup = $state(false);
  let showGlobalSearch = $state(false);
  let homeFeedVersion = $state(0);

  function handleGlobalKeydown(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      showGlobalSearch = !showGlobalSearch;
    }
  }

  onMount(() => {
    if (isToastWindow) {
      const splash = document.getElementById('boot-splash');
      splash?.remove();
      return;
    }
    seedDefaultAddonsIfNeeded();
    void setMinimizeToTrayEnabled(store.appBehavior.minimizeToTray).catch(() => undefined);
    const stopNotifScheduler = startNotificationScheduler(() => i18n.lang);
    const updateCheckTimer = setTimeout(() => {
      void updater.checkForUpdates(true);
    }, 5000);
    let unlistenOpenMedia: (() => void) | undefined;
    void listen<{ id: number; mediaType: 'movie' | 'tv' }>('tabeeni-open-media', (ev) => {
      const apiKey = getTmdbApiKey();
      const { id, mediaType } = ev.payload;
      if (!apiKey) return;
      void fetch(
        `https://api.themoviedb.org/3/${mediaType}/${id}?api_key=${encodeURIComponent(apiKey)}&language=${i18n.lang === 'ar' ? 'ar-SA' : 'en-US'}`,
      )
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            d: {
              id?: number;
              title?: string;
              name?: string;
              original_title?: string;
              original_name?: string;
              overview?: string;
              poster_path?: string | null;
              backdrop_path?: string | null;
              vote_average?: number;
              release_date?: string;
              first_air_date?: string;
            } | null,
          ) => {
            if (!d?.id) return;
            openMedia({
              id: d.id,
              mediaType,
              kind: mediaType,
              title: d.title ?? d.name ?? '',
              originalTitle: d.original_title ?? d.original_name,
              overview: d.overview ?? '',
              posterUrl: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : null,
              backdropUrl: d.backdrop_path
                ? `https://image.tmdb.org/t/p/original${d.backdrop_path}`
                : null,
              rating: d.vote_average ?? 0,
              year: (d.release_date ?? d.first_air_date ?? '').slice(0, 4),
              genres: [],
            });
          },
        )
        .catch(() => undefined);
    })
      .then((fn) => {
        unlistenOpenMedia = fn;
      })
      .catch(() => undefined);
    if (!getTmdbApiKey()) {
      showWelcomeTmdb = true;
    } else if (store.profiles.length === 0) {
      showProfileSetup = true;
    }
    window.addEventListener('keydown', handleGlobalKeydown);
    const unsubRemoteMedia = watchParty.onRemoteMedia((shared) => {
      // Auto-launch the shared movie/episode directly for guests.
      if (watchParty.role !== 'guest') return;
      if (shared.streamUrl && /^https?:\/\//i.test(shared.streamUrl)) {
        if (activeStream && activeStream.info.streamId > 0) {
          void stopStream(activeStream.info.streamId).catch(() => undefined);
        }
        modalItem = null;
        torrentModalOpen = false;
        activeStream = {
          info: {
            streamId: 0,
            url: shared.streamUrl,
            fileName: shared.mediaItem.title,
            length: 0,
            resumePositionSecs: null,
          },
          meta: {
            title: shared.mediaItem.title,
            backdropUrl: shared.mediaItem.backdropUrl ?? null,
            sourceLabel: shared.sourceName ?? 'Watch Party',
            imdbId: shared.imdbId ?? null,
            mediaType: shared.mediaItem.mediaType,
            season: shared.season,
            episode: shared.episode,
            mediaItem: shared.mediaItem,
          },
        };
        return;
      }
      if (activeStream && activeStream.info.streamId > 0) {
        void stopStream(activeStream.info.streamId).catch(() => undefined);
        activeStream = null;
      }
      torrentModalOpen = false;
      modalInitialSeason = shared.season;
      modalInitialEpisode = shared.episode;
      modalPreferredInfoHash = shared.infoHash ?? undefined;
      modalAutoPlayNext = true;
      modalItem = shared.mediaItem;
    });
    const splash = document.getElementById('boot-splash');
    if (splash) {
      splash.classList.add('hidden');
      setTimeout(() => splash.remove(), 400);
    }
    return () => {
      clearTimeout(updateCheckTimer);
      stopNotifScheduler();
      unlistenOpenMedia?.();
      unsubRemoteMedia();
    };
  });

  onDestroy(() => {
    window.removeEventListener('keydown', handleGlobalKeydown);
  });

  function openMedia(item: MediaItem): void {
    torrentModalOpen = false;
    modalInitialSeason = undefined;
    modalInitialEpisode = undefined;
    modalPreferredInfoHash = undefined;
    modalAutoPlayNext = false;
    modalItem = item;
  }

  function playMedia(item: MediaItem): void {
    store.addHistory(item);
    torrentModalOpen = false;
    modalInitialSeason = undefined;
    modalInitialEpisode = undefined;
    modalPreferredInfoHash = undefined;
    modalAutoPlayNext = false;
    modalItem = item;
  }

  function openProvider(id: ProviderId): void {
    activeProvider = id;
    activePage = 'provider';
  }

  function handleStreamReady(stream: StreamInfo, meta: PlayerMetadata): void {
    modalItem = null;
    modalInitialSeason = undefined;
    modalInitialEpisode = undefined;
    modalPreferredInfoHash = undefined;
    modalAutoPlayNext = false;
    torrentModalOpen = false;
    activeStream = { info: stream, meta };
  }

  function handlePlayNextEpisode(season: number, episode: number): void {
    const nextItem = activeStream?.meta.mediaItem ?? null;
    const prevImdbId = activeStream?.meta.imdbId ?? null;
    if (activeStream) {
      if (activeStream.info.streamId > 0) {
        void stopStream(activeStream.info.streamId).catch(() => undefined);
      }
      activeStream = null;
    }
    if (!nextItem) return;
    if (watchParty.connected && watchParty.role === 'host') {
      watchParty.shareMedia({
        mediaItem: nextItem,
        imdbId: prevImdbId,
        season,
        episode,
      });
    }
    torrentModalOpen = false;
    modalInitialSeason = season;
    modalInitialEpisode = episode;
    modalPreferredInfoHash = undefined;
    modalAutoPlayNext = true;
    modalItem = nextItem;
  }

  function closePlayer(): void {
    if (activeStream) {
      if (activeStream.info.streamId > 0) {
        void stopStream(activeStream.info.streamId).catch(() => undefined);
      }
      activeStream = null;
    }
  }
</script>

{#if isToastWindow}
  <ToastPopupView />
{:else if activeStream}
  <div class="player-host">
    {#key `${activeStream.info.streamId}:${activeStream.info.url}`}
      <TabeeniPlayer
        stream={activeStream.info}
        meta={activeStream.meta}
        onBack={closePlayer}
        onPlayNext={handlePlayNextEpisode}
      />
    {/key}
  </div>
{:else}
  <div class="tabeeni-shell" dir={i18n.dir}>
    <Sidebar
      {activePage}
      onNavigate={(p) => (activePage = p)}
      onOpenTorrent={() => {
        modalItem = null;
        torrentModalOpen = true;
      }}
      onOpenSearch={() => (showGlobalSearch = true)}
      onLockProfile={() => (activePage = 'profiles')}
    />

    <main class="main-scroll">
      {#if activePage === 'home'}
        {#key homeFeedVersion}
          <HomeView
            onSelectMedia={openMedia}
            onPlayMedia={playMedia}
            onSelectProvider={openProvider}
            onOpenSettings={() => (activePage = 'settings')}
          />
        {/key}
      {:else if activePage === 'movies'}
        <CatalogView kind="movie" onSelectMedia={openMedia} onPlayMedia={playMedia} />
      {:else if activePage === 'tv'}
        <CatalogView kind="tv" onSelectMedia={openMedia} onPlayMedia={playMedia} />
      {:else if activePage === 'anime'}
        <CatalogView kind="anime" onSelectMedia={openMedia} onPlayMedia={playMedia} />
      {:else if activePage === 'provider'}
        <ProviderView
          providerId={activeProvider}
          onBack={() => (activePage = 'home')}
          onSelectMedia={openMedia}
          onPlayMedia={playMedia}
        />
      {:else if activePage === 'library'}
        <LibraryView onSelectMedia={openMedia} onPlayMedia={playMedia} />
      {:else if activePage === 'live'}
        <LiveTvView />
      {:else if activePage === 'watchTogether'}
        <WatchTogetherView
          onOpenSharedMedia={(sharedItem, season, episode) => {
            torrentModalOpen = false;
            modalInitialSeason = season;
            modalInitialEpisode = episode;
            modalPreferredInfoHash = watchParty.activeMedia?.infoHash ?? undefined;
            modalAutoPlayNext = true;
            modalItem = sharedItem;
          }}
        />
      {:else if activePage === 'profiles'}
        <ProfilesView onUnlocked={() => (activePage = 'home')} />
      {:else if activePage === 'settings'}
        <TabeeniSettingsView onDone={() => (activePage = 'home')} />
      {/if}
    </main>
  </div>
{/if}

{#if !isToastWindow && showWelcomeTmdb}
  <WelcomeTmdbModal
    onSaved={() => {
      showWelcomeTmdb = false;
      homeFeedVersion += 1;
      if (store.profiles.length === 0) showProfileSetup = true;
    }}
    onSkip={() => {
      showWelcomeTmdb = false;
      if (store.profiles.length === 0) showProfileSetup = true;
    }}
  />
{/if}

{#if !isToastWindow && showProfileSetup}
  <ProfileCreateModal onCreated={() => (showProfileSetup = false)} />
{/if}

{#if !isToastWindow && showGlobalSearch}
  <GlobalSearchModal
    onClose={() => (showGlobalSearch = false)}
    onSelectMedia={openMedia}
  />
{/if}

{#if !isToastWindow && (modalItem || torrentModalOpen)}
  <MediaDetailModal
    item={modalItem}
    torrentOnly={torrentModalOpen}
    initialSeason={modalInitialSeason}
    initialEpisode={modalInitialEpisode}
    preferredInfoHash={modalPreferredInfoHash}
    autoPlayNext={modalAutoPlayNext}
    onClose={() => {
      modalItem = null;
      modalInitialSeason = undefined;
      modalInitialEpisode = undefined;
      modalPreferredInfoHash = undefined;
      modalAutoPlayNext = false;
      torrentModalOpen = false;
    }}
    onSelectItem={(next) => {
      torrentModalOpen = false;
      modalInitialSeason = undefined;
      modalInitialEpisode = undefined;
      modalPreferredInfoHash = undefined;
      modalAutoPlayNext = false;
      modalItem = next;
    }}
    onSelectPerson={(id, name) => {
      selectedPerson = { id, name };
    }}
    onStreamReady={handleStreamReady}
  />
{/if}

{#if !isToastWindow}
  <UpdateModal />
{/if}

{#if !isToastWindow && selectedPerson}
  <PersonDetailModal
    personId={selectedPerson.id}
    personName={selectedPerson.name}
    onClose={() => (selectedPerson = null)}
    onSelectMedia={(next) => {
      selectedPerson = null;
      openMedia(next);
    }}
  />
{/if}

<style>
  .tabeeni-shell {
    display: flex;
    width: 100%;
    height: 100%;
    background: var(--bg);
    color: var(--text);
    overflow: hidden;
  }

  .main-scroll {
    flex: 1;
    min-width: 0;
    height: 100%;
    overflow-y: auto;
    overflow-x: hidden;
  }

  .player-host {
    width: 100%;
    height: 100%;
    background: #000;
  }
</style>
