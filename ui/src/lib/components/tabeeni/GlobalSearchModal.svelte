<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import type { MediaItem } from '../../tabeeni/store.svelte';
  import { searchMultiTmdb, type MultiSearchResults } from '../../tabeeni/tmdb';
  import PosterCard from './PosterCard.svelte';

  interface Props {
    onClose: () => void;
    onSelectMedia: (item: MediaItem) => void;
  }

  let { onClose, onSelectMedia }: Props = $props();

  let query = $state('');
  let loading = $state(false);
  let results = $state<MultiSearchResults>({ movies: [], tv: [], anime: [], people: [] });
  let timer: ReturnType<typeof setTimeout> | undefined;

  function onInput(): void {
    clearTimeout(timer);
    const q = query.trim();
    if (!q) {
      results = { movies: [], tv: [], anime: [], people: [] };
      return;
    }
    loading = true;
    timer = setTimeout(() => {
      searchMultiTmdb(q, i18n.lang)
        .then((res) => {
          results = res;
        })
        .finally(() => {
          loading = false;
        });
    }, 300);
  }

  onDestroy(() => {
    clearTimeout(timer);
  });

  const hasAny = $derived(
    results.movies.length > 0 ||
      results.tv.length > 0 ||
      results.anime.length > 0 ||
      results.people.length > 0,
  );
</script>

<div class="search-backdrop" onclick={onClose} role="presentation">
  <div
    class="search-dialog"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.key === 'Escape' && onClose()}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <div class="search-input-bar">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-4.35-4.35" />
      </svg>
      <input
        type="search"
        bind:value={query}
        oninput={onInput}
        placeholder={i18n.lang === 'ar'
          ? 'ابحث في الأفلام، المسلسلات، الأنمي، والممثلين... (Ctrl + K)'
          : 'Search movies, TV shows, anime, and actors... (Ctrl + K)'}
      />
      <button type="button" class="esc-btn" onclick={onClose}>ESC</button>
    </div>

    <div class="search-body">
      {#if loading}
        <p class="status">{i18n.lang === 'ar' ? 'جاري البحث...' : 'Searching...'}</p>
      {:else if !query.trim()}
        <p class="status">
          {i18n.lang === 'ar'
            ? 'اكتب اسم فيلم، مسلسل، أنمي، أو ممثل للبحث الفوري.'
            : 'Type a movie, series, anime, or actor name to search.'}
        </p>
      {:else if !hasAny}
        <p class="status">{i18n.t.noResults}</p>
      {:else}
        {#if results.movies.length > 0}
          <section class="cat-group">
            <h3>{i18n.t.navMovies} ({results.movies.length})</h3>
            <div class="cards-row">
              {#each results.movies.slice(0, 10) as m (m.id)}
                <PosterCard
                  item={m}
                  onSelect={(x) => {
                    onSelectMedia(x);
                    onClose();
                  }}
                  onPlay={(x) => {
                    onSelectMedia(x);
                    onClose();
                  }}
                />
              {/each}
            </div>
          </section>
        {/if}

        {#if results.tv.length > 0}
          <section class="cat-group">
            <h3>{i18n.t.navTv} ({results.tv.length})</h3>
            <div class="cards-row">
              {#each results.tv.slice(0, 10) as t (t.id)}
                <PosterCard
                  item={t}
                  onSelect={(x) => {
                    onSelectMedia(x);
                    onClose();
                  }}
                  onPlay={(x) => {
                    onSelectMedia(x);
                    onClose();
                  }}
                />
              {/each}
            </div>
          </section>
        {/if}

        {#if results.anime.length > 0}
          <section class="cat-group">
            <h3>{i18n.t.navAnime} ({results.anime.length})</h3>
            <div class="cards-row">
              {#each results.anime.slice(0, 10) as a (a.id)}
                <PosterCard
                  item={a}
                  onSelect={(x) => {
                    onSelectMedia(x);
                    onClose();
                  }}
                  onPlay={(x) => {
                    onSelectMedia(x);
                    onClose();
                  }}
                />
              {/each}
            </div>
          </section>
        {/if}

        {#if results.people.length > 0}
          <section class="cat-group">
            <h3>{i18n.t.castTitle} ({results.people.length})</h3>
            <div class="people-row">
              {#each results.people.slice(0, 10) as p (p.id)}
                <div class="person-card">
                  {#if p.profileUrl}
                    <img src={p.profileUrl} alt={p.name} loading="lazy" />
                  {:else}
                    <div class="person-fallback">{p.name.slice(0, 1)}</div>
                  {/if}
                  <strong>{p.name}</strong>
                  <span>{p.department}</span>
                </div>
              {/each}
            </div>
          </section>
        {/if}
      {/if}
    </div>
  </div>
</div>

<style>
  .search-backdrop {
    position: fixed;
    inset: 0;
    z-index: 130;
    background: rgba(0, 0, 0, 0.82);
    backdrop-filter: blur(10px);
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding: 48px 24px;
  }

  .search-dialog {
    width: 100%;
    max-width: 960px;
    max-height: 84vh;
    display: flex;
    flex-direction: column;
    border-radius: 18px;
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    overflow: hidden;
  }

  .search-input-bar {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 18px;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }

  .search-input-bar input {
    flex: 1;
    border: none;
    background: transparent;
    color: var(--text);
    font-size: 1.05rem;
    outline: none;
  }

  .esc-btn {
    padding: 4px 10px;
    border-radius: 6px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text-muted);
    font-size: 0.76rem;
    cursor: pointer;
  }

  .search-body {
    padding: 20px 24px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .status {
    text-align: center;
    color: var(--text-muted);
    padding: 36px 0;
  }

  .cat-group h3 {
    margin: 0 0 12px;
    font-size: 1.05rem;
  }

  .cards-row,
  .people-row {
    display: flex;
    gap: 14px;
    overflow-x: auto;
    padding: 8px 4px 14px;
  }

  .person-card {
    width: 104px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 0.8rem;
  }

  .person-card img,
  .person-fallback {
    width: 104px;
    height: 128px;
    border-radius: 12px;
    object-fit: cover;
    background: var(--surface);
    display: grid;
    place-items: center;
    font-weight: 800;
    font-size: 1.3rem;
  }

  .person-card span {
    font-size: 0.74rem;
    color: var(--text-muted);
  }
</style>
