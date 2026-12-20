<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import ProviderLogo from '../../tabeeni/ProviderLogo.svelte';
  import { PROVIDERS, type ProviderId } from '../../tabeeni/providers';
  import { store, type ContinueItem, type MediaItem } from '../../tabeeni/store.svelte';
  import { fetchHomeFeed, type HomeFeed } from '../../tabeeni/tmdb';
  import PosterCard from './PosterCard.svelte';

  interface Props {
    onSelectMedia: (item: MediaItem) => void;
    onPlayMedia: (item: MediaItem) => void;
    onSelectProvider: (id: ProviderId) => void;
    onOpenSettings: () => void;
  }

  let { onSelectMedia, onPlayMedia, onSelectProvider, onOpenSettings }: Props = $props();

  let feed = $state<HomeFeed | null>(null);
  let loading = $state(true);
  let providersRow = $state<HTMLDivElement | null>(null);
  let heroIndex = $state(0);
  let heroPaused = $state(false);
  let heroTimer: ReturnType<typeof setInterval> | undefined;

  const heroItems = $derived(
    feed ? feed.trending.slice(0, 6) : [],
  );

  $effect(() => {
    const lang = i18n.lang;
    loading = true;
    fetchHomeFeed(lang)
      .then((res) => {
        feed = res;
        heroIndex = 0;
      })
      .finally(() => {
        loading = false;
      });
  });

  $effect(() => {
    clearInterval(heroTimer);
    const count = heroItems.length;
    if (count <= 1 || heroPaused) return;
    heroTimer = setInterval(() => {
      heroIndex = (heroIndex + 1) % count;
    }, 8000);
    return () => clearInterval(heroTimer);
  });

  onDestroy(() => {
    clearInterval(heroTimer);
  });

  function stepHero(delta: -1 | 1): void {
    const count = heroItems.length;
    if (count === 0) return;
    heroIndex = (heroIndex + delta + count) % count;
  }

  function scrollRow(el: HTMLElement | null, dir: -1 | 1): void {
    if (!el) return;
    const step = 540 * (i18n.dir === 'rtl' ? -dir : dir);
    el.scrollBy({ left: step, behavior: 'smooth' });
  }
</script>

<div class="home">
  {#if feed?.isDemo}
    <div class="demo-banner">
      <span>{i18n.t.demoBanner}</span>
      <button type="button" onclick={onOpenSettings}>{i18n.t.openSettings}</button>
    </div>
  {/if}

  {#if loading && !feed}
    <div class="hero-skeleton"></div>
  {:else if feed}
    {@const hero = heroItems[heroIndex] ?? feed.hero}
    {@const heroInLib = store.isFavorite(hero.id, hero.mediaType)}
    <section
      class="hero"
      aria-label="Featured"
      onmouseenter={() => (heroPaused = true)}
      onmouseleave={() => (heroPaused = false)}
    >
      {#each heroItems as slide, idx (slide.id)}
        <div class="hero-slide" class:active={idx === heroIndex}>
          {#if slide.backdropUrl}
            <img src={slide.backdropUrl} alt={slide.title} class="hero-bg-img" />
          {:else}
            <div
              class="hero-bg-fallback"
              style:background={`radial-gradient(circle at 30% 35%, ${slide.accentColor ?? '#b91c1c'}66 0%, #09090c 75%)`}
            ></div>
          {/if}
        </div>
      {/each}
      <div class="hero-scrim"></div>

      {#if heroItems.length > 1}
        <button type="button" class="hero-arrow prev" aria-label="Previous" onclick={() => stepHero(-1)}>
          ‹
        </button>
        <button type="button" class="hero-arrow next" aria-label="Next" onclick={() => stepHero(1)}>
          ›
        </button>
      {/if}

      {#key hero.id}
        <div class="hero-content">
          <div class="hero-badges">
            <span class="badge-accent">{i18n.t.rowTrending}</span>
            <span class="badge-rating">★ {hero.rating.toFixed(1)}</span>
            <span class="badge-year">{hero.year}</span>
          </div>
          <h1>{hero.title}</h1>
          <p class="hero-overview">{hero.overview}</p>
          <div class="hero-actions">
            <button type="button" class="btn-play" onclick={() => onPlayMedia(hero)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5.25L19 12L7 18.75V5.25Z"/></svg>
              <span>{i18n.t.heroPlay}</span>
            </button>
            <button type="button" class="btn-secondary" onclick={() => onSelectMedia(hero)}>
              <span>{i18n.t.heroDetails}</span>
            </button>
            <button
              type="button"
              class="btn-secondary"
              onclick={() => store.toggleFavorite(hero)}
            >
              <span>{heroInLib ? '✓ ' + i18n.t.heroInLibrary : '+ ' + i18n.t.heroAddLibrary}</span>
            </button>
          </div>
        </div>
      {/key}

      {#if heroItems.length > 1}
        <div class="hero-dots">
          {#each heroItems as item, idx (item.id)}
            <button
              type="button"
              class="dot"
              class:active={idx === heroIndex}
              aria-label={`Slide ${idx + 1}`}
              onclick={() => (heroIndex = idx)}
            ></button>
          {/each}
        </div>
      {/if}
    </section>

    <section class="section">
      <div class="section-head">
        <h2>{i18n.t.providersTitle}</h2>
        <div class="scroll-btns">
          <button type="button" aria-label="Scroll back" onclick={() => scrollRow(providersRow, -1)}>‹</button>
          <button type="button" aria-label="Scroll forward" onclick={() => scrollRow(providersRow, 1)}>›</button>
        </div>
      </div>
      <div class="providers-row" bind:this={providersRow}>
        {#each PROVIDERS as provider (provider.id)}
          <button
            type="button"
            class="provider-card"
            style:background={provider.bgGradient}
            style:--provider-accent={provider.accent}
            onclick={() => onSelectProvider(provider.id)}
            title={provider.name}
          >
            <ProviderLogo id={provider.id} />
          </button>
        {/each}
      </div>
    </section>

    {#if store.continueWatching.length > 0}
      <section class="section">
        <div class="section-head">
          <h2>{i18n.t.continueWatching}</h2>
        </div>
        <div class="poster-row">
          {#each store.continueWatching as cw (`cw-${cw.mediaType}-${cw.id}`)}
            {@const pct = cw.duration > 0 ? Math.min(100, (cw.currentTime / cw.duration) * 100) : 0}
            <div class="cw-card">
              <PosterCard item={cw} onSelect={onSelectMedia} onPlay={onPlayMedia} />
              <div class="cw-bar">
                <div class="cw-fill" style:width={`${pct}%`}></div>
              </div>
              {#if cw.season && cw.episode}
                <span class="cw-ep">S{String(cw.season).padStart(2, '0')}E{String(cw.episode).padStart(2, '0')}</span>
              {/if}
              <button
                type="button"
                class="cw-remove"
                title={i18n.t.remove}
                onclick={(e) => {
                  e.stopPropagation();
                  store.removeContinueItem(cw.id, cw.mediaType);
                }}
              >
                ✕
              </button>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#each [
      { title: i18n.t.rowTrending, items: feed.trending },
      { title: i18n.t.rowLatestMovies, items: feed.latestMovies },
      { title: i18n.t.rowLatestTv, items: feed.latestTv },
      { title: i18n.t.rowAnime, items: feed.anime },
      { title: i18n.t.rowRecentlyAdded, items: feed.recentlyAdded },
    ] as row (row.title)}
      <section class="section">
        <div class="section-head">
          <h2>{row.title}</h2>
        </div>
        <div class="poster-row">
          {#each row.items as item (`${row.title}-${item.mediaType}-${item.id}`)}
            <PosterCard {item} onSelect={onSelectMedia} onPlay={onPlayMedia} />
          {/each}
        </div>
      </section>
    {/each}
  {/if}
</div>

<style>
  .home {
    display: flex;
    flex-direction: column;
    gap: 28px;
    padding-bottom: 48px;
  }

  .demo-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 18px;
    margin: 16px 28px 0;
    border-radius: 12px;
    background: var(--accent-soft);
    border: 1px solid rgba(229, 9, 20, 0.35);
    color: var(--text);
    font-size: 0.88rem;
  }

  .demo-banner button {
    padding: 6px 14px;
    border-radius: 8px;
    border: none;
    background: var(--accent);
    color: #fff;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
  }

  .hero-skeleton {
    height: 460px;
    margin: 16px 28px 0;
    border-radius: 20px;
    background: var(--surface);
  }

  .hero {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    min-height: 460px;
    max-height: 78vh;
    margin: 0;
    border-radius: 0;
    overflow: hidden;
    display: flex;
    align-items: flex-end;
    background: var(--bg);
  }

  .hero-slide {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 800ms ease;
    pointer-events: none;
  }

  .hero-slide.active {
    opacity: 1;
  }

  .hero-bg-img,
  .hero-bg-fallback {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .hero-bg-img {
    object-fit: cover;
    object-position: center top;
  }

  .hero-slide.active .hero-bg-img {
    animation: tabeeni-kenburns 9s ease-out forwards;
  }

  @keyframes tabeeni-kenburns {
    from {
      transform: scale(1);
    }
    to {
      transform: scale(1.07);
    }
  }

  .hero-arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 4;
    width: 42px;
    height: 42px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(8px);
    color: #fff;
    font-size: 1.5rem;
    line-height: 1;
    display: grid;
    place-items: center;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.2s ease, background 0.2s ease;
  }

  .hero:hover .hero-arrow {
    opacity: 1;
  }

  .hero-arrow:hover {
    background: rgba(229, 9, 20, 0.85);
  }

  .hero-arrow.prev {
    inset-inline-start: 16px;
  }

  .hero-arrow.next {
    inset-inline-end: 16px;
  }

  .hero-dots {
    position: absolute;
    bottom: 18px;
    inset-inline-end: 28px;
    z-index: 4;
    display: flex;
    gap: 8px;
  }

  .hero-dots .dot {
    width: 10px;
    height: 10px;
    padding: 0;
    border-radius: 999px;
    border: none;
    background: rgba(255, 255, 255, 0.35);
    cursor: pointer;
    transition: width 0.2s ease, background 0.2s ease;
  }

  .hero-dots .dot.active {
    width: 26px;
    background: var(--accent);
  }

  .hero-scrim {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(
        to top,
        var(--bg) 0%,
        color-mix(in srgb, var(--bg) 92%, transparent) 12%,
        color-mix(in srgb, var(--bg) 68%, transparent) 28%,
        color-mix(in srgb, var(--bg) 34%, transparent) 48%,
        color-mix(in srgb, var(--bg) 12%, transparent) 72%,
        transparent 100%
      );
  }

  .hero-content {
    position: relative;
    z-index: 2;
    max-width: 680px;
    padding: 36px 40px;
    color: #ffffff;
    animation: tabeeni-hero-enter 480ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  @keyframes tabeeni-hero-enter {
    from {
      opacity: 0;
      transform: translateY(14px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .hero-badges {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 12px;
    font-size: 0.82rem;
    font-weight: 700;
  }

  .badge-accent {
    background: var(--accent);
    color: #fff;
    padding: 4px 10px;
    border-radius: 999px;
  }

  .badge-rating {
    color: #f5c518;
    background: rgba(255, 255, 255, 0.12);
    padding: 4px 10px;
    border-radius: 999px;
  }

  .badge-year {
    background: rgba(255, 255, 255, 0.12);
    padding: 4px 10px;
    border-radius: 999px;
  }

  .hero h1 {
    margin: 0 0 12px;
    font-size: clamp(1.9rem, 3.6vw, 3rem);
    font-weight: 800;
    line-height: 1.12;
  }

  .hero-overview {
    margin: 0 0 22px;
    color: rgba(255, 255, 255, 0.84);
    font-size: 0.98rem;
    line-height: 1.55;
    display: -webkit-box;
    line-clamp: 3;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .hero-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }

  .btn-play,
  .btn-secondary {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    padding: 0 22px;
    border-radius: 10px;
    border: none;
    font-size: 0.95rem;
    font-weight: 700;
    cursor: pointer;
    transition: transform 0.16s ease, background 0.16s ease;
  }

  .btn-play {
    background: #ffffff;
    color: #000000;
  }

  .btn-play:hover {
    background: rgba(255, 255, 255, 0.88);
    transform: translateY(-1px);
  }

  .btn-secondary {
    background: var(--border);
    color: #ffffff;
    backdrop-filter: blur(8px);
  }

  .btn-secondary:hover {
    background: rgba(255, 255, 255, 0.25);
  }

  .section {
    padding-inline: 28px;
  }

  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 14px;
  }

  .section-head h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--text);
  }

  .scroll-btns {
    display: flex;
    gap: 8px;
  }

  .scroll-btns button {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    font-size: 1.2rem;
    line-height: 1;
    cursor: pointer;
  }

  .scroll-btns button:hover {
    background: var(--surface-hover);
  }

  .providers-row {
    display: flex;
    gap: 14px;
    overflow-x: auto;
    overflow-y: visible;
    padding: 12px 16px 18px;
    margin-inline: -16px;
    scroll-snap-type: x proximity;
    -webkit-mask-image: linear-gradient(to right, transparent 0%, #000 32px, #000 calc(100% - 32px), transparent 100%);
    mask-image: linear-gradient(to right, transparent 0%, #000 32px, #000 calc(100% - 32px), transparent 100%);
  }

  .provider-card {
    width: 176px;
    height: 86px;
    flex-shrink: 0;
    border-radius: 14px;
    border: 1px solid var(--border);
    cursor: pointer;
    overflow: hidden;
    scroll-snap-align: start;
    transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
  }

  .provider-card:hover {
    transform: translateY(-3px);
    border-color: var(--provider-accent, var(--accent));
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
  }

  .poster-row {
    display: flex;
    gap: 18px;
    overflow-x: auto;
    overflow-y: visible;
    padding: 14px 8px 22px;
    margin-inline: -8px;
  }

  .cw-card {
    position: relative;
    flex-shrink: 0;
  }

  .cw-bar {
    position: relative;
    height: 4px;
    border-radius: 999px;
    background: var(--border);
    margin-top: 6px;
    overflow: hidden;
  }

  .cw-fill {
    height: 100%;
    background: var(--accent);
  }

  .cw-ep {
    display: inline-block;
    margin-top: 4px;
    font-size: 0.72rem;
    color: var(--text-muted);
    font-weight: 700;
  }

  .cw-remove {
    position: absolute;
    top: 8px;
    inset-inline-end: 8px;
    z-index: 4;
    width: 24px;
    height: 24px;
    border-radius: 999px;
    border: none;
    background: rgba(0, 0, 0, 0.75);
    color: #fff;
    font-size: 0.72rem;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  .cw-card:hover .cw-remove {
    opacity: 1;
  }
</style>
