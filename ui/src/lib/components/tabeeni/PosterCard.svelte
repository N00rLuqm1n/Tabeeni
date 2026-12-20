<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { store, type MediaItem } from '../../tabeeni/store.svelte';

  interface Props {
    item: MediaItem;
    onSelect: (item: MediaItem) => void;
    onPlay: (item: MediaItem) => void;
  }

  let { item, onSelect, onPlay }: Props = $props();
  const favored = $derived(store.isFavorite(item.id, item.mediaType));
</script>

<article class="poster-card">
  <div
    class="poster-media"
    style:background={item.posterUrl
      ? undefined
      : `linear-gradient(155deg, ${item.accentColor ?? '#b91c1c'} 0%, #121216 90%)`}
    onclick={() => onSelect(item)}
    role="button"
    tabindex="0"
    onkeydown={(e) => e.key === 'Enter' && onSelect(item)}
  >
    {#if item.posterUrl}
      <img src={item.posterUrl} alt={item.title} loading="lazy" />
    {:else}
      <div class="fallback-art">
        <span class="fallback-kind">
          {item.kind === 'anime' ? i18n.t.animeLabel : item.kind === 'tv' ? i18n.t.tvLabel : i18n.t.movieLabel}
        </span>
        <span class="fallback-title">{item.title}</span>
        <span class="fallback-year">{item.year}</span>
      </div>
    {/if}

    <div class="rating-badge">★ {item.rating.toFixed(1)}</div>

    <div class="hover-overlay">
      <button
        type="button"
        class="play-circle"
        onclick={(e) => {
          e.stopPropagation();
          onPlay(item);
        }}
        title={i18n.t.heroPlay}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5.25L19 12L7 18.75V5.25Z"/></svg>
      </button>
      <button
        type="button"
        class="fav-circle"
        class:active={favored}
        onclick={(e) => {
          e.stopPropagation();
          store.toggleFavorite(item);
        }}
        title={favored ? i18n.t.inFavorites : i18n.t.addFavorite}
      >
        {favored ? '♥' : '♡'}
      </button>
    </div>
  </div>

  <div class="meta">
    <h3 class="title" title={item.title}>{item.title}</h3>
    <div class="sub">
      <span>{item.year}</span>
      <span>•</span>
      <span>{item.kind === 'anime' ? i18n.t.animeLabel : item.kind === 'tv' ? i18n.t.tvLabel : i18n.t.movieLabel}</span>
    </div>
  </div>
</article>

<style>
  .poster-card {
    width: 172px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .poster-media {
    position: relative;
    width: 100%;
    aspect-ratio: 2 / 3;
    border-radius: 12px;
    overflow: hidden;
    background: var(--surface);
    border: 1px solid var(--border);
    cursor: pointer;
    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.24s ease;
  }

  .poster-card:hover .poster-media {
    transform: translateY(-5px) scale(1.05);
    border-color: rgba(255, 255, 255, 0.28);
    box-shadow: var(--shadow);
  }

  .poster-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .fallback-art {
    width: 100%;
    height: 100%;
    padding: 16px 14px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 6px;
    color: #fff;
  }

  .fallback-kind {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    opacity: 0.75;
  }

  .fallback-title {
    font-size: 1rem;
    font-weight: 700;
    line-height: 1.25;
  }

  .fallback-year {
    font-size: 0.78rem;
    opacity: 0.7;
  }

  .rating-badge {
    position: absolute;
    top: 8px;
    inset-inline-start: 8px;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.72);
    backdrop-filter: blur(6px);
    color: var(--gold);
    font-size: 0.74rem;
    font-weight: 700;
  }

  .hover-overlay {
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, rgba(0, 0, 0, 0.85) 0%, transparent 55%);
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 12px;
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  .poster-card:hover .hover-overlay {
    opacity: 1;
  }

  .play-circle,
  .fav-circle {
    width: 36px;
    height: 36px;
    border-radius: 999px;
    border: none;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .play-circle {
    background: var(--accent);
    color: #fff;
  }

  .fav-circle {
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
    font-size: 1rem;
  }

  .fav-circle.active {
    color: var(--accent);
    background: rgba(255, 255, 255, 0.92);
  }

  .meta {
    padding-inline: 2px;
  }

  .title {
    margin: 0;
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sub {
    display: flex;
    gap: 6px;
    font-size: 0.76rem;
    color: var(--text-muted);
    margin-top: 2px;
  }
</style>
