// SPDX-License-Identifier: MIT OR Apache-2.0

import { showCustomToast } from '../ipc';
import { store, type WatchlistAlertItem } from './store.svelte';
import { getTmdbApiKey } from './tmdb';

const NOTIFIED_KEY = 'tabeeni.notifiedKeys.v1';
const LAST_CHECK_KEY = 'tabeeni.lastNotificationCheckAt.v1';
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // every 4 hours
const INITIAL_DELAY_MS = 60 * 1000; // 1 minute after launch

function readLastCheckAt(): number {
  try {
    const raw = localStorage.getItem(LAST_CHECK_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeLastCheckAt(ts: number): void {
  try {
    localStorage.setItem(LAST_CHECK_KEY, String(ts));
  } catch {
    // ignore storage errors
  }
}

export interface NotificationProviderPreset {
  id: string;
  label: string;
  tmdbKind: 'company' | 'network';
  tmdbId: number;
  mediaType: 'movie' | 'tv';
}

export const NOTIFICATION_PROVIDERS: NotificationProviderPreset[] = [
  { id: 'marvel', label: 'Marvel Studios', tmdbKind: 'company', tmdbId: 420, mediaType: 'movie' },
  { id: 'netflix', label: 'Netflix', tmdbKind: 'network', tmdbId: 213, mediaType: 'tv' },
  { id: 'hbo', label: 'HBO / Max', tmdbKind: 'network', tmdbId: 49, mediaType: 'tv' },
  { id: 'apple', label: 'Apple TV+', tmdbKind: 'network', tmdbId: 2552, mediaType: 'tv' },
  { id: 'disney', label: 'Disney+', tmdbKind: 'network', tmdbId: 2739, mediaType: 'tv' },
  { id: 'prime', label: 'Prime Video', tmdbKind: 'network', tmdbId: 1024, mediaType: 'tv' },
  { id: 'pixar', label: 'Pixar', tmdbKind: 'company', tmdbId: 3, mediaType: 'movie' },
  { id: 'warner', label: 'Warner Bros.', tmdbKind: 'company', tmdbId: 174, mediaType: 'movie' },
];

function readNotifiedKeys(): Set<string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveNotifiedKeys(keys: Set<string>): void {
  try {
    const trimmed = Array.from(keys).slice(-300);
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export async function sendTestNotification(lang: 'ar' | 'en'): Promise<void> {
  await showCustomToast({
    title: lang === 'ar' ? 'تابعني — إشعار تجريبي' : 'Tabeeni — Test Notification',
    reason:
      lang === 'ar'
        ? 'تظهر هذه النافذة المخصّصة حتى لو كانت إشعارات ويندوز مغلقة'
        : 'This custom overlay works even when Windows notifications are off',
    posterUrl: null,
    mediaId: null,
    mediaType: null,
    position: store.notifications.position,
    durationMs: 7000,
  });
}

async function fetchTmdbJson<T>(path: string, apiKey: string, lang: 'ar' | 'en'): Promise<T | null> {
  try {
    const sep = path.includes('?') ? '&' : '?';
    const url = `https://api.themoviedb.org/3${path}${sep}api_key=${encodeURIComponent(apiKey)}&language=${lang === 'ar' ? 'ar-SA' : 'en-US'}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function posterUrl(path?: string | null): string | null {
  return path ? `https://image.tmdb.org/t/p/w185${path}` : null;
}

export async function runNotificationCheck(lang: 'ar' | 'en'): Promise<void> {
  if (!store.notifications.enabled) return;
  const apiKey = getTmdbApiKey();
  if (!apiKey) return;
  writeLastCheckAt(Date.now());

  const notified = readNotifiedKeys();
  const isAr = lang === 'ar';

  // 1. Custom Watchlist Alerts (check new episode or movie release)
  for (const alert of store.notifications.watchlistAlerts) {
    const details = await fetchTmdbJson<{
      title?: string;
      name?: string;
      poster_path?: string | null;
      release_date?: string;
      last_air_date?: string;
      last_episode_to_air?: { season_number?: number; episode_number?: number };
    }>(`/${alert.mediaType}/${alert.id}`, apiKey, lang);
    if (!details) continue;

    const latestDate = alert.mediaType === 'tv' ? details.last_air_date : details.release_date;
    const ep = details.last_episode_to_air;
    const key =
      alert.mediaType === 'tv' && ep?.season_number && ep?.episode_number
        ? `alert:tv:${alert.id}:S${ep.season_number}E${ep.episode_number}`
        : `alert:${alert.mediaType}:${alert.id}:${latestDate ?? ''}`;

    if (latestDate && alert.lastKnownDate && latestDate > alert.lastKnownDate && !notified.has(key)) {
      notified.add(key);
      saveNotifiedKeys(notified);
      const updatedAlert: WatchlistAlertItem = { ...alert, lastKnownDate: latestDate };
      store.updateNotifications({
        watchlistAlerts: store.notifications.watchlistAlerts.map((a) =>
          a.id === alert.id && a.mediaType === alert.mediaType ? updatedAlert : a,
        ),
      });
      await showCustomToast({
        title: details.title ?? details.name ?? alert.title,
        reason:
          alert.mediaType === 'tv'
            ? isAr
              ? `حلقة جديدة متوفرة${ep?.season_number && ep?.episode_number ? ` (S${String(ep.season_number).padStart(2, '0')}E${String(ep.episode_number).padStart(2, '0')})` : ''}`
              : 'New episode available'
            : isAr
              ? 'الفيلم متوفر الآن'
              : 'Movie released now',
        posterUrl: posterUrl(details.poster_path) ?? alert.posterUrl,
        mediaId: alert.id,
        mediaType: alert.mediaType,
        position: store.notifications.position,
        durationMs: 9000,
      }).catch(() => undefined);
      return;
    }

    if (latestDate && !alert.lastKnownDate) {
      const updatedAlert: WatchlistAlertItem = { ...alert, lastKnownDate: latestDate };
      store.updateNotifications({
        watchlistAlerts: store.notifications.watchlistAlerts.map((a) =>
          a.id === alert.id && a.mediaType === alert.mediaType ? updatedAlert : a,
        ),
      });
    }
  }

  // 2. Selected Studios / Networks
  for (const pid of store.notifications.selectedProviders) {
    const preset = NOTIFICATION_PROVIDERS.find((p) => p.id === pid);
    if (!preset) continue;
    const filterParam =
      preset.tmdbKind === 'company'
        ? `with_companies=${preset.tmdbId}`
        : `with_networks=${preset.tmdbId}`;
    const data = await fetchTmdbJson<{
      results?: {
        id: number;
        title?: string;
        name?: string;
        poster_path?: string | null;
        release_date?: string;
        first_air_date?: string;
      }[];
    }>(`/discover/${preset.mediaType}?sort_by=popularity.desc&${filterParam}`, apiKey, lang);

    const top = data?.results?.[0];
    if (!top) continue;
    const key = `prov:${preset.id}:${preset.mediaType}:${top.id}`;
    if (notified.has(key)) continue;
    notified.add(key);
    saveNotifiedKeys(notified);
    await showCustomToast({
      title: top.title ?? top.name ?? preset.label,
      reason: isAr ? `إصدار بارز من ${preset.label}` : `Featured from ${preset.label}`,
      posterUrl: posterUrl(top.poster_path),
      mediaId: top.id,
      mediaType: preset.mediaType,
      position: store.notifications.position,
      durationMs: 8000,
    }).catch(() => undefined);
    return;
  }

  // 3. Trending Releases
  if (store.notifications.trendingEnabled) {
    const data = await fetchTmdbJson<{
      results?: {
        id: number;
        media_type?: 'movie' | 'tv';
        title?: string;
        name?: string;
        poster_path?: string | null;
      }[];
    }>('/trending/all/day', apiKey, lang);
    const pick = data?.results?.find((r) => r.media_type === 'movie' || r.media_type === 'tv');
    if (!pick || !pick.media_type) return;
    const key = `trend:${pick.media_type}:${pick.id}`;
    if (notified.has(key)) return;
    notified.add(key);
    saveNotifiedKeys(notified);
    await showCustomToast({
      title: pick.title ?? pick.name ?? 'Trending',
      reason:
        pick.media_type === 'tv'
          ? isAr
            ? 'مسلسل دارج الآن'
            : 'Trending TV Show'
          : isAr
            ? 'فيلم جديد في الدارج'
            : 'Trending Movie Now',
      posterUrl: posterUrl(pick.poster_path),
      mediaId: pick.id,
      mediaType: pick.media_type,
      position: store.notifications.position,
      durationMs: 8000,
    }).catch(() => undefined);
  }
}

export function startNotificationScheduler(getLang: () => 'ar' | 'en'): () => void {
  const elapsed = Date.now() - readLastCheckAt();
  const initialWait =
    elapsed >= CHECK_INTERVAL_MS ? INITIAL_DELAY_MS : Math.max(INITIAL_DELAY_MS, CHECK_INTERVAL_MS - elapsed);
  const initialTimer = setTimeout(() => {
    void runNotificationCheck(getLang());
  }, initialWait);
  const intervalTimer = setInterval(() => {
    void runNotificationCheck(getLang());
  }, CHECK_INTERVAL_MS);
  return () => {
    clearTimeout(initialTimer);
    clearInterval(intervalTimer);
  };
}
