<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { openLink } from '../../ipc';
  import {
    FALLBACK_ADDONS,
    getAddonPriorityScore,
    loadAddonDirectory,
    normalizeAddonUrl,
    type AddonCategory,
    type AddonEntry,
  } from '../../tabeeni/addonDirectory';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { store } from '../../tabeeni/store.svelte';

  let addons = $state<AddonEntry[]>([]);
  let categories = $state<AddonCategory[]>([]);
  let loading = $state(true);
  let isFallback = $state(false);
  let search = $state('');
  let selectedCategory = $state('');
  let sortBy = $state<'best' | 'name' | 'installed'>('best');
  let visibleCount = $state(24);
  let customUrl = $state('');
  let failedIcons = $state<Record<string, boolean>>({});

  function markIconFailed(url: string): void {
    failedIcons = { ...failedIcons, [url]: true };
  }

  function handleConfigure(addon: AddonEntry): void {
    const target = addon.configureUrl ?? addon.manifestUrl.replace(/\/manifest\.json$/i, '/configure');
    void openLink(target).catch(() => undefined);
  }

  const RECOMMENDED_IDS = ['torrentio', 'comet', 'mediafusion', 'opensubtitles-v3', 'cinemeta'];
  const recommendedAddons = $derived(
    FALLBACK_ADDONS.filter((a) => RECOMMENDED_IDS.includes(a.id)),
  );

  async function load(force = false): Promise<void> {
    loading = true;
    try {
      const res = await loadAddonDirectory(force);
      addons = res.addons;
      categories = res.categories;
      isFallback = res.isFallback;
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void load(false);
  });

  function isInstalled(url: string): boolean {
    return store.sources.stremioAddons.includes(url);
  }

  function toggleInstall(url: string): void {
    if (isInstalled(url)) {
      store.updateSources({
        stremioAddons: store.sources.stremioAddons.filter((u) => u !== url),
      });
    } else {
      store.updateSources({
        stremioAddons: [...store.sources.stremioAddons, url],
      });
    }
  }

  function addCustom(): void {
    const raw = customUrl.trim();
    if (!raw) return;
    const normalized = normalizeAddonUrl(raw);
    if (!isInstalled(normalized)) {
      store.updateSources({
        stremioAddons: [...store.sources.stremioAddons, normalized],
      });
    }
    customUrl = '';
  }

  const filtered = $derived.by(() => {
    const q = search.trim().toLowerCase();
    let list = addons.filter((a) => {
      if (q && !a.name.toLowerCase().includes(q) && !a.description.toLowerCase().includes(q)) {
        return false;
      }
      if (
        selectedCategory &&
        !a.categories.some((c) => c.toLowerCase() === selectedCategory.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'name') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'installed') {
      list = [...list].sort((a, b) => {
        const ai = isInstalled(a.manifestUrl) ? 0 : 1;
        const bi = isInstalled(b.manifestUrl) ? 0 : 1;
        if (ai !== bi) return ai - bi;
        return getAddonPriorityScore(b) - getAddonPriorityScore(a);
      });
    } else {
      list = [...list].sort((a, b) => getAddonPriorityScore(b) - getAddonPriorityScore(a));
    }

    return list;
  });

  const displayed = $derived(filtered.slice(0, visibleCount));
</script>

<section class="store-card">
  <div class="store-head">
    <div>
      <h2>{i18n.t.addonStoreTitle}</h2>
      <p class="sub">
        {addons.length} {i18n.t.addonStoreStats} • {categories.length}
        {i18n.lang === 'ar' ? 'تصنيف' : 'categories'}
        {#if isFallback}
          (Offline / Fallback)
        {/if}
      </p>
    </div>
    <button type="button" class="refresh-btn" disabled={loading} onclick={() => void load(true)}>
      ↻ {i18n.t.addonStoreRefresh}
    </button>
  </div>

  <!-- Recommended Addons Section -->
  <div class="rec-section">
    <h3 class="rec-title">
      ★ {i18n.lang === 'ar'
        ? 'الإضافات الموصى بها (أفضل اختيار لتشغيل الأفلام والترجمات)'
        : 'Recommended Addons (Best Pick for Streams & Subtitles)'}
    </h3>
    <div class="rec-strip">
      {#each recommendedAddons as rec (rec.manifestUrl)}
        {@const installed = isInstalled(rec.manifestUrl)}
        <div class="rec-chip" class:installed>
          <div class="rec-info" dir="ltr">
            <strong>{rec.name}</strong>
            <span>{rec.categories[0] ?? 'Addon'}</span>
          </div>
          <button
            type="button"
            class="compact-btn"
            class:installed-btn={installed}
            onclick={() => toggleInstall(rec.manifestUrl)}
          >
            {installed ? '✓ ' + i18n.t.addonStoreInstalled : '+ ' + i18n.t.addonStoreInstall}
          </button>
        </div>
      {/each}
    </div>
  </div>

  <div class="custom-row">
    <input
      type="text"
      bind:value={customUrl}
      placeholder={i18n.t.addonStoreCustomPlaceholder}
      onkeydown={(e) => e.key === 'Enter' && addCustom()}
    />
    <button type="button" class="add-btn" onclick={addCustom}>{i18n.t.addonStoreAddBtn}</button>
  </div>

  <div class="controls">
    <input type="search" bind:value={search} placeholder={i18n.t.addonStoreSearch} />
    <select bind:value={selectedCategory}>
      <option value="">{i18n.t.addonStoreAllCats}</option>
      {#each categories as cat (cat.id)}
        <option value={cat.name}>{cat.name}</option>
      {/each}
    </select>
    <select bind:value={sortBy}>
      <option value="best">{i18n.lang === 'ar' ? 'الأفضل والأكثر شعبية' : 'Best & Most Popular'}</option>
      <option value="name">{i18n.lang === 'ar' ? 'الاسم (A-Z)' : 'Name (A-Z)'}</option>
      <option value="installed">{i18n.lang === 'ar' ? 'المثبّتة أولاً' : 'Installed First'}</option>
    </select>
  </div>

  {#if loading}
    <p class="loading">...</p>
  {:else}
    <div class="addon-grid">
      {#each displayed as addon (addon.manifestUrl)}
        {@const installed = isInstalled(addon.manifestUrl)}
        <article class="addon-item" class:installed>
          <div class="addon-top" dir="ltr">
            <div class="icon-frame">
              {#if addon.icon && !failedIcons[addon.manifestUrl]}
                <img
                  src={addon.icon}
                  alt={addon.name}
                  class="addon-icon"
                  loading="lazy"
                  onerror={() => markIconFailed(addon.manifestUrl)}
                />
              {:else}
                <div class="addon-icon-fallback">{addon.name.slice(0, 1).toUpperCase()}</div>
              {/if}
            </div>
            <div class="addon-meta">
              <h3>{addon.name}</h3>
              {#if addon.categories.length > 0}
                <div class="cats">
                  {#each addon.categories.slice(0, 3) as c (c)}
                    <span>{c}</span>
                  {/each}
                </div>
              {/if}
            </div>
          </div>

          <p class="addon-desc" dir="ltr">{addon.description}</p>

          <div class="addon-foot">
            {#if addon.configurable && addon.configureUrl}
              <button
                type="button"
                class="compact-btn configure-btn"
                onclick={() => handleConfigure(addon)}
              >
                {i18n.lang === 'ar' ? 'إعداد' : 'Configure'}
              </button>
            {/if}
            <button
              type="button"
              class="compact-btn"
              class:installed-btn={installed}
              onclick={() => toggleInstall(addon.manifestUrl)}
            >
              {installed ? '✓ ' + i18n.t.addonStoreRemove : '+ ' + i18n.t.addonStoreInstall}
            </button>
          </div>
        </article>
      {/each}
    </div>

    {#if displayed.length < filtered.length}
      <div class="more-wrap">
        <button type="button" class="more-btn" onclick={() => (visibleCount += 24)}>
          {i18n.t.addonStoreLoadMore} ({filtered.length - displayed.length})
        </button>
      </div>
    {/if}
  {/if}
</section>

<style>
  .store-card {
    padding: 24px;
    border-radius: 16px;
    background: var(--surface);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .store-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  h2 {
    margin: 0;
    font-size: 1.2rem;
  }

  .sub {
    margin: 4px 0 0;
    color: var(--text-muted);
    font-size: 0.84rem;
  }

  .rec-section {
    padding: 14px 16px;
    border-radius: 12px;
    background: rgba(229, 9, 20, 0.06);
    border: 1px solid rgba(229, 9, 20, 0.22);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .rec-title {
    margin: 0;
    font-size: 0.94rem;
    font-weight: 700;
    color: var(--text);
  }

  .rec-strip {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 10px;
  }

  .rec-chip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--bg);
    border: 1px solid var(--border);
  }

  .rec-chip.installed {
    border-color: rgba(16, 185, 129, 0.45);
  }

  .rec-info {
    display: flex;
    flex-direction: column;
    min-width: 0;
    text-align: left;
  }

  .rec-info strong {
    font-size: 0.88rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .rec-info span {
    font-size: 0.74rem;
    color: var(--text-muted);
  }

  .refresh-btn,
  .more-btn {
    height: 38px;
    padding: 0 16px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    cursor: pointer;
    font-weight: 600;
  }

  .custom-row,
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  input,
  select {
    height: 40px;
    padding: 0 12px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
  }

  .custom-row input {
    flex: 1;
    min-width: 220px;
  }

  .controls input {
    flex: 2;
    min-width: 200px;
  }

  .controls select {
    flex: 1;
    min-width: 150px;
  }

  .add-btn {
    height: 40px;
    padding: 0 18px;
    border-radius: 10px;
    border: none;
    background: var(--accent);
    color: #fff;
    font-weight: 700;
    cursor: pointer;
  }

  .addon-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 14px;
  }

  .addon-item {
    padding: 16px;
    border-radius: 14px;
    background: var(--bg);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .addon-item.installed {
    border-color: rgba(229, 9, 20, 0.45);
  }

  .addon-top {
    display: flex;
    align-items: center;
    gap: 12px;
    text-align: left;
  }

  .icon-frame {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    flex-shrink: 0;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid var(--border);
    padding: 6px;
    display: grid;
    place-items: center;
    overflow: hidden;
  }

  .addon-icon {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }

  .addon-icon-fallback {
    font-weight: 800;
    font-size: 1.1rem;
    color: var(--text);
  }

  .addon-meta {
    min-width: 0;
  }

  .addon-meta h3 {
    margin: 0;
    font-size: 0.96rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .cats {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;
  }

  .cats span {
    font-size: 0.7rem;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--surface);
    color: var(--text-muted);
  }

  .addon-desc {
    margin: 0;
    font-size: 0.82rem;
    color: var(--text-muted);
    line-height: 1.45;
    text-align: left;
    flex: 1;
    display: -webkit-box;
    line-clamp: 3;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .addon-foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }

  .configure-btn {
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
  }

  .configure-btn:hover {
    background: var(--surface-hover);
    border-color: var(--accent);
  }

  .compact-btn {
    height: 32px;
    padding: 0 14px;
    border-radius: 8px;
    border: none;
    background: var(--accent);
    color: #fff;
    font-size: 0.8rem;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
  }

  .compact-btn.installed-btn {
    background: var(--surface-hover);
    color: var(--text);
    border: 1px solid var(--border);
  }

  .more-wrap {
    display: flex;
    justify-content: center;
  }

  .loading {
    color: var(--text-muted);
    text-align: center;
    padding: 24px 0;
  }
</style>
