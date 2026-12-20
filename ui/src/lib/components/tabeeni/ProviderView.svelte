<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { i18n } from '../../tabeeni/i18n.svelte';
  import ProviderLogo from '../../tabeeni/ProviderLogo.svelte';
  import { getProvider, type ProviderId } from '../../tabeeni/providers';
  import type { MediaItem } from '../../tabeeni/store.svelte';
  import { discoverByProvider, type ProviderSortMode } from '../../tabeeni/tmdb';
  import PosterCard from './PosterCard.svelte';

  interface Props {
    providerId: ProviderId;
    onBack: () => void;
    onSelectMedia: (item: MediaItem) => void;
    onPlayMedia: (item: MediaItem) => void;
  }

  let { providerId, onBack, onSelectMedia, onPlayMedia }: Props = $props();

  let tab = $state<'all' | 'movie' | 'tv' | 'anime'>('all');
  let sortMode = $state<ProviderSortMode>('popularity.desc');
  let page = $state(1);
  let totalPages = $state(1);
  let items = $state<MediaItem[]>([]);
  let loading = $state(true);
  let loadingMore = $state(false);

  const provider = $derived(getProvider(providerId));

  $effect(() => {
    const p = provider;
    const t = tab;
    const s = sortMode;
    const lang = i18n.lang;
    page = 1;
    loading = true;
    discoverByProvider(p, t, lang, 1, s)
      .then((res) => {
        items = res.items;
        totalPages = res.totalPages;
      })
      .finally(() => {
        loading = false;
      });
  });

  async function loadMore(): Promise<void> {
    if (loadingMore || page >= totalPages) return;
    loadingMore = true;
    try {
      const nextPage = page + 1;
      const res = await discoverByProvider(provider, tab, i18n.lang, nextPage, sortMode);
      const seen = new Set(items.map((x) => `${x.mediaType}-${x.id}`));
      const fresh = res.items.filter((x) => !seen.has(`${x.mediaType}-${x.id}`));
      items = [...items, ...fresh];
      page = nextPage;
      totalPages = res.totalPages;
    } finally {
      loadingMore = false;
    }
  }
</script>

<div class="provider-page">
  <header class="provider-banner" style:background={provider.bgGradient}>
    <button type="button" class="back-btn" onclick={onBack}>← {i18n.t.backHome}</button>
    <div class="banner-logo">
      <ProviderLogo id={provider.id} />
    </div>
    <div class="controls-row">
      <div class="tabs">
        {#each [
          { id: 'all' as const, label: i18n.t.providerTabAll },
          { id: 'movie' as const, label: i18n.t.providerTabMovies },
          { id: 'tv' as const, label: i18n.t.providerTabTv },
          { id: 'anime' as const, label: i18n.t.providerTabAnime },
        ] as t (t.id)}
          <button
            type="button"
            class="tab-btn"
            class:active={tab === t.id}
            onclick={() => (tab = t.id)}
          >
            {t.label}
          </button>
        {/each}
      </div>

      <select class="sort-select" bind:value={sortMode} aria-label="Sort">
        <option value="popularity.desc">{i18n.lang === 'ar' ? 'الأكثر شهرة' : 'Most Popular'}</option>
        <option value="newest">{i18n.lang === 'ar' ? 'الأحدث' : 'Newest'}</option>
        <option value="vote_average.desc">{i18n.lang === 'ar' ? 'الأعلى تقييماً' : 'Top Rated'}</option>
        <option value="chronological">
          {i18n.lang === 'ar' ? 'حسب التسلسل الزمني' : 'Chronological'}
        </option>
      </select>
    </div>
  </header>

  {#if loading}
    <p class="loading">...</p>
  {:else if items.length === 0}
    <p class="empty">{i18n.t.noResults}</p>
  {:else}
    <div class="grid">
      {#each items as item (`${item.mediaType}-${item.id}`)}
        <PosterCard {item} onSelect={onSelectMedia} onPlay={onPlayMedia} />
      {/each}
    </div>

    {#if page < totalPages}
      <div class="more-wrap">
        <button type="button" class="more-btn" disabled={loadingMore} onclick={() => void loadMore()}>
          {#if loadingMore}
            {i18n.lang === 'ar' ? 'جاري التحميل...' : 'Loading...'}
          {:else}
            {i18n.lang === 'ar' ? `عرض المزيد (${page} / ${totalPages})` : `Load More (${page} / ${totalPages})`}
          {/if}
        </button>
      </div>
    {/if}
  {/if}
</div>

<style>
  .provider-page {
    padding: 24px 28px 48px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .provider-banner {
    border-radius: 18px;
    padding: 24px 28px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 18px;
  }

  .back-btn {
    padding: 7px 14px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(0, 0, 0, 0.35);
    color: #fff;
    cursor: pointer;
    font-size: 0.86rem;
  }

  .banner-logo {
    width: 240px;
    height: 76px;
  }

  .controls-row {
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .tab-btn {
    padding: 8px 18px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.08);
    color: #e4e4e7;
    font-weight: 600;
    cursor: pointer;
  }

  .tab-btn.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .sort-select {
    height: 38px;
    padding: 0 14px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(0, 0, 0, 0.45);
    color: #fff;
    font-size: 0.86rem;
    font-weight: 600;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(172px, 1fr));
    gap: 22px 18px;
  }

  .more-wrap {
    display: flex;
    justify-content: center;
    padding-top: 8px;
  }

  .more-btn {
    height: 42px;
    padding: 0 28px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-weight: 700;
    font-size: 0.9rem;
    cursor: pointer;
  }

  .more-btn:hover:not(:disabled) {
    background: var(--surface-hover);
    border-color: var(--accent);
  }

  .more-btn:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .loading,
  .empty {
    color: var(--text-muted);
    padding: 36px 0;
    text-align: center;
  }
</style>
