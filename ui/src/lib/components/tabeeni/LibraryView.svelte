<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { store, type MediaItem } from '../../tabeeni/store.svelte';
  import PosterCard from './PosterCard.svelte';

  interface Props {
    onSelectMedia: (item: MediaItem) => void;
    onPlayMedia: (item: MediaItem) => void;
  }

  let { onSelectMedia, onPlayMedia }: Props = $props();
  let tab = $state<'favorites' | 'watchLater' | 'history'>('favorites');

  const currentItems = $derived(
    tab === 'favorites'
      ? store.favorites
      : tab === 'watchLater'
        ? store.watchLater
        : store.history,
  );

  function removeItem(item: MediaItem): void {
    if (tab === 'favorites') store.removeFavorite(item.id, item.mediaType);
    else if (tab === 'watchLater') store.removeWatchLater(item.id, item.mediaType);
    else store.removeFromHistory(item.id, item.mediaType);
  }
</script>

<div class="library-page">
  <header class="head">
    <h1>{i18n.t.navLibrary}</h1>
    <div class="tabs">
      <button
        type="button"
        class:active={tab === 'favorites'}
        onclick={() => (tab = 'favorites')}
      >
        {i18n.t.libraryFavorites} ({store.favorites.length})
      </button>
      <button
        type="button"
        class:active={tab === 'watchLater'}
        onclick={() => (tab = 'watchLater')}
      >
        {i18n.t.libraryWatchLater} ({store.watchLater.length})
      </button>
      <button
        type="button"
        class:active={tab === 'history'}
        onclick={() => (tab = 'history')}
      >
        {i18n.t.libraryHistory} ({store.history.length})
      </button>
    </div>
    {#if tab === 'history' && store.history.length > 0}
      <button type="button" class="clear-btn" onclick={() => store.clearHistory()}>
        {i18n.lang === 'ar' ? 'مسح السجل بالكامل' : i18n.t.clearHistory}
      </button>
    {/if}
  </header>

  {#if currentItems.length === 0}
    <div class="empty-box">{i18n.t.libraryEmpty}</div>
  {:else}
    <div class="grid">
      {#each currentItems as item (`${tab}-${item.mediaType}-${item.id}`)}
        <div class="lib-item">
          <PosterCard {item} onSelect={onSelectMedia} onPlay={onPlayMedia} />
          <button
            type="button"
            class="del-card-btn"
            title={i18n.t.remove}
            onclick={(e) => {
              e.stopPropagation();
              removeItem(item);
            }}
          >
            ✕
          </button>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .library-page {
    padding: 28px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
  }

  .head h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 800;
  }

  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    flex: 1;
  }

  .tabs button {
    padding: 8px 16px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-muted);
    font-weight: 600;
    cursor: pointer;
  }

  .tabs button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .clear-btn {
    padding: 8px 14px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    cursor: pointer;
  }

  .empty-box {
    padding: 64px 24px;
    text-align: center;
    border-radius: 16px;
    border: 1px dashed var(--border);
    color: var(--text-muted);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(172px, 1fr));
    gap: 22px 18px;
  }

  .lib-item {
    position: relative;
  }

  .del-card-btn {
    position: absolute;
    top: 8px;
    inset-inline-end: 8px;
    z-index: 5;
    width: 26px;
    height: 26px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.25);
    background: rgba(0, 0, 0, 0.78);
    color: #fff;
    font-size: 0.76rem;
    cursor: pointer;
    display: grid;
    place-items: center;
  }

  .del-card-btn:hover {
    background: var(--accent);
    border-color: var(--accent);
  }
</style>
