<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { i18n } from '../../tabeeni/i18n.svelte';
  import type { MediaItem, MediaKind } from '../../tabeeni/store.svelte';
  import { discoverCatalog, MOVIE_GENRES, TV_GENRES } from '../../tabeeni/tmdb';
  import PosterCard from './PosterCard.svelte';

  interface Props {
    kind: MediaKind;
    onSelectMedia: (item: MediaItem) => void;
    onPlayMedia: (item: MediaItem) => void;
  }

  let { kind, onSelectMedia, onPlayMedia }: Props = $props();

  let query = $state('');
  let genre = $state<number | null>(null);
  let year = $state('');
  let minRating = $state(0);
  let sortBy = $state<'popularity.desc' | 'vote_average.desc' | 'newest'>('popularity.desc');
  let rootEl = $state<HTMLDivElement | null>(null);
  let page = $state(1);
  let totalPages = $state(1);
  let items = $state<MediaItem[]>([]);
  let isDemo = $state(false);
  let loading = $state(true);

  const genres = $derived(kind === 'movie' ? MOVIE_GENRES : TV_GENRES);
  const heading = $derived(
    kind === 'movie' ? i18n.t.navMovies : kind === 'tv' ? i18n.t.navTv : i18n.t.navAnime,
  );
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: currentYear - 1949 }, (_, i) => String(currentYear - i));

  $effect(() => {
    const lang = i18n.lang;
    const currentKind = kind;
    const q = query;
    const g = genre;
    const y = year;
    const r = minRating;
    const s = sortBy;
    page = 1;
    loading = true;
    discoverCatalog(currentKind, { query: q, genre: g, year: y, minRating: r, sortBy: s }, lang, 1)
      .then((res) => {
        items = res.items;
        totalPages = res.totalPages;
        isDemo = res.isDemo;
      })
      .finally(() => {
        loading = false;
      });
  });

  async function goToPage(targetPage: number): Promise<void> {
    if (targetPage < 1 || targetPage > totalPages || targetPage === page || loading) return;
    loading = true;
    try {
      const res = await discoverCatalog(
        kind,
        { query, genre, year, minRating, sortBy },
        i18n.lang,
        targetPage,
      );
      items = res.items;
      page = targetPage;
      totalPages = res.totalPages;
      isDemo = res.isDemo;
      const scroller = rootEl?.closest('.main-scroll');
      if (scroller) {
        scroller.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      loading = false;
    }
  }

  function resetFilters(): void {
    query = '';
    genre = null;
    year = '';
    minRating = 0;
    sortBy = 'popularity.desc';
  }
</script>

<div class="catalog-page" bind:this={rootEl}>
  <header class="catalog-head">
    <h1>{heading}</h1>
    <div class="filters">
      <input
        type="search"
        bind:value={query}
        placeholder={i18n.t.searchPlaceholder}
        aria-label={i18n.t.searchPlaceholder}
      />

      <select
        value={genre === null ? '' : String(genre)}
        onchange={(e) => {
          const v = (e.currentTarget as HTMLSelectElement).value;
          genre = v === '' ? null : Number(v);
        }}
      >
        <option value="">{i18n.t.filterAllGenres}</option>
        {#each genres as g (g.id)}
          <option value={String(g.id)}>{i18n.lang === 'ar' ? g.ar : g.en}</option>
        {/each}
      </select>

      <select bind:value={year}>
        <option value="">{i18n.t.filterAllYears}</option>
        {#each years as y (y)}
          <option value={y}>{y}</option>
        {/each}
      </select>

      <select
        value={String(minRating)}
        onchange={(e) => (minRating = Number((e.currentTarget as HTMLSelectElement).value))}
      >
        <option value="0">{i18n.t.filterMinRating}</option>
        <option value="6">6.0+</option>
        <option value="7">7.0+</option>
        <option value="8">8.0+</option>
      </select>

      <select bind:value={sortBy}>
        <option value="popularity.desc">{i18n.lang === 'ar' ? 'الأكثر شعبية' : 'Most Popular'}</option>
        <option value="vote_average.desc">{i18n.lang === 'ar' ? 'الأعلى تقييماً' : 'Top Rated'}</option>
        <option value="newest">{i18n.lang === 'ar' ? 'الأحدث' : 'Newest'}</option>
      </select>

      <button type="button" class="reset-btn" onclick={resetFilters}>{i18n.t.filterReset}</button>
    </div>
  </header>

  {#if isDemo && !loading}
    <div class="catalog-warn" role="status">
      {i18n.lang === 'ar'
        ? 'يتم عرض بيانات تجريبية — تأكد من صحة مفتاح TMDB API أو اتصالك بالإنترنت (قد يكون المفتاح مرفوضاً أو تم تجاوز حد الطلبات).'
        : 'Showing demo catalog — check your TMDB API key or internet connection (key may be invalid, rate-limited, or offline).'}
    </div>
  {/if}

  {#if loading}
    <div class="grid">
      {#each Array(12) as _, idx (idx)}
        <div class="skeleton-card"></div>
      {/each}
    </div>
  {:else if items.length === 0}
    <p class="empty">{i18n.t.noResults}</p>
  {:else}
    <div class="grid">
      {#each items as item (`${item.mediaType}-${item.id}`)}
        <PosterCard {item} onSelect={onSelectMedia} onPlay={onPlayMedia} />
      {/each}
    </div>

    {#if totalPages > 1}
      <nav class="pagination-bar" aria-label="Pagination">
        <button
          type="button"
          class="page-btn"
          disabled={page <= 1 || loading}
          onclick={() => void goToPage(page - 1)}
        >
          {i18n.lang === 'ar' ? 'السابق' : 'Previous'}
        </button>
        <span class="page-indicator">
          {i18n.lang === 'ar'
            ? `صفحة ${page} من ${totalPages}`
            : `Page ${page} of ${totalPages}`}
        </span>
        <button
          type="button"
          class="page-btn"
          disabled={page >= totalPages || loading}
          onclick={() => void goToPage(page + 1)}
        >
          {i18n.lang === 'ar' ? 'التالي' : 'Next'}
        </button>
      </nav>
    {/if}
  {/if}
</div>

<style>
  .catalog-page {
    padding: 28px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .catalog-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  .catalog-head h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 800;
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .filters input,
  .filters select {
    height: 40px;
    padding: 0 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 0.9rem;
  }

  .reset-btn,
  .page-btn {
    height: 40px;
    padding: 0 18px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-weight: 600;
    cursor: pointer;
  }

  .reset-btn:hover,
  .page-btn:hover:not(:disabled) {
    background: var(--surface-hover);
  }

  .page-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .pagination-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding-top: 12px;
  }

  .page-indicator {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(172px, 1fr));
    gap: 22px 18px;
    justify-items: start;
    align-items: start;
  }

  .grid :global(.poster-card .title) {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .skeleton-card {
    width: 172px;
    aspect-ratio: 2 / 3;
    border-radius: 12px;
    background: var(--surface);
  }

  .empty {
    color: var(--text-muted);
    padding: 40px 0;
    text-align: center;
  }

  .catalog-warn {
    padding: 10px 16px;
    border-radius: 10px;
    background: var(--accent-soft);
    border: 1px solid rgba(229, 9, 20, 0.35);
    color: var(--text);
    font-size: 0.88rem;
  }
</style>
