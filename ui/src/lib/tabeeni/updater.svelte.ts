// SPDX-License-Identifier: MIT OR Apache-2.0

import { check, type Update } from '@tauri-apps/plugin-updater';
import { showCustomToast } from '../ipc';
import { store } from './store.svelte';

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'installing'
  | 'error';

export interface AvailableUpdateInfo {
  version: string;
  currentVersion: string;
  notes: string;
  mandatory: boolean;
}

class UpdaterStore {
  status = $state<UpdaterStatus>('idle');
  available = $state<AvailableUpdateInfo | null>(null);
  dismissed = $state(false);
  progressPct = $state<number | null>(null);
  errorMsg = $state<string | null>(null);
  private pendingUpdate: Update | null = null;

  async checkForUpdates(silent = false): Promise<AvailableUpdateInfo | null> {
    if (this.status === 'checking' || this.status === 'downloading' || this.status === 'installing') {
      return this.available;
    }
    this.status = 'checking';
    this.errorMsg = null;
    try {
      const update = await check();
      if (!update) {
        this.available = null;
        this.pendingUpdate = null;
        this.status = silent ? 'idle' : 'up-to-date';
        return null;
      }

      const body = update.body ?? '';
      const mandatory = /\[mandatory\]|\bmandatory\s*:\s*true\b|إجباري/i.test(body);
      const info: AvailableUpdateInfo = {
        version: update.version,
        currentVersion: update.currentVersion,
        notes: body.replace(/\[mandatory\]/gi, '').trim(),
        mandatory,
      };
      this.pendingUpdate = update;
      this.available = info;
      this.dismissed = false;
      this.status = 'available';

      if (store.notifications.enabled) {
        void showCustomToast({
          title: `تابعني v${update.version}`,
          reason: mandatory
            ? 'تحديث إجباري جديد متوفر الآن'
            : 'تحديث جديد متوفر — افتح التطبيق للتحديث',
          posterUrl: null,
          mediaId: null,
          mediaType: null,
          position: store.notifications.position,
          durationMs: 9000,
        }).catch(() => undefined);
      }
      return info;
    } catch (e) {
      if (silent) {
        this.status = 'idle';
      } else {
        this.status = 'error';
        this.errorMsg = e instanceof Error ? e.message : String(e);
      }
      return null;
    }
  }

  async installUpdate(): Promise<void> {
    const update = this.pendingUpdate;
    if (!update) return;
    this.status = 'downloading';
    this.progressPct = 0;
    this.errorMsg = null;
    let totalBytes = 0;
    let downloadedBytes = 0;

    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          totalBytes = event.data.contentLength ?? 0;
          downloadedBytes = 0;
          this.progressPct = 0;
        } else if (event.event === 'Progress') {
          downloadedBytes += event.data.chunkLength;
          if (totalBytes > 0) {
            this.progressPct = Math.min(100, Math.round((downloadedBytes / totalBytes) * 100));
          }
        } else if (event.event === 'Finished') {
          this.progressPct = 100;
          this.status = 'installing';
        }
      });
      // On Windows NSIS, the installer launches and replaces the app automatically.
      this.status = 'installing';
    } catch (e) {
      this.status = 'error';
      this.errorMsg = e instanceof Error ? e.message : String(e);
    }
  }

  dismiss(): void {
    if (this.available?.mandatory) return;
    this.dismissed = true;
  }
}

export const updater = new UpdaterStore();
