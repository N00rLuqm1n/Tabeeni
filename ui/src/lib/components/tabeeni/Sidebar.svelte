<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { getAvatarPreset } from '../../tabeeni/avatars';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { store } from '../../tabeeni/store.svelte';
  import { theme } from '../../tabeeni/theme.svelte';

  export type PageId =
    | 'home'
    | 'movies'
    | 'tv'
    | 'anime'
    | 'provider'
    | 'library'
    | 'live'
    | 'watchTogether'
    | 'profiles'
    | 'settings';

  interface Props {
    activePage: PageId;
    onNavigate: (page: PageId) => void;
    onOpenTorrent: () => void;
    onOpenSearch: () => void;
    onLockProfile: () => void;
  }

  let { activePage, onNavigate, onOpenTorrent, onOpenSearch, onLockProfile }: Props = $props();
  let expanded = $state(false);
  let profileMenuOpen = $state(false);

  const navItems = $derived([
    { id: 'home' as const, label: i18n.t.navHome, icon: 'home' },
    { id: 'movies' as const, label: i18n.t.navMovies, icon: 'film' },
    { id: 'tv' as const, label: i18n.t.navTv, icon: 'tv' },
    { id: 'anime' as const, label: i18n.t.navAnime, icon: 'spark' },
    { id: 'library' as const, label: i18n.t.navLibrary, icon: 'bookmark' },
    { id: 'live' as const, label: i18n.t.navLive, icon: 'radio' },
    { id: 'watchTogether' as const, label: i18n.t.navWatchTogether, icon: 'users' },
    { id: 'settings' as const, label: i18n.t.navSettings, icon: 'settings' },
  ]);
</script>

<aside
  class="sidebar"
  class:expanded
  onmouseenter={() => (expanded = true)}
  onmouseleave={() => (expanded = false)}
  aria-label="Navigation"
>
  <div class="brand" onclick={() => onNavigate('home')} role="button" tabindex="0" onkeydown={(e) => e.key === 'Enter' && onNavigate('home')}>
    <div class="brand-mark">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M7 5.25L19 12L7 18.75V5.25Z" fill="#ffffff" />
      </svg>
    </div>
    <div class="brand-text">
      <span class="brand-name">{i18n.t.appName}</span>
      <span class="brand-sub">{i18n.t.appSub}</span>
    </div>
  </div>

  <nav class="nav-list">
    <button
      type="button"
      class="nav-item search-nav-btn"
      onclick={onOpenSearch}
      title="Search (Ctrl + K)"
    >
      <span class="icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
      </span>
      <span class="label search-label">
        <span>{i18n.lang === 'ar' ? 'بحث شامل' : 'Search'}</span>
        <kbd class="kbd-hint" dir="ltr">Ctrl + K</kbd>
      </span>
    </button>

    {#each navItems as item (item.id)}
      <button
        type="button"
        class="nav-item"
        class:active={activePage === item.id || (activePage === 'provider' && item.id === 'home')}
        onclick={() => onNavigate(item.id)}
        title={item.label}
      >
        <span class="icon">
          {#if item.icon === 'home'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>
          {:else if item.icon === 'film'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5"/></svg>
          {:else if item.icon === 'tv'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="13" rx="2"/><path d="M8 21h8M12 19v2"/></svg>
          {:else if item.icon === 'spark'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l2.6 6.4L21 11l-6.4 2.6L12 20l-2.6-6.4L3 11l6.4-2.6z"/></svg>
          {:else if item.icon === 'bookmark'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>
          {:else if item.icon === 'radio'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49M7.76 16.24a6 6 0 0 1 0-8.49M19.07 4.93a10 10 0 0 1 0 14.14M4.93 19.07a10 10 0 0 1 0-14.14"/></svg>
          {:else if item.icon === 'users'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          {:else if item.icon === 'user'}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01A1.65 1.65 0 0 0 10 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          {/if}
        </span>
        <span class="label">
          <span>{item.label}</span>
          {#if item.id === 'live'}
            <span class="soon-badge">{i18n.lang === 'ar' ? 'قريباً' : 'Soon'}</span>
          {/if}
        </span>
      </button>
    {/each}
  </nav>

  <div class="bottom-actions">
    <button type="button" class="nav-item torrent-btn" onclick={onOpenTorrent} title={i18n.t.navTorrent}>
      <span class="icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
      </span>
      <span class="label">{i18n.t.navTorrent}</span>
    </button>

    <button type="button" class="nav-item" onclick={() => i18n.toggle()} title={i18n.t.langSwitch}>
      <span class="icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>
      </span>
      <span class="label">{i18n.t.langSwitch}</span>
    </button>

    <button type="button" class="nav-item" onclick={() => theme.toggle()} title={theme.mode === 'dark' ? i18n.t.themeLight : i18n.t.themeDark}>
      <span class="icon">
        {#if theme.mode === 'dark'}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
        {:else}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        {/if}
      </span>
      <span class="label">{theme.mode === 'dark' ? i18n.t.themeLight : i18n.t.themeDark}</span>
    </button>

    <div class="profile-wrap">
      {#if profileMenuOpen}
        <div class="profile-popover">
          <button
            type="button"
            onclick={() => {
              profileMenuOpen = false;
              onNavigate('profiles');
            }}
          >
            {i18n.lang === 'ar' ? 'تبديل / إدارة البروفايلات' : 'Switch / Manage Profiles'}
          </button>
          <button
            type="button"
            onclick={() => {
              profileMenuOpen = false;
              onLockProfile();
            }}
          >
            {i18n.lang === 'ar' ? 'قفل / خروج' : 'Lock / Sign Out'}
          </button>
        </div>
      {/if}

      <button type="button" class="profile-chip" onclick={() => (profileMenuOpen = !profileMenuOpen)}>
        <span
          class="avatar"
          style:background={getAvatarPreset(store.activeProfile?.avatarId).bg}
        >
          {(store.activeProfile?.name ?? 'T').slice(0, 1).toUpperCase()}
        </span>
        <span class="label">{store.activeProfile?.name ?? (i18n.lang === 'ar' ? 'البروفايل' : 'Profile')}</span>
      </button>
    </div>
  </div>
</aside>

<style>
  .sidebar {
    position: relative;
    z-index: 40;
    width: 74px;
    flex-shrink: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--bg-elevated);
    border-inline-end: 1px solid var(--border);
    padding: 16px 12px;
    transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    overflow: hidden;
  }

  .sidebar.expanded {
    width: 240px;
    box-shadow: var(--shadow);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 4px 6px 18px;
    cursor: pointer;
    white-space: nowrap;
  }

  .brand-mark {
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    border-radius: 10px;
    background: linear-gradient(135deg, #e50914 0%, #b20710 100%);
    display: grid;
    place-items: center;
    box-shadow: 0 6px 18px rgba(229, 9, 20, 0.38);
  }

  .brand-text {
    display: flex;
    flex-direction: column;
    opacity: 0;
    transition: opacity 0.18s ease;
  }

  .sidebar.expanded .brand-text {
    opacity: 1;
  }

  .brand-name {
    font-size: 1.12rem;
    font-weight: 800;
    color: var(--text);
    line-height: 1.1;
  }

  .brand-sub {
    font-size: 0.7rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--text-muted);
  }

  .nav-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
  }

  .bottom-actions {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-top: 10px;
    border-top: 1px solid var(--border);
  }

  .nav-item,
  .profile-chip {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    height: 44px;
    padding: 0 13px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    white-space: nowrap;
    text-align: start;
    transition: background 0.16s ease, color 0.16s ease;
  }

  .nav-item:hover,
  .profile-chip:hover {
    background: var(--surface-hover);
    color: var(--text);
  }

  .nav-item.active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }

  .torrent-btn {
    color: var(--accent);
  }

  .icon {
    width: 22px;
    height: 22px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
  }

  .icon svg {
    width: 20px;
    height: 20px;
  }

  .label {
    font-size: 0.92rem;
    opacity: 0;
    transition: opacity 0.16s ease;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sidebar.expanded .label {
    opacity: 1;
  }

  .avatar {
    width: 26px;
    height: 26px;
    border-radius: 7px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
    color: #fff;
    font-weight: 700;
    font-size: 0.85rem;
  }

  .search-nav-btn {
    background: var(--surface-hover);
    border: 1px solid var(--border);
    color: var(--text);
    margin-bottom: 6px;
  }

  .search-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex: 1;
    min-width: 0;
  }

  .kbd-hint {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.68rem;
    color: var(--text-muted);
    border: 1px solid var(--border);
    background: var(--bg);
    border-radius: 5px;
    padding: 1px 5px;
    opacity: 0.8;
    flex-shrink: 0;
  }

  .soon-badge {
    margin-inline-start: 6px;
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 0.66rem;
    font-weight: 700;
    background: var(--accent-soft);
    color: var(--accent);
    vertical-align: middle;
  }

  .profile-wrap {
    position: relative;
  }

  .profile-popover {
    position: absolute;
    bottom: 52px;
    inset-inline-start: 0;
    min-width: 185px;
    padding: 6px;
    border-radius: 12px;
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
    gap: 2px;
    z-index: 60;
  }

  .profile-popover button {
    padding: 9px 12px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--text);
    text-align: start;
    font-size: 0.86rem;
    cursor: pointer;
  }

  .profile-popover button:hover {
    background: var(--surface-hover);
  }
</style>
