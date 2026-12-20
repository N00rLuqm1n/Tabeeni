// SPDX-License-Identifier: MIT OR Apache-2.0

import type { MediaItem } from './store.svelte';

export type WatchRole = 'host' | 'guest';
export type MemberStatus = 'ready' | 'watching' | 'buffering';
export type ConnectionMode = 'idle' | 'ws' | 'local';
export type WatchControlMode = 'everyone' | 'host_only';

export interface WatchMember {
  id: string;
  name: string;
  role: WatchRole;
  status: MemberStatus;
  lastSeen: number;
}

export interface WatchSharedMedia {
  mediaItem: MediaItem;
  imdbId?: string | null | undefined;
  season?: number | undefined;
  episode?: number | undefined;
  infoHash?: string | null | undefined;
  magnet?: string | null | undefined;
  streamUrl?: string | null | undefined;
  sourceName?: string | null | undefined;
  sender: string;
  ts: number;
}

export interface WatchSyncState {
  playing: boolean;
  time: number;
  seq: number;
  sentAt: number;
  senderId: string;
  role: WatchRole;
}

export interface WatchChatMessage {
  id: string;
  sender: string;
  text: string;
  ts: number;
  system?: boolean;
}

type WatchWireEvent =
  | { type: 'presence'; member: WatchMember }
  | { type: 'leave'; memberId: string; name: string }
  | { type: 'media'; payload: WatchSharedMedia }
  | { type: 'state'; state: WatchSyncState }
  | { type: 'control_mode'; mode: WatchControlMode; senderId: string }
  | { type: 'buffering'; memberId: string; name: string; active: boolean }
  | { type: 'chat'; message: WatchChatMessage };

type RemoteStateListener = (state: WatchSyncState) => void;
type RemoteMediaListener = (media: WatchSharedMedia) => void;
type NoticeListener = (text: string) => void;

export const MAX_ROOM_MEMBERS = 10;
export const DEFAULT_RELAY_URL = 'wss://tabeeni-relay.tabeeni-app.workers.dev';

const RELAY_STORAGE_KEY = 'tabeeni.watchPartyRelay';

function readStoredRelay(): string {
  try {
    const saved = localStorage.getItem(RELAY_STORAGE_KEY)?.trim();
    return saved || DEFAULT_RELAY_URL;
  } catch {
    return DEFAULT_RELAY_URL;
  }
}

function writeStoredRelay(url: string): void {
  try {
    const clean = url.trim();
    if (clean) {
      localStorage.setItem(RELAY_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(RELAY_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `TBN-${out}`;
}

function buildRelaySocketUrl(baseUrl: string, roomCode: string): string {
  const trimmed = baseUrl.trim();
  const sep = trimmed.includes('?') ? '&' : '?';
  return `${trimmed}${sep}room=${encodeURIComponent(roomCode)}`;
}

class WatchPartyStore {
  roomCode = $state('');
  role = $state<WatchRole>('guest');
  connected = $state(false);
  connectionMode = $state<ConnectionMode>('idle');
  relayUrl = $state(readStoredRelay());
  lastError = $state<string | null>(null);

  members = $state<WatchMember[]>([]);
  messages = $state<WatchChatMessage[]>([]);
  activeMedia = $state<WatchSharedMedia | null>(null);
  controlMode = $state<WatchControlMode>('everyone');
  reconnecting = $state(false);
  roomState = $state<{ playing: boolean; time: number; seq: number }>({
    playing: false,
    time: 0,
    seq: 0,
  });

  readonly selfId = `u-${Math.random().toString(36).slice(2, 9)}`;
  private selfName = 'Tabeeni';
  private selfStatus: MemberStatus = 'ready';
  private seqCounter = 0;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private manualLeave = false;

  private channel: BroadcastChannel | null = null;
  private socket: WebSocket | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  private stateListeners = new Set<RemoteStateListener>();
  private mediaListeners = new Set<RemoteMediaListener>();
  private noticeListeners = new Set<NoticeListener>();

  get canControlPlayback(): boolean {
    if (!this.connected) return true;
    return this.controlMode === 'everyone' || this.role === 'host';
  }

  onNotice(listener: NoticeListener): () => void {
    this.noticeListeners.add(listener);
    return () => {
      this.noticeListeners.delete(listener);
    };
  }

  private emitNotice(text: string): void {
    for (const listener of this.noticeListeners) {
      listener(text);
    }
  }

  setRelayUrl(url: string): void {
    const clean = url.trim();
    this.relayUrl = clean || DEFAULT_RELAY_URL;
    writeStoredRelay(clean);
  }

  onRemoteState(listener: RemoteStateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  onRemoteMedia(listener: RemoteMediaListener): () => void {
    this.mediaListeners.add(listener);
    return () => {
      this.mediaListeners.delete(listener);
    };
  }

  setControlMode(mode: WatchControlMode): void {
    if (!this.connected || this.role !== 'host') return;
    this.controlMode = mode;
    this.broadcast({ type: 'control_mode', mode, senderId: this.selfId });
    this.emitNotice(mode === 'host_only' ? 'تم تفعيل وضع التحكم للمضيف فقط' : 'أصبح التحكم متاحاً للجميع');
  }

  createRoom(displayName: string): string {
    const code = generateRoomCode();
    this.connect(code, 'host', displayName);
    return code;
  }

  joinRoom(code: string, displayName: string): boolean {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return false;
    this.connect(normalized, 'guest', displayName);
    return true;
  }

  leaveRoom(): void {
    this.manualLeave = true;
    if (this.connected) {
      this.broadcast({
        type: 'leave',
        memberId: this.selfId,
        name: this.selfName,
      });
    }
    this.cleanupTransports();
    this.connected = false;
    this.reconnecting = false;
    this.connectionMode = 'idle';
    this.controlMode = 'everyone';
    this.roomCode = '';
    this.members = [];
    this.activeMedia = null;
    this.lastError = null;
    this.roomState = { playing: false, time: 0, seq: 0 };
  }

  updateMyStatus(status: MemberStatus): void {
    if (this.selfStatus === status) return;
    this.selfStatus = status;
    if (this.connected) {
      this.sendPresence();
    }
  }

  shareMedia(input: {
    mediaItem: MediaItem;
    imdbId?: string | null | undefined;
    season?: number | undefined;
    episode?: number | undefined;
    infoHash?: string | null | undefined;
    magnet?: string | null | undefined;
    streamUrl?: string | null | undefined;
    sourceName?: string | null | undefined;
  }): void {
    if (!this.connected) return;
    const rawPayload: WatchSharedMedia = {
      mediaItem: {
        id: input.mediaItem.id,
        mediaType: input.mediaItem.mediaType,
        kind: input.mediaItem.kind,
        title: input.mediaItem.title,
        originalTitle: input.mediaItem.originalTitle,
        overview: input.mediaItem.overview,
        posterUrl: input.mediaItem.posterUrl,
        backdropUrl: input.mediaItem.backdropUrl,
        rating: input.mediaItem.rating,
        year: input.mediaItem.year,
        genres: Array.isArray(input.mediaItem.genres) ? [...input.mediaItem.genres] : [],
        ...(input.mediaItem.accentColor !== undefined
          ? { accentColor: input.mediaItem.accentColor }
          : {}),
      },
      imdbId: input.imdbId ?? null,
      season: input.season,
      episode: input.episode,
      infoHash: input.infoHash ?? null,
      magnet: input.magnet ?? null,
      streamUrl: input.streamUrl ?? null,
      sourceName: input.sourceName ?? null,
      sender: this.selfName,
      ts: Date.now(),
    };
    this.activeMedia = rawPayload;
    this.broadcast({ type: 'media', payload: rawPayload });
    const epTag =
      input.mediaItem.mediaType === 'tv' && input.season && input.episode
        ? ` S${String(input.season).padStart(2, '0')}E${String(input.episode).padStart(2, '0')}`
        : '';
    this.pushSystemMessage(`${this.selfName}: ${input.mediaItem.title}${epTag}`);
  }

  sendState(playing: boolean, time: number): void {
    if (!this.connected || !this.canControlPlayback) return;
    this.seqCounter += 1;
    const state: WatchSyncState = {
      playing,
      time: Number.isFinite(time) ? Math.max(0, time) : 0,
      seq: this.seqCounter,
      sentAt: Date.now(),
      senderId: this.selfId,
      role: this.role,
    };
    this.roomState = { playing: state.playing, time: state.time, seq: state.seq };
    this.broadcast({ type: 'state', state });
  }

  sendBuffering(active: boolean): void {
    if (!this.connected) return;
    this.selfStatus = active ? 'buffering' : 'watching';
    this.broadcast({
      type: 'buffering',
      memberId: this.selfId,
      name: this.selfName,
      active,
    });
    this.upsertMember({
      id: this.selfId,
      name: this.selfName,
      role: this.role,
      status: this.selfStatus,
      lastSeen: Date.now(),
    });
  }

  sendChat(text: string): void {
    const clean = text.trim();
    if (!clean || !this.connected) return;
    const message: WatchChatMessage = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: this.selfName,
      text: clean,
      ts: Date.now(),
    };
    this.appendMessage(message);
    this.broadcast({ type: 'chat', message });
  }

  private connect(code: string, role: WatchRole, displayName: string): void {
    this.manualLeave = false;
    this.reconnectAttempts = 0;
    this.cleanupTransports();
    this.roomCode = code;
    this.role = role;
    this.selfName = displayName.trim() || 'Tabeeni';
    this.selfStatus = 'ready';
    this.lastError = null;
    this.reconnecting = false;
    this.messages = [];
    this.members = [];
    this.activeMedia = null;
    this.controlMode = 'everyone';
    this.roomState = { playing: false, time: 0, seq: 0 };

    // Always attach BroadcastChannel as local fallback for same-device testing.
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(`tabeeni-room-${code}`);
      this.channel.onmessage = (ev: MessageEvent<WatchWireEvent>) => {
        this.handleEvent(ev.data);
      };
    }

    this.connected = true;
    this.connectionMode = 'local';

    const selfMember: WatchMember = {
      id: this.selfId,
      name: this.selfName,
      role: this.role,
      status: this.selfStatus,
      lastSeen: Date.now(),
    };
    this.upsertMember(selfMember);

    this.openWebSocket(code);

    this.sendPresence();
    this.pushSystemMessage(`${this.selfName} joined ${code}`);

    this.heartbeatTimer = setInterval(() => {
      if (!this.connected) return;
      this.sendPresence();
      const cutoff = Date.now() - 25_000;
      this.members = this.members.filter((m) => m.id === this.selfId || m.lastSeen >= cutoff);
    }, 8_000);
  }

  private openWebSocket(code: string): void {
    if (!this.relayUrl.trim() || this.manualLeave || !this.connected) return;
    try {
      const ws = new WebSocket(buildRelaySocketUrl(this.relayUrl, code));
      this.socket = ws;
      ws.onopen = () => {
        if (this.socket !== ws) return;
        const wasReconnecting = this.reconnecting;
        this.reconnectAttempts = 0;
        this.reconnecting = false;
        this.connectionMode = 'ws';
        this.lastError = null;
        this.sendPresence();
        if (wasReconnecting) {
          this.emitNotice('تمت إعادة الاتصال بالغرفة تلقائياً');
        }
        if (this.role === 'host') {
          this.broadcast({ type: 'control_mode', mode: this.controlMode, senderId: this.selfId });
          if (this.activeMedia) {
            this.broadcast({ type: 'media', payload: this.activeMedia });
          }
        }
      };
      ws.onmessage = (ev: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(ev.data) as WatchWireEvent;
          this.handleEvent(parsed);
        } catch {
          // ignore malformed frames
        }
      };
      ws.onerror = () => {
        if (this.socket !== ws) return;
        this.connectionMode = 'local';
        this.lastError = `WebSocket error connecting to ${buildRelaySocketUrl(this.relayUrl, code)} — retrying…`;
      };
      ws.onclose = (ev: CloseEvent) => {
        if (this.socket !== ws || this.manualLeave || !this.connected) return;
        this.connectionMode = 'local';
        if (ev.code !== 1000) {
          const reason = ev.reason ? ` (${ev.reason})` : '';
          this.lastError = `Relay disconnected [code ${ev.code}]${reason} — reconnecting…`;
        }
        this.scheduleReconnect(code);
      };
    } catch {
      this.connectionMode = 'local';
      this.lastError = 'Invalid WebSocket URL — using local BroadcastChannel fallback.';
    }
  }

  private scheduleReconnect(code: string): void {
    if (this.manualLeave || !this.connected || this.reconnectTimer) return;
    const delay = Math.min(30_000, 1000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 6);
    this.reconnecting = true;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (!this.manualLeave && this.connected && this.roomCode === code) {
        this.openWebSocket(code);
      }
    }, delay);
  }

  private cleanupTransports(): void {
    clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = undefined;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    this.channel?.close();
    this.channel = null;
    if (this.socket) {
      const ws = this.socket;
      this.socket = null;
      ws.close(1000, 'leave');
    }
  }

  private sendPresence(): void {
    const member: WatchMember = {
      id: this.selfId,
      name: this.selfName,
      role: this.role,
      status: this.selfStatus,
      lastSeen: Date.now(),
    };
    this.upsertMember(member);
    this.broadcast({ type: 'presence', member });
  }

  private broadcast(event: WatchWireEvent): void {
    let serialized: string;
    try {
      serialized = JSON.stringify(event);
    } catch {
      return;
    }
    // Send over WebSocket relay first so remote guests always receive the event
    // even if local BroadcastChannel fails to clone or is unavailable.
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(serialized);
      } catch {
        // ignore transient send errors
      }
    }
    if (this.channel) {
      try {
        // Plain JSON clone avoids Svelte 5 $state Proxy DataCloneError in BroadcastChannel.
        this.channel.postMessage(JSON.parse(serialized) as WatchWireEvent);
      } catch {
        // ignore local channel clone/post errors
      }
    }
  }

  private handleEvent(event: WatchWireEvent): void {
    if (!event || typeof event !== 'object') return;
    switch (event.type) {
      case 'presence': {
        const existed = this.members.some((m) => m.id === event.member.id);
        if (!existed && this.members.length >= MAX_ROOM_MEMBERS) {
          this.lastError = `الغرفة ممتلئة (الحد الأقصى ${MAX_ROOM_MEMBERS} أعضاء).`;
          break;
        }
        this.upsertMember({ ...event.member, lastSeen: Date.now() });
        if (!existed && event.member.id !== this.selfId) {
          this.emitNotice(`انضم ${event.member.name} إلى الغرفة`);
          // Sync controlMode & activeMedia immediately for late-joining guests.
          if (this.role === 'host') {
            this.broadcast({ type: 'control_mode', mode: this.controlMode, senderId: this.selfId });
            if (this.activeMedia) {
              this.broadcast({ type: 'media', payload: this.activeMedia });
            }
          }
        }
        break;
      }
      case 'leave': {
        this.members = this.members.filter((m) => m.id !== event.memberId);
        this.pushSystemMessage(`${event.name} left`);
        this.emitNotice(`غادر ${event.name} الغرفة`);
        break;
      }
      case 'media': {
        this.activeMedia = event.payload;
        this.pushSystemMessage(`${event.payload.sender}: ${event.payload.mediaItem.title}`);
        for (const listener of this.mediaListeners) {
          listener(event.payload);
        }
        break;
      }
      case 'control_mode': {
        if (event.senderId === this.selfId) return;
        this.controlMode = event.mode;
        this.emitNotice(
          event.mode === 'host_only'
            ? 'قام المضيف بتقييد التحكم لنفسه فقط'
            : 'أتاح المضيف التحكم للجميع',
        );
        break;
      }
      case 'state': {
        if (event.state.senderId === this.selfId) return;
        if (this.controlMode === 'host_only' && event.state.role !== 'host') return;
        this.roomState = {
          playing: event.state.playing,
          time: event.state.time,
          seq: event.state.seq,
        };
        for (const listener of this.stateListeners) {
          listener(event.state);
        }
        break;
      }
      case 'buffering': {
        if (event.memberId === this.selfId) return;
        const existing = this.members.find((m) => m.id === event.memberId);
        if (existing) {
          this.upsertMember({
            ...existing,
            status: event.active ? 'buffering' : 'watching',
            lastSeen: Date.now(),
          });
        }
        break;
      }
      case 'chat': {
        if (this.messages.some((m) => m.id === event.message.id)) return;
        this.appendMessage(event.message);
        break;
      }
    }
  }

  private upsertMember(member: WatchMember): void {
    const idx = this.members.findIndex((m) => m.id === member.id);
    if (idx >= 0) {
      this.members = this.members.map((m, i) => (i === idx ? member : m));
    } else {
      this.members = [...this.members, member];
    }
  }

  private appendMessage(msg: WatchChatMessage): void {
    this.messages = [...this.messages, msg].slice(-100);
  }

  private pushSystemMessage(text: string): void {
    this.appendMessage({
      id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: '•',
      text,
      ts: Date.now(),
      system: true,
    });
  }
}

export const watchParty = new WatchPartyStore();
