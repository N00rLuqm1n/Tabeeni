// SPDX-License-Identifier: MIT OR Apache-2.0

export type MediaKind = 'movie' | 'tv' | 'anime';

export interface MediaItem {
  id: number;
  mediaType: 'movie' | 'tv';
  kind: MediaKind;
  title: string;
  originalTitle?: string | undefined;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  rating: number;
  year: string;
  genres: number[];
  accentColor?: string;
}

export interface Profile {
  id: string;
  name: string;
  color: string;
  avatarId?: string | undefined;
  pin?: string | undefined;
  isKids?: boolean | undefined;
}

export interface SourcesConfig {
  emberglowEnabled: boolean;
  stremioAddons: string[];
}

export interface DebridConfig {
  realDebridKey: string;
  torBoxKey: string;
  allDebridKey: string;
  premiumizeKey: string;
}

export interface AppBehaviorPrefs {
  minimizeToTray: boolean;
  autoStartWindows: boolean;
}

export interface WatchlistAlertItem {
  id: number;
  mediaType: 'movie' | 'tv';
  title: string;
  posterUrl: string | null;
  lastKnownDate?: string | undefined;
}

export interface NotificationPrefs {
  enabled: boolean;
  position: 'bottom-right' | 'bottom-left';
  trendingEnabled: boolean;
  selectedProviders: string[];
  watchlistAlerts: WatchlistAlertItem[];
}

export interface ContinueItem extends MediaItem {
  currentTime: number;
  duration: number;
  season?: number | undefined;
  episode?: number | undefined;
  episodeTitle?: string | undefined;
  preferredInfoHash?: string | undefined;
  preferredSourceName?: string | undefined;
  updatedAt: number;
}

export type SubPosition = 'low' | 'default' | 'high';

export interface PlayerPrefs {
  defaultSubLang: string;
  autoLoadArabicSub: boolean;
  autoPlayNext: boolean;
  subtitleSize: 'small' | 'medium' | 'large';
  hardwareAccel: boolean;
  subFontPx: number;
  subOffsetSecs: number;
  subColor: string;
  subBgOpacity: number;
  subShadow: boolean;
  subPosition: SubPosition;
  volume?: number;
  muted?: boolean;
}

export interface ScrobbleServiceConfig {
  enabled: boolean;
  clientId: string;
  accessToken: string;
}

const KEYS = {
  favorites: 'tabeeni.favorites',
  watchLater: 'tabeeni.watchLater',
  history: 'tabeeni.history',
  continueWatching: 'tabeeni.continueWatching',
  profiles: 'tabeeni.profiles',
  activeProfile: 'tabeeni.activeProfile',
  sources: 'tabeeni.sources',
  debrid: 'tabeeni.debrid',
  appBehavior: 'tabeeni.appBehavior',
  notifications: 'tabeeni.notifications',
  playerPrefs: 'tabeeni.playerPrefs',
  trakt: 'tabeeni.trakt',
  simkl: 'tabeeni.simkl',
  defaultsSeeded: 'tabeeni.defaultsSeeded.v1',
  profileDataMigrated: 'tabeeni.profileDataMigrated.v1',
  tmdbApiKey: 'tabeeni.tmdbApiKey',
  mdblistApiKey: 'tabeeni.mdblistApiKey',
};

const DEFAULT_PROFILE_SCOPE = 'default';

interface ProfileScopedData {
  favorites: MediaItem[];
  watchLater: MediaItem[];
  history: MediaItem[];
  continueWatching: ContinueItem[];
}

export interface TabeeniBackupPayload {
  version: 1;
  exportedAt: string;
  profiles: Profile[];
  activeProfileId: string;
  profileData: Record<string, ProfileScopedData>;
  sources: SourcesConfig;
  debrid: DebridConfig;
  appBehavior: AppBehaviorPrefs;
  notifications?: NotificationPrefs;
  playerPrefs: PlayerPrefs;
  trakt: ScrobbleServiceConfig;
  simkl: ScrobbleServiceConfig;
  tmdbApiKey?: string;
  mdblistApiKey?: string;
}

function profileKey(baseKey: string, scopeId: string): string {
  return scopeId ? `${baseKey}.${scopeId}` : baseKey;
}

function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function readRawString(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeRawString(key: string, value: string): void {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

function resolveInitialScope(profiles: Profile[], activeId: string): string {
  return profiles.find((p) => p.id === activeId)?.id ?? profiles[0]?.id ?? DEFAULT_PROFILE_SCOPE;
}

function migrateLegacyProfileDataOnce(targetScope: string): void {
  try {
    if (localStorage.getItem(KEYS.profileDataMigrated) === 'true') return;
    const legacyKeys = [KEYS.favorites, KEYS.watchLater, KEYS.history, KEYS.continueWatching] as const;
    for (const base of legacyKeys) {
      const scoped = profileKey(base, targetScope);
      const legacyVal = localStorage.getItem(base);
      if (legacyVal && !localStorage.getItem(scoped)) {
        localStorage.setItem(scoped, legacyVal);
      }
    }
    localStorage.setItem(KEYS.profileDataMigrated, 'true');
  } catch {
    // ignore storage errors
  }
}

export const DEFAULT_STREMIO_ADDONS: string[] = [
  'https://torrentio.strem.fun/manifest.json',
  'https://comet.elfhosted.com/manifest.json',
  'https://mediafusion.elfhosted.com/manifest.json',
  'https://opensubtitles-v3.strem.io/manifest.json',
];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

const FALLBACK_PROFILE: Profile = { id: 'main', name: 'المشاهد الرئيسي', color: '#e50914' };
const DEFAULT_PROFILES: Profile[] = [
  FALLBACK_PROFILE,
  { id: 'cinema', name: 'Cinema', color: '#2563eb' },
  { id: 'kids', name: 'Kids', color: '#10b981', isKids: true },
];

class TabeeniStore {
  profiles = $state<Profile[]>(readJson<Profile[]>(KEYS.profiles, []));
  activeProfileId = $state<string>(readJson<string>(KEYS.activeProfile, ''));
  favorites = $state<MediaItem[]>([]);
  watchLater = $state<MediaItem[]>([]);
  history = $state<MediaItem[]>([]);
  continueWatching = $state<ContinueItem[]>([]);

  constructor() {
    const scope = resolveInitialScope(this.profiles, this.activeProfileId);
    migrateLegacyProfileDataOnce(scope);
    this.loadProfileData(scope);
  }
  sources = $state<SourcesConfig>(
    readJson<SourcesConfig>(KEYS.sources, {
      emberglowEnabled: true,
      stremioAddons: [],
    }),
  );
  debrid = $state<DebridConfig>(
    readJson<DebridConfig>(KEYS.debrid, {
      realDebridKey: '',
      torBoxKey: '',
      allDebridKey: '',
      premiumizeKey: '',
    }),
  );
  appBehavior = $state<AppBehaviorPrefs>(
    readJson<AppBehaviorPrefs>(KEYS.appBehavior, {
      minimizeToTray: false,
      autoStartWindows: false,
    }),
  );
  notifications = $state<NotificationPrefs>(
    readJson<NotificationPrefs>(KEYS.notifications, {
      enabled: true,
      position: 'bottom-right',
      trendingEnabled: true,
      selectedProviders: ['netflix', 'marvel'],
      watchlistAlerts: [],
    }),
  );
  playerPrefs = $state<PlayerPrefs>(
    readJson<PlayerPrefs>(KEYS.playerPrefs, {
      defaultSubLang: 'ar',
      autoLoadArabicSub: true,
      autoPlayNext: true,
      subtitleSize: 'medium',
      hardwareAccel: true,
      subFontPx: 24,
      subOffsetSecs: 0,
      subColor: '#ffffff',
      subBgOpacity: 0.72,
      subShadow: true,
      subPosition: 'default',
      volume: 1,
      muted: false,
    }),
  );
  trakt = $state<ScrobbleServiceConfig>(
    readJson<ScrobbleServiceConfig>(KEYS.trakt, {
      enabled: false,
      clientId: '',
      accessToken: '',
    }),
  );
  simkl = $state<ScrobbleServiceConfig>(
    readJson<ScrobbleServiceConfig>(KEYS.simkl, {
      enabled: false,
      clientId: '',
      accessToken: '',
    }),
  );

  get activeProfile(): Profile | null {
    return this.profiles.find((p) => p.id === this.activeProfileId) ?? this.profiles[0] ?? null;
  }

  private get profileScope(): string {
    return this.activeProfile?.id ?? DEFAULT_PROFILE_SCOPE;
  }

  private loadProfileData(scope: string): void {
    this.favorites = readJson<MediaItem[]>(profileKey(KEYS.favorites, scope), []);
    this.watchLater = readJson<MediaItem[]>(profileKey(KEYS.watchLater, scope), []);
    this.history = readJson<MediaItem[]>(profileKey(KEYS.history, scope), []);
    this.continueWatching = readJson<ContinueItem[]>(profileKey(KEYS.continueWatching, scope), []);
  }

  removeFavorite(id: number, mediaType: string): void {
    this.favorites = this.favorites.filter(
      (x) => !(x.id === id && x.mediaType === mediaType),
    );
    writeJson(profileKey(KEYS.favorites, this.profileScope), this.favorites);
  }

  removeWatchLater(id: number, mediaType: string): void {
    this.watchLater = this.watchLater.filter(
      (x) => !(x.id === id && x.mediaType === mediaType),
    );
    writeJson(profileKey(KEYS.watchLater, this.profileScope), this.watchLater);
  }

  isFavorite(id: number, mediaType: string): boolean {
    return this.favorites.some((item) => item.id === id && item.mediaType === mediaType);
  }

  toggleFavorite(item: MediaItem): void {
    if (this.isFavorite(item.id, item.mediaType)) {
      this.favorites = this.favorites.filter(
        (x) => !(x.id === item.id && x.mediaType === item.mediaType),
      );
    } else {
      this.favorites = [item, ...this.favorites];
    }
    writeJson(profileKey(KEYS.favorites, this.profileScope), this.favorites);
  }

  isWatchLater(id: number, mediaType: string): boolean {
    return this.watchLater.some((item) => item.id === id && item.mediaType === mediaType);
  }

  toggleWatchLater(item: MediaItem): void {
    if (this.isWatchLater(item.id, item.mediaType)) {
      this.watchLater = this.watchLater.filter(
        (x) => !(x.id === item.id && x.mediaType === item.mediaType),
      );
    } else {
      this.watchLater = [item, ...this.watchLater];
    }
    writeJson(profileKey(KEYS.watchLater, this.profileScope), this.watchLater);
  }

  addHistory(item: MediaItem): void {
    const filtered = this.history.filter(
      (x) => !(x.id === item.id && x.mediaType === item.mediaType),
    );
    this.history = [item, ...filtered].slice(0, 40);
    writeJson(profileKey(KEYS.history, this.profileScope), this.history);
  }

  removeFromHistory(id: number, mediaType: string): void {
    this.history = this.history.filter(
      (x) => !(x.id === id && x.mediaType === mediaType),
    );
    writeJson(profileKey(KEYS.history, this.profileScope), this.history);
  }

  clearHistory(): void {
    this.history = [];
    writeJson(profileKey(KEYS.history, this.profileScope), this.history);
  }

  clearContinueWatching(): void {
    this.continueWatching = [];
    writeJson(profileKey(KEYS.continueWatching, this.profileScope), this.continueWatching);
  }

  setActiveProfile(id: string): void {
    this.activeProfileId = id;
    writeJson(KEYS.activeProfile, id);
    this.loadProfileData(this.profileScope);
  }

  addProfile(name: string, color: string, avatarId?: string, pin?: string): Profile | null {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const id = `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const created: Profile = {
      id,
      name: trimmed,
      color,
      avatarId: avatarId ?? 'crimson',
      pin: pin?.trim() || undefined,
    };
    this.profiles = [...this.profiles, created];
    writeJson(KEYS.profiles, this.profiles);
    this.setActiveProfile(id);
    return created;
  }

  deleteProfile(id: string): void {
    this.profiles = this.profiles.filter((p) => p.id !== id);
    writeJson(KEYS.profiles, this.profiles);
    safeRemove(profileKey(KEYS.favorites, id));
    safeRemove(profileKey(KEYS.watchLater, id));
    safeRemove(profileKey(KEYS.history, id));
    safeRemove(profileKey(KEYS.continueWatching, id));
    if (this.activeProfileId === id) {
      this.setActiveProfile(this.profiles[0]?.id ?? '');
    } else {
      this.loadProfileData(this.profileScope);
    }
  }

  updateDebrid(patch: Partial<DebridConfig>): void {
    this.debrid = { ...this.debrid, ...patch };
    writeJson(KEYS.debrid, this.debrid);
  }

  updateAppBehavior(patch: Partial<AppBehaviorPrefs>): void {
    this.appBehavior = { ...this.appBehavior, ...patch };
    writeJson(KEYS.appBehavior, this.appBehavior);
  }

  updateNotifications(patch: Partial<NotificationPrefs>): void {
    this.notifications = { ...this.notifications, ...patch };
    writeJson(KEYS.notifications, this.notifications);
  }

  addWatchlistAlert(item: WatchlistAlertItem): void {
    const exists = this.notifications.watchlistAlerts.some(
      (a) => a.id === item.id && a.mediaType === item.mediaType,
    );
    if (exists) return;
    this.updateNotifications({
      watchlistAlerts: [item, ...this.notifications.watchlistAlerts].slice(0, 50),
    });
  }

  removeWatchlistAlert(id: number, mediaType: 'movie' | 'tv'): void {
    this.updateNotifications({
      watchlistAlerts: this.notifications.watchlistAlerts.filter(
        (a) => !(a.id === id && a.mediaType === mediaType),
      ),
    });
  }

  updateSources(patch: Partial<SourcesConfig>): void {
    this.sources = { ...this.sources, ...patch };
    writeJson(KEYS.sources, this.sources);
  }

  updatePlayerPrefs(patch: Partial<PlayerPrefs>): void {
    this.playerPrefs = { ...this.playerPrefs, ...patch };
    writeJson(KEYS.playerPrefs, this.playerPrefs);
  }

  saveContinueProgress(entry: ContinueItem): void {
    const filtered = this.continueWatching.filter(
      (x) => !(x.id === entry.id && x.mediaType === entry.mediaType),
    );
    this.continueWatching = [entry, ...filtered].slice(0, 20);
    writeJson(profileKey(KEYS.continueWatching, this.profileScope), this.continueWatching);
  }

  removeContinueItem(id: number, mediaType: string): void {
    this.continueWatching = this.continueWatching.filter(
      (x) => !(x.id === id && x.mediaType === mediaType),
    );
    writeJson(profileKey(KEYS.continueWatching, this.profileScope), this.continueWatching);
  }

  exportBackup(): string {
    const scopes = Array.from(
      new Set([DEFAULT_PROFILE_SCOPE, this.profileScope, ...this.profiles.map((p) => p.id)]),
    );
    const profileData: Record<string, ProfileScopedData> = {};
    for (const scope of scopes) {
      profileData[scope] = {
        favorites: readJson<MediaItem[]>(profileKey(KEYS.favorites, scope), []),
        watchLater: readJson<MediaItem[]>(profileKey(KEYS.watchLater, scope), []),
        history: readJson<MediaItem[]>(profileKey(KEYS.history, scope), []),
        continueWatching: readJson<ContinueItem[]>(profileKey(KEYS.continueWatching, scope), []),
      };
    }

    const payload: TabeeniBackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      profiles: this.profiles,
      activeProfileId: this.activeProfileId,
      profileData,
      sources: this.sources,
      debrid: this.debrid,
      appBehavior: this.appBehavior,
      notifications: this.notifications,
      playerPrefs: this.playerPrefs,
      trakt: this.trakt,
      simkl: this.simkl,
      tmdbApiKey: readRawString(KEYS.tmdbApiKey),
      mdblistApiKey: readRawString(KEYS.mdblistApiKey),
    };
    return JSON.stringify(payload, null, 2);
  }

  importBackup(rawJson: string): { ok: boolean; error?: string } {
    try {
      const parsed = JSON.parse(rawJson) as Partial<TabeeniBackupPayload>;
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: 'Invalid backup file' };
      }

      if (Array.isArray(parsed.profiles)) {
        this.profiles = parsed.profiles;
        writeJson(KEYS.profiles, this.profiles);
      }
      if (typeof parsed.activeProfileId === 'string') {
        this.activeProfileId = parsed.activeProfileId;
        writeJson(KEYS.activeProfile, this.activeProfileId);
      }
      if (parsed.sources && typeof parsed.sources === 'object') {
        this.updateSources(parsed.sources);
      }
      if (parsed.debrid && typeof parsed.debrid === 'object') {
        this.updateDebrid(parsed.debrid);
      }
      if (parsed.appBehavior && typeof parsed.appBehavior === 'object') {
        this.updateAppBehavior(parsed.appBehavior);
      }
      if (parsed.notifications && typeof parsed.notifications === 'object') {
        this.updateNotifications(parsed.notifications);
      }
      if (parsed.playerPrefs && typeof parsed.playerPrefs === 'object') {
        this.updatePlayerPrefs(parsed.playerPrefs);
      }
      if (parsed.trakt && typeof parsed.trakt === 'object') {
        this.updateTrakt(parsed.trakt);
      }
      if (parsed.simkl && typeof parsed.simkl === 'object') {
        this.updateSimkl(parsed.simkl);
      }
      if (parsed.profileData && typeof parsed.profileData === 'object') {
        for (const [scope, data] of Object.entries(parsed.profileData)) {
          if (!data || typeof data !== 'object') continue;
          if (Array.isArray(data.favorites)) {
            writeJson(profileKey(KEYS.favorites, scope), data.favorites);
          }
          if (Array.isArray(data.watchLater)) {
            writeJson(profileKey(KEYS.watchLater, scope), data.watchLater);
          }
          if (Array.isArray(data.history)) {
            writeJson(profileKey(KEYS.history, scope), data.history);
          }
          if (Array.isArray(data.continueWatching)) {
            writeJson(profileKey(KEYS.continueWatching, scope), data.continueWatching);
          }
        }
      }
      if (typeof parsed.tmdbApiKey === 'string') {
        writeRawString(KEYS.tmdbApiKey, parsed.tmdbApiKey);
      }
      if (typeof parsed.mdblistApiKey === 'string') {
        writeRawString(KEYS.mdblistApiKey, parsed.mdblistApiKey);
      }

      localStorage.setItem(KEYS.profileDataMigrated, 'true');
      this.loadProfileData(this.profileScope);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Malformed JSON backup' };
    }
  }

  updateTrakt(patch: Partial<ScrobbleServiceConfig>): void {
    this.trakt = { ...this.trakt, ...patch };
    writeJson(KEYS.trakt, this.trakt);
  }

  updateSimkl(patch: Partial<ScrobbleServiceConfig>): void {
    this.simkl = { ...this.simkl, ...patch };
    writeJson(KEYS.simkl, this.simkl);
  }

  /**
   * Seeds Emberglow + essential Stremio addons once on first launch.
   * Respects user removals on all subsequent launches via `tabeeni.defaultsSeeded.v1`.
   * Also cleans known dead addons (e.g. `subsource.strem.fun`) for existing users.
   */
  seedDefaultAddonsIfNeeded(): boolean {
    try {
      // Always strip known dead domains from existing saved addons.
      const cleaned = this.sources.stremioAddons.filter(
        (u) => !/subsource\.strem\.fun/i.test(u),
      );
      if (cleaned.length !== this.sources.stremioAddons.length) {
        this.updateSources({ stremioAddons: cleaned });
      }

      if (localStorage.getItem(KEYS.defaultsSeeded) === 'true') {
        return false;
      }
      const merged = Array.from(
        new Set([...this.sources.stremioAddons, ...DEFAULT_STREMIO_ADDONS]),
      );
      this.updateSources({
        emberglowEnabled: true,
        stremioAddons: merged,
      });
      localStorage.setItem(KEYS.defaultsSeeded, 'true');
      return true;
    } catch {
      return false;
    }
  }
}

export const store = new TabeeniStore();

export function seedDefaultAddonsIfNeeded(): boolean {
  return store.seedDefaultAddonsIfNeeded();
}
