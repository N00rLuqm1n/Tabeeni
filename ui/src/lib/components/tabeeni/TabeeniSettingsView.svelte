<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { onMount } from 'svelte';
  import {
    cacheUsage,
    clearCache,
    getAutostartEnabled,
    getSettings,
    openCacheDir,
    setAutostartEnabled,
    setMinimizeToTrayEnabled,
    updateSettings,
    type CacheUsage,
  } from '../../ipc';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { getMdblistApiKey, setMdblistApiKey } from '../../tabeeni/mdblist';
  import { NOTIFICATION_PROVIDERS, sendTestNotification } from '../../tabeeni/notifications';
  import { store } from '../../tabeeni/store.svelte';
  import { theme } from '../../tabeeni/theme.svelte';
  import { getTmdbApiKey, setTmdbApiKey } from '../../tabeeni/tmdb';
  import { updater } from '../../tabeeni/updater.svelte';
  import SettingsPage from '../settings/SettingsPage.svelte';
  import AddonStore from './AddonStore.svelte';

  interface Props {
    onDone: () => void;
  }

  let { onDone }: Props = $props();

  type SettingsTab = 'general' | 'storage' | 'sources' | 'player' | 'notifications' | 'sync';
  let tab = $state<SettingsTab>('general');
  let showAdvancedEngine = $state(false);
  let alertSearchQuery = $state('');
  let alertSearchResults = $state<
    { id: number; mediaType: 'movie' | 'tv'; title: string; posterUrl: string | null }[]
  >([]);
  let alertSearching = $state(false);
  let notifStatusMsg = $state<string | null>(null);

  let tmdbInput = $state(getTmdbApiKey());
  let keySavedMsg = $state(false);
  let mdblistInput = $state(getMdblistApiKey());
  let mdblistSaved = $state(false);

  // Storage & Cache Management
  let cacheInfo = $state<CacheUsage | null>(null);
  let activeCachePath = $state('');
  let copiedCachePath = $state(false);
  let cacheLimitGb = $state<number | null>(10);
  let autoEvict = $state(true);
  let clearingCache = $state(false);
  let resettingAll = $state(false);
  let confirmResetOpen = $state(false);
  let cacheStatusMsg = $state<string | null>(null);
  let backupStatusMsg = $state<string | null>(null);
  let backupFileInput = $state<HTMLInputElement | null>(null);

  const usedGb = $derived(cacheInfo ? cacheInfo.bytes / (1024 * 1024 * 1024) : 0);
  const limitGb = $derived(
    cacheInfo?.limitBytes ? cacheInfo.limitBytes / (1024 * 1024 * 1024) : cacheLimitGb,
  );
  const usagePct = $derived(
    limitGb && limitGb > 0 ? Math.min(100, (usedGb / limitGb) * 100) : 0,
  );

  async function loadStorageInfo(): Promise<void> {
    try {
      const [usage, settingsView] = await Promise.all([cacheUsage(), getSettings()]);
      cacheInfo = usage;
      activeCachePath = settingsView.activeDownloadDir;
      cacheLimitGb = settingsView.settings.storage.cacheLimitGb ?? 10;
      autoEvict = (settingsView.settings.storage.cleanupAfterDays ?? 7) > 0;
    } catch {
      try {
        const savedLimit = localStorage.getItem('tabeeni.cacheLimitGb');
        cacheLimitGb = savedLimit === 'unlimited' ? null : Number(savedLimit ?? '10');
      } catch {
        // ignore
      }
    }
  }

  onMount(() => {
    void loadStorageInfo();
    void getAutostartEnabled()
      .then((enabled) => {
        if (enabled !== store.appBehavior.autoStartWindows) {
          store.updateAppBehavior({ autoStartWindows: enabled });
        }
      })
      .catch(() => undefined);
  });

  function toggleNotifProvider(id: string): void {
    const current = store.notifications.selectedProviders;
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    store.updateNotifications({ selectedProviders: next });
  }

  async function searchWatchlistAlert(): Promise<void> {
    const q = alertSearchQuery.trim();
    const apiKey = getTmdbApiKey();
    if (!q || !apiKey) return;
    alertSearching = true;
    try {
      const url = `https://api.themoviedb.org/3/search/multi?api_key=${encodeURIComponent(apiKey)}&language=${i18n.lang === 'ar' ? 'ar-SA' : 'en-US'}&query=${encodeURIComponent(q)}`;
      const res = await fetch(url);
      if (!res.ok) return;
      const json = (await res.json()) as {
        results?: {
          id: number;
          media_type?: string;
          title?: string;
          name?: string;
          poster_path?: string | null;
        }[];
      };
      alertSearchResults = (json.results ?? [])
        .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
        .slice(0, 6)
        .map((r) => ({
          id: r.id,
          mediaType: r.media_type as 'movie' | 'tv',
          title: r.title ?? r.name ?? '',
          posterUrl: r.poster_path ? `https://image.tmdb.org/t/p/w185${r.poster_path}` : null,
        }));
    } finally {
      alertSearching = false;
    }
  }

  async function handleTestNotification(): Promise<void> {
    notifStatusMsg = null;
    try {
      await sendTestNotification(i18n.lang);
      notifStatusMsg =
        i18n.lang === 'ar'
          ? 'تم إرسال الإشعار التجريبي بنجاح.'
          : 'Test notification window opened.';
    } catch {
      notifStatusMsg =
        i18n.lang === 'ar'
          ? 'تعذّر فتح نافذة الإشعار التجريبية.'
          : 'Could not open test notification window.';
    }
  }

  function saveTmdb(): void {
    setTmdbApiKey(tmdbInput);
    keySavedMsg = true;
    setTimeout(() => (keySavedMsg = false), 2200);
  }

  function clearTmdb(): void {
    tmdbInput = '';
    setTmdbApiKey('');
  }

  function saveMdblist(): void {
    setMdblistApiKey(mdblistInput);
    mdblistSaved = true;
    setTimeout(() => (mdblistSaved = false), 2200);
  }

  function clearMdblist(): void {
    mdblistInput = '';
    setMdblistApiKey('');
  }

  async function changeCacheLimit(val: string): Promise<void> {
    const next = val === 'unlimited' ? null : Number(val);
    cacheLimitGb = next;
    try {
      localStorage.setItem('tabeeni.cacheLimitGb', val);
    } catch {
      // ignore
    }
    try {
      await updateSettings({ storage: { cacheLimitGb: next } });
      await loadStorageInfo();
    } catch {
      // ignore
    }
  }

  async function toggleAutoEvict(enabled: boolean): Promise<void> {
    autoEvict = enabled;
    try {
      await updateSettings({ storage: { cleanupAfterDays: enabled ? 7 : null } });
    } catch {
      // ignore
    }
  }

  async function handleCopyCachePath(): Promise<void> {
    if (!activeCachePath) return;
    try {
      await navigator.clipboard.writeText(activeCachePath);
      copiedCachePath = true;
      setTimeout(() => (copiedCachePath = false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleOpenCacheDir(): Promise<void> {
    try {
      await openCacheDir();
    } catch {
      cacheStatusMsg =
        i18n.lang === 'ar'
          ? 'تعذّر فتح المجلد تلقائياً — يمكنك نسخ المسار وفتحه يدوياً.'
          : 'Could not open folder automatically — copy the path to open it manually.';
    }
  }

  async function handleClearCache(): Promise<void> {
    clearingCache = true;
    cacheStatusMsg = null;
    try {
      const outcome = await clearCache();
      const freedGb = (outcome.bytesFreed / (1024 * 1024 * 1024)).toFixed(2);
      const activeNote =
        cacheInfo && cacheInfo.bytes > outcome.bytesFreed
          ? i18n.lang === 'ar'
            ? ' (ملاحظة: الملفات النشطة قيد التشغيل لا تُحذف أثناء البث)'
            : ' (Note: active streaming files remain locked until playback stops)'
          : '';
      cacheStatusMsg =
        i18n.lang === 'ar'
          ? `تم تفريغ ${freedGb} GB (${outcome.downloadsRemoved} ملفات)${activeNote}`
          : `Freed ${freedGb} GB (${outcome.downloadsRemoved} downloads removed)${activeNote}`;
      await loadStorageInfo();
    } catch {
      cacheStatusMsg = i18n.lang === 'ar' ? 'تعذّر تفريغ بعض الملفات — جرّب إيقاف البث أولاً.' : 'Some files could not be removed — stop playback first.';
    } finally {
      clearingCache = false;
    }
  }

  function requestResetCacheAndHistory(): void {
    confirmResetOpen = true;
  }

  async function confirmResetCacheAndHistory(): Promise<void> {
    confirmResetOpen = false;
    resettingAll = true;
    cacheStatusMsg = null;
    try {
      const outcome = await clearCache();
      store.clearContinueWatching();
      store.clearHistory();
      const freedGb = (outcome.bytesFreed / (1024 * 1024 * 1024)).toFixed(2);
      cacheStatusMsg =
        i18n.lang === 'ar'
          ? `تم التصفير الكامل وتفريغ ${freedGb} GB (${outcome.downloadsRemoved} ملفات) ومسح سجل المتابعة.`
          : `Reset complete: freed ${freedGb} GB (${outcome.downloadsRemoved} downloads) and cleared history.`;
      await loadStorageInfo();
    } catch {
      store.clearContinueWatching();
      store.clearHistory();
      cacheStatusMsg =
        i18n.lang === 'ar'
          ? 'تم مسح سجل المتابعة، وتعذّر حذف بعض ملفات الكاش النشطة.'
          : 'History cleared, but some active cache files could not be removed.';
    } finally {
      resettingAll = false;
    }
  }

  function handleMinimizeToTrayChange(enabled: boolean): void {
    store.updateAppBehavior({ minimizeToTray: enabled });
    void setMinimizeToTrayEnabled(enabled).catch(() => undefined);
  }

  function handleAutoStartChange(enabled: boolean): void {
    store.updateAppBehavior({ autoStartWindows: enabled });
    void setAutostartEnabled(enabled).catch(() => undefined);
  }

  function handleExportBackup(): void {
    try {
      const json = store.exportBackup();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tabeeni-backup-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      backupStatusMsg =
        i18n.lang === 'ar'
          ? 'تم تصدير النسخة الاحتياطية بنجاح.'
          : 'Backup exported successfully.';
    } catch {
      backupStatusMsg =
        i18n.lang === 'ar'
          ? 'تعذّر تصدير النسخة الاحتياطية.'
          : 'Could not export backup.';
    }
  }

  async function handleImportBackup(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = store.importBackup(text);
      if (res.ok) {
        tmdbInput = getTmdbApiKey();
        mdblistInput = getMdblistApiKey();
        backupStatusMsg =
          i18n.lang === 'ar'
            ? 'تمت استعادة النسخة الاحتياطية بنجاح.'
            : 'Backup restored successfully.';
      } else {
        backupStatusMsg =
          i18n.lang === 'ar'
            ? 'ملف النسخة الاحتياطية غير صالح.'
            : 'Invalid backup JSON file.';
      }
    } catch {
      backupStatusMsg =
        i18n.lang === 'ar'
          ? 'تعذّرت قراءة ملف النسخة الاحتياطية.'
          : 'Could not read backup file.';
    }
  }

  const navTabs = $derived([
    { id: 'general' as const, label: i18n.t.tabGeneral },
    {
      id: 'storage' as const,
      label: i18n.lang === 'ar' ? 'التخزين والكاش' : 'Storage & Cache',
    },
    {
      id: 'sources' as const,
      label: i18n.lang === 'ar' ? 'مصادر التشغيل والديبرد' : 'Sources & Debrid',
    },
    { id: 'player' as const, label: i18n.t.tabPlayer },
    {
      id: 'notifications' as const,
      label: i18n.lang === 'ar' ? 'الإشعارات والتنبيهات' : 'Notifications & Alerts',
    },
    {
      id: 'sync' as const,
      label: i18n.lang === 'ar' ? 'المزامنة (Trakt / Simkl)' : 'Sync (Trakt / Simkl)',
    },
  ]);
</script>

<div class="settings-layout">
  <aside class="settings-nav">
    <h1>{i18n.t.settingsTitle}</h1>
    <div class="nav-items">
      {#each navTabs as item (item.id)}
        <button
          type="button"
          class:active={tab === item.id}
          onclick={() => (tab = item.id)}
        >
          <span class="nav-icon" aria-hidden="true">
            {#if item.id === 'general'}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01A1.65 1.65 0 0 0 10 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            {:else if item.id === 'storage'}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"/></svg>
            {:else if item.id === 'sources'}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            {:else if item.id === 'player'}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polygon points="10 9 16 12 10 15 10 9"/></svg>
            {:else if item.id === 'notifications'}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            {:else}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
            {/if}
          </span>
          <span>{item.label}</span>
        </button>
      {/each}
    </div>
    <button type="button" class="back-btn" onclick={onDone}>← {i18n.t.backHome}</button>
  </aside>

  <div class="settings-content">
    {#if tab === 'general'}
      <section class="card">
        <h2>{i18n.t.tmdbTitle}</h2>
        <p class="desc">{i18n.t.tmdbDesc}</p>
        <div class="input-row">
          <input type="password" bind:value={tmdbInput} placeholder={i18n.t.tmdbPlaceholder} />
          <button type="button" class="primary" onclick={saveTmdb}>{i18n.t.saveKey}</button>
          <button type="button" class="secondary" onclick={clearTmdb}>{i18n.t.clearKey}</button>
        </div>
        {#if keySavedMsg}
          <p class="saved">{i18n.t.tmdbSaved}</p>
        {/if}
      </section>

      <section class="card">
        <h2>{i18n.t.generalAppearance}</h2>
        <div class="row">
          <span>{i18n.t.languageLabel}</span>
          <div class="seg">
            <button type="button" class:active={i18n.lang === 'ar'} onclick={() => i18n.setLang('ar')}>
              العربية (RTL)
            </button>
            <button type="button" class:active={i18n.lang === 'en'} onclick={() => i18n.setLang('en')}>
              English (LTR)
            </button>
          </div>
        </div>
        <div class="row">
          <span>{i18n.t.themeLabel}</span>
          <div class="seg">
            <button type="button" class:active={theme.mode === 'dark'} onclick={() => theme.set('dark')}>
              {i18n.t.themeDark}
            </button>
            <button type="button" class:active={theme.mode === 'light'} onclick={() => theme.set('light')}>
              {i18n.t.themeLight}
            </button>
          </div>
        </div>
        <div class="row">
          <span>
            {i18n.lang === 'ar'
              ? 'الاستمرار في العمل بالخلفية عند إغلاق النافذة (System Tray)'
              : 'Keep running in background on close (System Tray)'}
          </span>
          <input
            type="checkbox"
            checked={store.appBehavior.minimizeToTray}
            onchange={(e) =>
              handleMinimizeToTrayChange((e.currentTarget as HTMLInputElement).checked)}
          />
        </div>
        <div class="row">
          <span>
            {i18n.lang === 'ar'
              ? 'التشغيل التلقائي مع بدء تشغيل ويندوز'
              : 'Launch automatically at Windows startup'}
          </span>
          <input
            type="checkbox"
            checked={store.appBehavior.autoStartWindows}
            onchange={(e) =>
              handleAutoStartChange((e.currentTarget as HTMLInputElement).checked)}
          />
        </div>
      </section>

      <section class="card">
        <h2>{i18n.lang === 'ar' ? 'تحديثات التطبيق' : 'App Updates'}</h2>
        <p class="desc">
          {i18n.lang === 'ar'
            ? 'الإصدار الحالي: v0.3.4 — تحقق من توفر إصدارات أحدث من تابعني عبر GitHub Releases.'
            : 'Current version: v0.3.4 — Check for newer versions of Tabeeni from GitHub Releases.'}
        </p>
        <div class="input-row">
          <button
            type="button"
            class="primary"
            disabled={updater.status === 'checking' || updater.status === 'downloading'}
            onclick={() => void updater.checkForUpdates(false)}
          >
            {updater.status === 'checking'
              ? i18n.lang === 'ar'
                ? 'جاري التحقق...'
                : 'Checking...'
              : i18n.lang === 'ar'
                ? 'التحقق من التحديثات'
                : 'Check for Updates'}
          </button>
          {#if updater.status === 'up-to-date'}
            <span class="saved">
              {i18n.lang === 'ar' ? 'أنت على أحدث إصدار ✓' : 'You are up to date ✓'}
            </span>
          {:else if updater.status === 'available' && updater.available}
            <button
              type="button"
              class="secondary"
              onclick={() => {
                updater.dismissed = false;
              }}
            >
              {i18n.lang === 'ar'
                ? `عرض التحديث v${updater.available.version}`
                : `View update v${updater.available.version}`}
            </button>
          {:else if updater.status === 'error'}
            <span class="desc">{i18n.lang === 'ar' ? 'تعذّر التحقق الآن.' : 'Could not check right now.'}</span>
          {/if}
        </div>
      </section>

      <section class="card">
        <h2>{i18n.t.mdblistTitle}</h2>
        <p class="desc">{i18n.t.mdblistDesc}</p>
        <div class="input-row">
          <input type="password" bind:value={mdblistInput} placeholder={i18n.t.mdblistPlaceholder} />
          <button type="button" class="primary" onclick={saveMdblist}>{i18n.t.saveKey}</button>
          <button type="button" class="secondary" onclick={clearMdblist}>{i18n.t.clearKey}</button>
        </div>
        {#if mdblistSaved}
          <p class="saved">{i18n.t.tmdbSaved}</p>
        {/if}
      </section>

      <section class="card">
        <button
          type="button"
          class="adv-toggle"
          onclick={() => (showAdvancedEngine = !showAdvancedEngine)}
        >
          <span>
            {i18n.lang === 'ar'
              ? 'إعدادات متقدمة للمحرك والشبكة (VPN / Proxy / Ports)'
              : 'Advanced Engine & Network Settings (VPN / Proxy / Ports)'}
          </span>
          <span>{showAdvancedEngine ? '▲' : '▼'}</span>
        </button>
        {#if showAdvancedEngine}
          <div class="engine-embed">
            <SettingsPage onBack={() => (showAdvancedEngine = false)} backLabel={i18n.t.tabGeneral} />
          </div>
        {/if}
      </section>
    {:else if tab === 'storage'}
      <section class="card">
        <h2>
          {i18n.lang === 'ar' ? 'التخزين ومساحة التحميل المؤقت' : 'Storage & Download Cache'}
        </h2>
        <div class="cache-meter">
          <div class="cache-stats">
            <span>
              {i18n.lang === 'ar' ? 'المستخدم حالياً:' : 'Used:'}
              <strong>{usedGb.toFixed(2)} GB</strong>
            </span>
            <span>
              {limitGb
                ? `${i18n.lang === 'ar' ? 'المتبقي:' : 'Remaining:'} ${Math.max(0, limitGb - usedGb).toFixed(2)} GB`
                : i18n.lang === 'ar'
                  ? 'غير محدود'
                  : 'Unlimited'}
            </span>
          </div>
          <div class="cache-bar">
            <div class="cache-fill" style:width={`${usagePct}%`}></div>
          </div>
        </div>

        <div class="row">
          <span>{i18n.lang === 'ar' ? 'الحد الأقصى للتخزين المؤقت' : 'Maximum Cache Limit'}</span>
          <select
            value={cacheLimitGb === null ? 'unlimited' : String(cacheLimitGb)}
            onchange={(e) => void changeCacheLimit((e.currentTarget as HTMLSelectElement).value)}
          >
            <option value="5">5 GB</option>
            <option value="10">10 GB</option>
            <option value="15">15 GB</option>
            <option value="25">25 GB</option>
            <option value="50">50 GB</option>
            <option value="unlimited">{i18n.lang === 'ar' ? 'غير محدود' : 'Unlimited'}</option>
          </select>
        </div>

        <div class="row">
          <span>
            {i18n.lang === 'ar'
              ? 'حذف الملفات الأقدم تلقائياً عند تجاوز الحد'
              : 'Auto-delete oldest files when limit is reached'}
          </span>
          <input
            type="checkbox"
            checked={autoEvict}
            onchange={(e) => void toggleAutoEvict((e.currentTarget as HTMLInputElement).checked)}
          />
        </div>

        <div class="cache-path-box">
          <span class="cache-path-label">
            {i18n.lang === 'ar' ? 'مسار مجلد الكاش والتخزين:' : 'Cache & Storage Folder:'}
          </span>
          <div class="cache-path-row">
            <code class="cache-path-value" dir="ltr">{activeCachePath || '—'}</code>
            <button
              type="button"
              class="secondary"
              disabled={!activeCachePath}
              onclick={() => void handleOpenCacheDir()}
            >
              {i18n.lang === 'ar' ? 'فتح المجلد' : 'Open Folder'}
            </button>
            <button
              type="button"
              class="secondary"
              disabled={!activeCachePath}
              onclick={() => void handleCopyCachePath()}
            >
              {copiedCachePath
                ? i18n.lang === 'ar'
                  ? 'تم النسخ'
                  : 'Copied'
                : i18n.lang === 'ar'
                  ? 'نسخ المسار'
                  : 'Copy Path'}
            </button>
          </div>
        </div>

        <div class="input-row">
          <button
            type="button"
            class="primary icon-inline-btn"
            disabled={clearingCache || resettingAll}
            onclick={() => void handleClearCache()}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m5 0V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2"/></svg>
            <span>
              {clearingCache
                ? i18n.lang === 'ar'
                  ? 'جاري التفريغ...'
                  : 'Clearing...'
                : i18n.lang === 'ar'
                  ? 'تفريغ الكاش الآن'
                  : 'Clear Cache Now'}
            </span>
          </button>
          <button
            type="button"
            class="danger-btn icon-inline-btn"
            disabled={clearingCache || resettingAll}
            onclick={requestResetCacheAndHistory}
          >
            <span>
              {resettingAll
                ? i18n.lang === 'ar'
                  ? 'جاري التصفير...'
                  : 'Resetting...'
                : i18n.lang === 'ar'
                  ? 'تفريغ الكاش وتصفير المتابعة (Reset)'
                  : 'Reset Cache & History'}
            </span>
          </button>
        </div>
        {#if cacheStatusMsg}
          <p class="saved">{cacheStatusMsg}</p>
        {/if}
      </section>

      <section class="card">
        <h2>{i18n.lang === 'ar' ? 'النسخ الاحتياطي والاستعادة' : 'Backup & Restore'}</h2>
        <p class="desc">
          {i18n.lang === 'ar'
            ? 'احفظ نسخة JSON من الإعدادات والإضافات والبروفايلات والمفضلة وسجل المشاهدة، أو استعدها في أي وقت.'
            : 'Export a JSON backup of your settings, addons, profiles, favorites, and watch history, or restore it anytime.'}
        </p>
        <input
          bind:this={backupFileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onchange={(e) => void handleImportBackup(e)}
        />
        <div class="input-row">
          <button type="button" class="primary" onclick={handleExportBackup}>
            {i18n.lang === 'ar' ? 'تصدير نسخة احتياطية (JSON)' : 'Export Backup (JSON)'}
          </button>
          <button type="button" class="secondary" onclick={() => backupFileInput?.click()}>
            {i18n.lang === 'ar' ? 'استيراد نسخة احتياطية (JSON)' : 'Import Backup (JSON)'}
          </button>
        </div>
        {#if backupStatusMsg}
          <p class="saved">{backupStatusMsg}</p>
        {/if}
      </section>
    {:else if tab === 'sources'}
      <section class="card">
        <div class="row">
          <div>
            <strong>{i18n.t.sourcesEmberglow}</strong>
            <p class="desc">{i18n.t.sourcesEmberglowDesc}</p>
          </div>
          <input
            type="checkbox"
            checked={store.sources.emberglowEnabled}
            onchange={(e) =>
              store.updateSources({ emberglowEnabled: (e.currentTarget as HTMLInputElement).checked })}
          />
        </div>
      </section>

      <section class="card">
        <h2>{i18n.lang === 'ar' ? 'خدمات Debrid (روابط فائقة السرعة)' : 'Debrid Services'}</h2>
        <p class="desc">
          {i18n.lang === 'ar'
            ? 'أدخل مفتاح API للخدمة المفضلة لديك لفتح البث الفوري Cached.'
            : 'Enter your API key for instant cached streaming.'}
        </p>
        <div class="debrid-grid">
          <label>
            <span>Real-Debrid API Key</span>
            <input
              type="password"
              value={store.debrid.realDebridKey}
              placeholder="Real-Debrid Token..."
              onchange={(e) => store.updateDebrid({ realDebridKey: (e.currentTarget as HTMLInputElement).value })}
            />
          </label>
          <label>
            <span>TorBox API Key</span>
            <input
              type="password"
              value={store.debrid.torBoxKey}
              placeholder="TorBox Key..."
              onchange={(e) => store.updateDebrid({ torBoxKey: (e.currentTarget as HTMLInputElement).value })}
            />
          </label>
          <label>
            <span>AllDebrid API Key</span>
            <input
              type="password"
              value={store.debrid.allDebridKey}
              placeholder="AllDebrid Key..."
              onchange={(e) => store.updateDebrid({ allDebridKey: (e.currentTarget as HTMLInputElement).value })}
            />
          </label>
          <label>
            <span>Premiumize API Key</span>
            <input
              type="password"
              value={store.debrid.premiumizeKey}
              placeholder="Premiumize Key..."
              onchange={(e) => store.updateDebrid({ premiumizeKey: (e.currentTarget as HTMLInputElement).value })}
            />
          </label>
        </div>
      </section>

      <AddonStore />
    {:else if tab === 'player'}
      <section class="card">
        <h2>{i18n.t.tabPlayer}</h2>
        <div class="row">
          <span>
            {i18n.lang === 'ar'
              ? 'تشغيل أفضل ترجمة عربية تلقائياً عند بدء الفيديو'
              : 'Auto-load best Arabic subtitle when playback starts'}
          </span>
          <input
            type="checkbox"
            checked={store.playerPrefs.autoLoadArabicSub}
            onchange={(e) =>
              store.updatePlayerPrefs({
                autoLoadArabicSub: (e.currentTarget as HTMLInputElement).checked,
              })}
          />
        </div>
        <div class="row">
          <span>{i18n.t.playerSubLang}</span>
          <select
            value={store.playerPrefs.defaultSubLang}
            onchange={(e) =>
              store.updatePlayerPrefs({
                defaultSubLang: (e.currentTarget as HTMLSelectElement).value,
              })}
          >
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </div>
        <div class="row">
          <span>{i18n.lang === 'ar' ? 'حجم خط الترجمة' : 'Subtitle Font Size'} ({store.playerPrefs.subFontPx}px)</span>
          <input
            type="range"
            min="16"
            max="40"
            step="2"
            value={store.playerPrefs.subFontPx}
            oninput={(e) =>
              store.updatePlayerPrefs({
                subFontPx: Number((e.currentTarget as HTMLInputElement).value),
              })}
          />
        </div>
        <div class="row">
          <span>{i18n.t.subColorLabel}</span>
          <div class="seg">
            {#each ['#ffffff', '#facc15', '#38bdf8'] as c (c)}
              <button
                type="button"
                class:active={store.playerPrefs.subColor === c}
                style:color={c}
                onclick={() => store.updatePlayerPrefs({ subColor: c })}
              >
                A
              </button>
            {/each}
          </div>
        </div>
        <div class="row">
          <span>{i18n.t.subBgLabel}</span>
          <div class="seg">
            {#each [0, 0.5, 0.72, 0.9] as op (op)}
              <button
                type="button"
                class:active={store.playerPrefs.subBgOpacity === op}
                onclick={() => store.updatePlayerPrefs({ subBgOpacity: op })}
              >
                {Math.round(op * 100)}%
              </button>
            {/each}
          </div>
        </div>
        <div class="row">
          <span>{i18n.lang === 'ar' ? 'ظل لنص الترجمة' : 'Subtitle Text Shadow'}</span>
          <input
            type="checkbox"
            checked={store.playerPrefs.subShadow}
            onchange={(e) =>
              store.updatePlayerPrefs({
                subShadow: (e.currentTarget as HTMLInputElement).checked,
              })}
          />
        </div>
        <div class="row">
          <span>{i18n.t.playerAutoNext}</span>
          <input
            type="checkbox"
            checked={store.playerPrefs.autoPlayNext}
            onchange={(e) =>
              store.updatePlayerPrefs({
                autoPlayNext: (e.currentTarget as HTMLInputElement).checked,
              })}
          />
        </div>
        <div class="row">
          <span>{i18n.t.playerHwAccel}</span>
          <input
            type="checkbox"
            checked={store.playerPrefs.hardwareAccel}
            onchange={(e) =>
              store.updatePlayerPrefs({
                hardwareAccel: (e.currentTarget as HTMLInputElement).checked,
              })}
          />
        </div>
      </section>
    {:else if tab === 'notifications'}
      <section class="card">
        <h2>{i18n.lang === 'ar' ? 'الإشعارات والتنبيهات المخصّصة' : 'Custom Desktop Notifications'}</h2>
        <p class="desc">
          {i18n.lang === 'ar'
            ? 'نافذة إشعار مستقلة بهوية تابعني تظهر حتى لو كانت إشعارات ويندوز مغلقة.'
            : 'Independent frameless Tabeeni overlay that works even when Windows notifications are disabled.'}
        </p>

        <div class="row">
          <span>{i18n.lang === 'ar' ? 'تفعيل الإشعارات المخصّصة' : 'Enable custom notifications'}</span>
          <input
            type="checkbox"
            checked={store.notifications.enabled}
            onchange={(e) =>
              store.updateNotifications({ enabled: (e.currentTarget as HTMLInputElement).checked })}
          />
        </div>

        <div class="row">
          <span>{i18n.lang === 'ar' ? 'موقع ظهور الإشعار' : 'Notification Position'}</span>
          <div class="seg">
            <button
              type="button"
              class:active={store.notifications.position === 'bottom-right'}
              onclick={() => store.updateNotifications({ position: 'bottom-right' })}
            >
              {i18n.lang === 'ar' ? 'أسفل اليمين' : 'Bottom Right'}
            </button>
            <button
              type="button"
              class:active={store.notifications.position === 'bottom-left'}
              onclick={() => store.updateNotifications({ position: 'bottom-left' })}
            >
              {i18n.lang === 'ar' ? 'أسفل اليسار' : 'Bottom Left'}
            </button>
          </div>
        </div>

        <div class="row">
          <span>{i18n.lang === 'ar' ? 'تنبيهات الأعمال الدارجة (Trending)' : 'Trending releases alerts'}</span>
          <input
            type="checkbox"
            checked={store.notifications.trendingEnabled}
            onchange={(e) =>
              store.updateNotifications({ trendingEnabled: (e.currentTarget as HTMLInputElement).checked })}
          />
        </div>

        <div class="notif-block">
          <strong>{i18n.lang === 'ar' ? 'شركات ومنصات محددة' : 'Studios & Networks'}</strong>
          <div class="chip-grid">
            {#each NOTIFICATION_PROVIDERS as p (p.id)}
              <button
                type="button"
                class="notif-chip"
                class:active={store.notifications.selectedProviders.includes(p.id)}
                onclick={() => toggleNotifProvider(p.id)}
              >
                {p.label}
              </button>
            {/each}
          </div>
        </div>

        <div class="input-row">
          <button type="button" class="primary" onclick={() => void handleTestNotification()}>
            {i18n.lang === 'ar' ? 'تجربة الإشعار الآن' : 'Test Notification Now'}
          </button>
        </div>
        {#if notifStatusMsg}
          <p class="saved">{notifStatusMsg}</p>
        {/if}
      </section>

      <section class="card">
        <h2>{i18n.lang === 'ar' ? 'قائمة تنبيهات مخصّصة (Watchlist Alerts)' : 'Watchlist Alerts'}</h2>
        <p class="desc">
          {i18n.lang === 'ar'
            ? 'ابحث عن أي فيلم أو مسلسل وأضفه لتصلك رسالة عند صدور حلقة جديدة أو توفر الفيلم.'
            : 'Search any movie or series and add it to be notified when a new episode or release drops.'}
        </p>

        <div class="input-row">
          <input
            type="text"
            bind:value={alertSearchQuery}
            placeholder={i18n.lang === 'ar' ? 'ابحث باسم الفيلم أو المسلسل...' : 'Search movie or TV show...'}
            onkeydown={(e) => e.key === 'Enter' && void searchWatchlistAlert()}
          />
          <button type="button" class="primary" disabled={alertSearching} onclick={() => void searchWatchlistAlert()}>
            {alertSearching ? '...' : i18n.lang === 'ar' ? 'بحث' : 'Search'}
          </button>
        </div>

        {#if alertSearchResults.length > 0}
          <div class="alert-list">
            {#each alertSearchResults as r (`res-${r.mediaType}-${r.id}`)}
              <div class="alert-item">
                <span>{r.title} ({r.mediaType === 'tv' ? 'TV' : 'Movie'})</span>
                <button
                  type="button"
                  class="secondary"
                  onclick={() => {
                    store.addWatchlistAlert(r);
                    alertSearchResults = [];
                    alertSearchQuery = '';
                  }}
                >
                  {i18n.lang === 'ar' ? 'إضافة تنبيه' : 'Add Alert'}
                </button>
              </div>
            {/each}
          </div>
        {/if}

        {#if store.notifications.watchlistAlerts.length > 0}
          <div class="alert-list">
            {#each store.notifications.watchlistAlerts as a (`al-${a.mediaType}-${a.id}`)}
              <div class="alert-item">
                <span>{a.title} ({a.mediaType === 'tv' ? 'TV' : 'Movie'})</span>
                <button
                  type="button"
                  class="danger-btn"
                  onclick={() => store.removeWatchlistAlert(a.id, a.mediaType)}
                >
                  {i18n.lang === 'ar' ? 'إزالة' : 'Remove'}
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </section>
    {:else}
      <section class="card">
        <h2>{i18n.t.accountsTitle}</h2>
        <p class="desc">
          {i18n.lang === 'ar'
            ? 'احفظ سجل مشاهدتك وقوائمك وتابع التقدم تلقائياً عبر جميع أجهزتك.'
            : 'Automatically sync your watch history and playback progress across all your devices.'}
        </p>

        <div class="row">
          <div>
            <strong>Trakt.tv</strong>
            <p class="desc">{i18n.t.scrobbleEnabled}</p>
          </div>
          <input
            type="checkbox"
            checked={store.trakt.enabled}
            onchange={(e) =>
              store.updateTrakt({ enabled: (e.currentTarget as HTMLInputElement).checked })}
          />
        </div>
        <div class="input-row">
          <input
            type="text"
            value={store.trakt.clientId}
            placeholder="Trakt Client ID"
            onchange={(e) => store.updateTrakt({ clientId: (e.currentTarget as HTMLInputElement).value })}
          />
          <input
            type="password"
            value={store.trakt.accessToken}
            placeholder="Trakt Access Token"
            onchange={(e) => store.updateTrakt({ accessToken: (e.currentTarget as HTMLInputElement).value })}
          />
        </div>

        <div class="row">
          <div>
            <strong>Simkl</strong>
            <p class="desc">{i18n.t.scrobbleEnabled}</p>
          </div>
          <input
            type="checkbox"
            checked={store.simkl.enabled}
            onchange={(e) =>
              store.updateSimkl({ enabled: (e.currentTarget as HTMLInputElement).checked })}
          />
        </div>
        <div class="input-row">
          <input
            type="text"
            value={store.simkl.clientId}
            placeholder="Simkl Client ID"
            onchange={(e) => store.updateSimkl({ clientId: (e.currentTarget as HTMLInputElement).value })}
          />
          <input
            type="password"
            value={store.simkl.accessToken}
            placeholder="Simkl Access Token"
            onchange={(e) => store.updateSimkl({ accessToken: (e.currentTarget as HTMLInputElement).value })}
          />
        </div>
      </section>
    {/if}
  </div>
</div>

{#if confirmResetOpen}
  <div
    class="confirm-backdrop"
    role="presentation"
    onclick={() => (confirmResetOpen = false)}
  >
    <div
      class="confirm-modal"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-reset-title"
      tabindex="-1"
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => e.key === 'Escape' && (confirmResetOpen = false)}
    >
      <div class="confirm-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="24" height="24">
          <path d="M12 9v4m0 4h.01" stroke-linecap="round" />
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        </svg>
      </div>
      <h3 id="confirm-reset-title">
        {i18n.lang === 'ar' ? 'تأكيد التفريغ والتصفير' : 'Confirm Cache Reset'}
      </h3>
      <p>
        {i18n.lang === 'ar'
          ? 'هل تريد بالتأكيد تفريغ جميع ملفات الكاش غير النشطة ومسح قائمة «متابعة المشاهدة» وسجل المشاهدة؟ لا يمكن التراجع عن هذا الإجراء.'
          : 'Clear all inactive cache files and wipe Continue Watching and Watch History? This action cannot be undone.'}
      </p>
      <div class="confirm-actions">
        <button
          type="button"
          class="secondary"
          onclick={() => (confirmResetOpen = false)}
        >
          {i18n.lang === 'ar' ? 'إلغاء' : 'Cancel'}
        </button>
        <button
          type="button"
          class="confirm-danger-btn"
          onclick={() => void confirmResetCacheAndHistory()}
        >
          {i18n.lang === 'ar' ? 'نعم، فرّغ وصفّر الكل' : 'Yes, Clear & Reset'}
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .settings-layout {
    display: grid;
    grid-template-columns: 260px 1fr;
    gap: 24px;
    width: 100%;
    max-width: 1240px;
    margin: 0 auto;
    padding: 28px 24px 48px;
    align-items: start;
  }

  @media (max-width: 820px) {
    .settings-layout {
      grid-template-columns: 1fr;
    }
  }

  .settings-nav {
    position: sticky;
    top: 24px;
    padding: 20px;
    border-radius: 16px;
    background: var(--surface);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .settings-nav h1 {
    margin: 0;
    font-size: 1.35rem;
    font-weight: 800;
  }

  .nav-items {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .nav-items button {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-radius: 10px;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-weight: 600;
    text-align: start;
    cursor: pointer;
  }

  .nav-items button:hover {
    background: var(--surface-hover);
    color: var(--text);
  }

  .nav-items button.active {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .nav-icon {
    width: 18px;
    height: 18px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .nav-icon svg {
    width: 18px;
    height: 18px;
  }

  .icon-inline-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .back-btn {
    padding: 9px 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    cursor: pointer;
  }

  .settings-content {
    display: flex;
    flex-direction: column;
    gap: 18px;
    min-width: 0;
  }

  .card {
    padding: 22px 24px;
    border-radius: 16px;
    background: var(--surface);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .card h2 {
    margin: 0;
    font-size: 1.15rem;
  }

  .desc {
    margin: 4px 0 0;
    color: var(--text-muted);
    font-size: 0.88rem;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-block: 6px;
  }

  .seg {
    display: flex;
    gap: 8px;
  }

  .seg button {
    padding: 7px 14px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text-muted);
    cursor: pointer;
  }

  .seg button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
    font-weight: 600;
  }

  .input-row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .input-row input {
    flex: 1;
    min-width: 200px;
    height: 40px;
    padding: 0 12px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
  }

  .debrid-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 16px;
  }

  .debrid-grid input {
    width: 100%;
    height: 44px;
    padding: 0 14px;
    font-size: 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
  }

  .debrid-grid label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 0.84rem;
    color: var(--text-muted);
  }

  select {
    height: 38px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
  }

  .cache-path-box {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
  }

  .cache-path-label {
    font-size: 0.82rem;
    color: var(--text-muted);
    font-weight: 600;
  }

  .cache-path-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .cache-path-value {
    flex: 1;
    min-width: 200px;
    font-size: 0.8rem;
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    overflow-x: auto;
    white-space: nowrap;
  }

  .danger-btn {
    height: 40px;
    padding: 0 16px;
    border-radius: 10px;
    border: 1px solid rgba(239, 68, 68, 0.45);
    background: rgba(239, 68, 68, 0.14);
    color: #fca5a5;
    font-weight: 700;
    cursor: pointer;
  }

  .danger-btn:hover:not(:disabled) {
    background: rgba(239, 68, 68, 0.25);
  }

  .danger-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .notif-block {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .chip-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .notif-chip {
    padding: 7px 13px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text-muted);
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
  }

  .notif-chip.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .alert-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .alert-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 12px;
    border-radius: 10px;
    background: var(--bg);
    border: 1px solid var(--border);
    font-size: 0.88rem;
  }

  .confirm-backdrop {
    position: fixed;
    inset: 0;
    z-index: 200;
    background: rgba(0, 0, 0, 0.72);
    backdrop-filter: blur(8px);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .confirm-modal {
    width: min(440px, 100%);
    padding: 24px;
    border-radius: 18px;
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
    gap: 12px;
    text-align: center;
    align-items: center;
  }

  .confirm-icon {
    width: 48px;
    height: 48px;
    border-radius: 999px;
    background: rgba(239, 68, 68, 0.16);
    color: #f87171;
    display: grid;
    place-items: center;
  }

  .confirm-modal h3 {
    margin: 0;
    font-size: 1.15rem;
  }

  .confirm-modal p {
    margin: 0;
    font-size: 0.9rem;
    color: var(--text-muted);
    line-height: 1.6;
  }

  .confirm-actions {
    display: flex;
    gap: 10px;
    margin-top: 6px;
    width: 100%;
    justify-content: center;
  }

  .confirm-danger-btn {
    height: 40px;
    padding: 0 18px;
    border-radius: 10px;
    border: none;
    background: #dc2626;
    color: #fff;
    font-weight: 700;
    cursor: pointer;
  }

  .confirm-danger-btn:hover {
    background: #b91c1c;
  }

  .primary,
  .secondary {
    height: 40px;
    padding: 0 18px;
    border-radius: 10px;
    border: none;
    font-weight: 600;
    cursor: pointer;
  }

  .primary {
    background: var(--accent);
    color: #fff;
  }

  .secondary {
    background: var(--surface-hover);
    color: var(--text);
    border: 1px solid var(--border);
  }

  .saved {
    margin: 0;
    color: #10b981;
    font-size: 0.88rem;
  }

  .cache-meter {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .cache-stats {
    display: flex;
    justify-content: space-between;
    font-size: 0.86rem;
    color: var(--text-muted);
  }

  .cache-bar {
    height: 8px;
    border-radius: 999px;
    background: var(--bg);
    border: 1px solid var(--border);
    overflow: hidden;
  }

  .cache-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--accent), #ff4d57);
    border-radius: 999px;
  }

  .adv-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 4px 0;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-weight: 600;
    cursor: pointer;
  }

  .engine-embed {
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid var(--border);
    background: var(--bg-elevated);
  }
</style>
