// SPDX-License-Identifier: MIT OR Apache-2.0

import { store } from './store.svelte';

export type ScrobbleAction = 'start' | 'pause' | 'stop';

export interface ScrobblePayload {
  action: ScrobbleAction;
  mediaType: 'movie' | 'tv';
  imdbId?: string | null | undefined;
  title: string;
  season?: number | undefined;
  episode?: number | undefined;
  progressPct: number;
}

/**
 * Sends playback scrobble updates to Trakt.tv and/or Simkl when enabled and configured.
 * Fails silently so playback is never interrupted.
 */
export async function scrobblePlayback(payload: ScrobblePayload): Promise<void> {
  const progress = Math.max(0, Math.min(100, Math.round(payload.progressPct * 10) / 10));

  const tasks: Promise<void>[] = [];

  if (store.trakt.enabled && store.trakt.clientId && store.trakt.accessToken) {
    const body =
      payload.mediaType === 'movie'
        ? {
            movie: {
              title: payload.title,
              ids: payload.imdbId ? { imdb: payload.imdbId } : undefined,
            },
            progress,
          }
        : {
            show: {
              title: payload.title,
              ids: payload.imdbId ? { imdb: payload.imdbId } : undefined,
            },
            episode: {
              season: payload.season ?? 1,
              number: payload.episode ?? 1,
            },
            progress,
          };

    tasks.push(
      fetch(`https://api.trakt.tv/scrobble/${payload.action}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'trakt-api-version': '2',
          'trakt-api-key': store.trakt.clientId,
          Authorization: `Bearer ${store.trakt.accessToken}`,
        },
        body: JSON.stringify(body),
      })
        .then(() => undefined)
        .catch(() => undefined),
    );
  }

  if (store.simkl.enabled && store.simkl.clientId && store.simkl.accessToken) {
    const endpoint =
      payload.action === 'start'
        ? 'https://api.simkl.com/scrobble/start'
        : payload.action === 'pause'
          ? 'https://api.simkl.com/scrobble/pause'
          : 'https://api.simkl.com/scrobble/stop';

    const body =
      payload.mediaType === 'movie'
        ? {
            movie: { title: payload.title, ids: payload.imdbId ? { imdb: payload.imdbId } : undefined },
            progress,
          }
        : {
            show: { title: payload.title, ids: payload.imdbId ? { imdb: payload.imdbId } : undefined },
            episode: { season: payload.season ?? 1, number: payload.episode ?? 1 },
            progress,
          };

    tasks.push(
      fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'simkl-api-key': store.simkl.clientId,
          Authorization: `Bearer ${store.simkl.accessToken}`,
        },
        body: JSON.stringify(body),
      })
        .then(() => undefined)
        .catch(() => undefined),
    );
  }

  await Promise.allSettled(tasks);
}
