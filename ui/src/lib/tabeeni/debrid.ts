// SPDX-License-Identifier: MIT OR Apache-2.0

import { httpRequest } from '../ipc';
import type { DebridConfig } from './store.svelte';

export interface DebridResolvedStream {
  provider: 'Real-Debrid' | 'TorBox' | 'AllDebrid' | 'Premiumize';
  url: string;
}

const VIDEO_EXT_RE = /\.(mp4|mkv|webm|mov|avi|m4v)(\?|$)/i;

function isValidInfoHash(hash: string | null | undefined): hash is string {
  return Boolean(hash && /^[a-fA-F0-9]{40}$/.test(hash.trim()));
}

export function hasAnyDebridKey(config: DebridConfig): boolean {
  return Boolean(
    config.realDebridKey.trim() ||
      config.torBoxKey.trim() ||
      config.allDebridKey.trim() ||
      config.premiumizeKey.trim(),
  );
}

/**
 * Executes GET/POST requests through Rust `http_request` to bypass WebView2 CORS.
 * Falls back to browser `fetch` only if IPC is unavailable (e.g. unit tests).
 */
async function sendRequest(options: {
  url: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
}): Promise<{ ok: boolean; status: number; body: string }> {
  try {
    return await httpRequest(options);
  } catch {
    const init: RequestInit = { method: options.method ?? 'GET' };
    if (options.headers) init.headers = options.headers;
    if (options.body !== undefined) init.body = options.body;
    const res = await fetch(options.url, init);
    return { ok: res.ok, status: res.status, body: await res.text() };
  }
}

async function tryRealDebrid(hash: string, key: string): Promise<string | null> {
  try {
    const formHeaders = {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    const addRes = await sendRequest({
      url: 'https://api.real-debrid.com/rest/1.0/torrents/addMagnet',
      method: 'POST',
      headers: formHeaders,
      body: new URLSearchParams({ magnet: `magnet:?xt=urn:btih:${hash}` }).toString(),
    });
    if (!addRes.ok) return null;
    const added = JSON.parse(addRes.body) as { id?: string };
    if (!added.id) return null;

    const infoRes = await sendRequest({
      url: `https://api.real-debrid.com/rest/1.0/torrents/info/${added.id}`,
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!infoRes.ok) return null;
    const info = JSON.parse(infoRes.body) as {
      status?: string;
      files?: { id: number; path: string; bytes: number }[];
      links?: string[];
    };

    const videoFiles = (info.files ?? []).filter((f) => VIDEO_EXT_RE.test(f.path));
    const bestFile = videoFiles.sort((a, b) => b.bytes - a.bytes)[0] ?? info.files?.[0];
    if (!bestFile) return null;

    await sendRequest({
      url: `https://api.real-debrid.com/rest/1.0/torrents/selectFiles/${added.id}`,
      method: 'POST',
      headers: formHeaders,
      body: new URLSearchParams({ files: String(bestFile.id) }).toString(),
    });

    const refreshedRes = await sendRequest({
      url: `https://api.real-debrid.com/rest/1.0/torrents/info/${added.id}`,
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!refreshedRes.ok) return null;
    const refreshed = JSON.parse(refreshedRes.body) as { status?: string; links?: string[] };
    const firstLink = refreshed.links?.[0];
    if (refreshed.status !== 'downloaded' || !firstLink) return null;

    const unrestrictRes = await sendRequest({
      url: 'https://api.real-debrid.com/rest/1.0/unrestrict/link',
      method: 'POST',
      headers: formHeaders,
      body: new URLSearchParams({ link: firstLink }).toString(),
    });
    if (!unrestrictRes.ok) return null;
    const unrestricted = JSON.parse(unrestrictRes.body) as { download?: string };
    return unrestricted.download ?? null;
  } catch {
    return null;
  }
}

async function tryTorBox(hash: string, key: string): Promise<string | null> {
  try {
    const checkRes = await sendRequest({
      url: `https://api.torbox.app/v1/api/torrents/checkcached?hash=${encodeURIComponent(hash)}&format=object&token=${encodeURIComponent(key)}`,
    });
    if (!checkRes.ok) return null;
    const checkJson = JSON.parse(checkRes.body) as { data?: Record<string, unknown> };
    if (!checkJson.data || !checkJson.data[hash.toLowerCase()]) return null;

    const createRes = await sendRequest({
      url: 'https://api.torbox.app/v1/api/torrents/createtorrent',
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        magnet: `magnet:?xt=urn:btih:${hash}`,
        allow_zip: 'false',
      }).toString(),
    });
    if (!createRes.ok) return null;
    const created = JSON.parse(createRes.body) as { data?: { torrent_id?: number } };
    const torrentId = created.data?.torrent_id;
    if (!torrentId) return null;

    const listRes = await sendRequest({
      url: `https://api.torbox.app/v1/api/torrents/mylist?id=${torrentId}&bypass_cache=true`,
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!listRes.ok) return null;
    const listJson = JSON.parse(listRes.body) as {
      data?: { files?: { id: number; name: string; size: number }[] };
    };
    const files = listJson.data?.files ?? [];
    const best =
      files.filter((f) => VIDEO_EXT_RE.test(f.name)).sort((a, b) => b.size - a.size)[0] ?? files[0];
    if (!best) return null;

    const dlRes = await sendRequest({
      url: `https://api.torbox.app/v1/api/torrents/requestdl?token=${encodeURIComponent(key)}&torrent_id=${torrentId}&file_id=${best.id}`,
    });
    if (!dlRes.ok) return null;
    const dlJson = JSON.parse(dlRes.body) as { data?: string };
    return typeof dlJson.data === 'string' && dlJson.data.startsWith('http') ? dlJson.data : null;
  } catch {
    return null;
  }
}

async function tryAllDebrid(hash: string, key: string): Promise<string | null> {
  try {
    const uploadRes = await sendRequest({
      url: `https://api.alldebrid.com/v4/magnet/upload?agent=tabeeni&apikey=${encodeURIComponent(key)}&magnets[]=magnet:?xt=urn:btih:${hash}`,
      method: 'POST',
    });
    if (!uploadRes.ok) return null;
    const uploadJson = JSON.parse(uploadRes.body) as {
      status?: string;
      data?: { magnets?: { id?: number; ready?: boolean }[] };
    };
    const mag = uploadJson.data?.magnets?.[0];
    if (uploadJson.status !== 'success' || !mag?.id || !mag.ready) return null;

    const statusRes = await sendRequest({
      url: `https://api.alldebrid.com/v4/magnet/status?agent=tabeeni&apikey=${encodeURIComponent(key)}&id=${mag.id}`,
    });
    if (!statusRes.ok) return null;
    const statusJson = JSON.parse(statusRes.body) as {
      data?: { magnets?: { links?: { link: string; filename: string; size: number }[] } };
    };
    const links = statusJson.data?.magnets?.links ?? [];
    const best =
      links.filter((l) => VIDEO_EXT_RE.test(l.filename)).sort((a, b) => b.size - a.size)[0] ??
      links[0];
    if (!best?.link) return null;

    const unlockRes = await sendRequest({
      url: `https://api.alldebrid.com/v4/link/unlock?agent=tabeeni&apikey=${encodeURIComponent(key)}&link=${encodeURIComponent(best.link)}`,
    });
    if (!unlockRes.ok) return null;
    const unlockJson = JSON.parse(unlockRes.body) as { data?: { link?: string } };
    return unlockJson.data?.link ?? null;
  } catch {
    return null;
  }
}

async function tryPremiumize(hash: string, key: string): Promise<string | null> {
  try {
    const res = await sendRequest({
      url: `https://www.premiumize.me/api/transfer/directdl?apikey=${encodeURIComponent(key)}&src=magnet:?xt=urn:btih:${hash}`,
      method: 'POST',
    });
    if (!res.ok) return null;
    const json = JSON.parse(res.body) as {
      status?: string;
      content?: { path: string; size: number; stream_link?: string; link?: string }[];
    };
    if (json.status !== 'success' || !json.content?.length) return null;
    const best =
      json.content.filter((c) => VIDEO_EXT_RE.test(c.path)).sort((a, b) => b.size - a.size)[0] ??
      json.content[0];
    return best?.stream_link ?? best?.link ?? null;
  } catch {
    return null;
  }
}

/**
 * Attempts to resolve an `infoHash` to an instant cached HTTP stream URL using
 * any configured Debrid API key (Real-Debrid -> TorBox -> AllDebrid -> Premiumize).
 * Returns `null` when no key is set or the release is not cached so callers can
 * fall back transparently to P2P streaming.
 */
export async function resolveDebridStream(
  infoHash: string | null | undefined,
  config: DebridConfig,
): Promise<DebridResolvedStream | null> {
  if (!isValidInfoHash(infoHash) || !hasAnyDebridKey(config)) return null;
  const hash = infoHash.trim().toLowerCase();

  const rdKey = config.realDebridKey.trim();
  if (rdKey) {
    const url = await tryRealDebrid(hash, rdKey);
    if (url) return { provider: 'Real-Debrid', url };
  }

  const tbKey = config.torBoxKey.trim();
  if (tbKey) {
    const url = await tryTorBox(hash, tbKey);
    if (url) return { provider: 'TorBox', url };
  }

  const adKey = config.allDebridKey.trim();
  if (adKey) {
    const url = await tryAllDebrid(hash, adKey);
    if (url) return { provider: 'AllDebrid', url };
  }

  const pmKey = config.premiumizeKey.trim();
  if (pmKey) {
    const url = await tryPremiumize(hash, pmKey);
    if (url) return { provider: 'Premiumize', url };
  }

  return null;
}
