<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { i18n } from '../../tabeeni/i18n.svelte';
  import ProviderLogo from '../../tabeeni/ProviderLogo.svelte';
  import { getProvider, type ProviderId } from '../../tabeeni/providers';
  import type { MediaItem } from '../../tabeeni/store.svelte';
  import { discoverByProvider } from '../../tabeeni/tmdb';
  import PosterCard from './PosterCard.svelte';

  interface Props {
    providerId: ProviderId;
    onBack: () => void;
    onSelectMedia: (item: MediaItem) => void;
    onPlayMedia: (item: MediaItem) => void;
  }

  let { providerId, onBack, onSelectMedia, onPlayMedia }: Props = $props();

  let tab = $state<'all' | 'movie' | 'tv' | 'anime'>('all');
  let items = $state<MediaItem[]>([]);
  let loading = $state(true);

  const provider = $derived(getProvider(providerId));

  $effect(() => {
    const p = provider;
    const t = tab;
    const lang = i18n.lang;
    loading = true;
    discoverByProvider(p, t, lang)
      .then((res) => {
        items = res.items;
      })
      .finally(() => {
        loading = false;
      });
  });
</script>

<div class="provider-page">
  <header class="provider-banner" style:background={provider.bgGradient}>
    <button type="button" class="back-btn" onclick={onBack}>← {i18n.t.backHome}</button>
    <div class="banner-logo">
      <ProviderLogo id={provider.id} />
    </div>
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

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(172px, 1fr));
    gap: 22px 18px;
  }

  .loading,
  .empty {
    color: var(--text-muted);
    padding: 36px 0;
    text-align: center;
  }
</style>
