<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { store, type MediaItem } from '../../tabeeni/store.svelte';
  import { MAX_ROOM_MEMBERS, watchParty, type MemberStatus } from '../../tabeeni/watchParty.svelte';

  interface Props {
    onOpenSharedMedia?: (item: MediaItem, season?: number, episode?: number) => void;
  }

  let { onOpenSharedMedia }: Props = $props();

  let joinCodeInput = $state('');
  let relayInput = $state(watchParty.relayUrl);
  let showRelaySettings = $state(false);
  let chatInput = $state('');
  let copiedCode = $state(false);
  let copiedInvite = $state(false);

  const displayName = $derived(store.activeProfile?.name ?? 'Tabeeni');

  function formatMsgTime(ts: number): string {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function statusLabel(status: MemberStatus): string {
    if (i18n.lang === 'ar') {
      return status === 'buffering' ? 'يحمّل' : status === 'watching' ? 'يشاهد' : 'جاهز';
    }
    return status === 'buffering' ? 'Buffering' : status === 'watching' ? 'Watching' : 'Ready';
  }

  function saveRelay(): void {
    watchParty.setRelayUrl(relayInput);
    showRelaySettings = false;
  }

  function handleCreateRoom(): void {
    if (relayInput.trim() !== watchParty.relayUrl) {
      watchParty.setRelayUrl(relayInput);
    }
    watchParty.createRoom(displayName);
  }

  function handleJoinRoom(): void {
    if (!joinCodeInput.trim()) return;
    if (relayInput.trim() !== watchParty.relayUrl) {
      watchParty.setRelayUrl(relayInput);
    }
    if (watchParty.joinRoom(joinCodeInput, displayName)) {
      joinCodeInput = '';
    }
  }

  async function handleCopyCode(): Promise<void> {
    if (!watchParty.roomCode) return;
    try {
      await navigator.clipboard.writeText(watchParty.roomCode);
      copiedCode = true;
      setTimeout(() => (copiedCode = false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleCopyInvite(): Promise<void> {
    if (!watchParty.roomCode) return;
    const msg =
      i18n.lang === 'ar'
        ? `انضم لغرفة تابعني بالكود: ${watchParty.roomCode}`
        : `Join my Tabeeni Watch Party room with code: ${watchParty.roomCode}`;
    try {
      await navigator.clipboard.writeText(msg);
      copiedInvite = true;
      setTimeout(() => (copiedInvite = false), 2200);
    } catch {
      // ignore clipboard errors
    }
  }

  function handleSendChat(): void {
    const txt = chatInput.trim();
    if (!txt) return;
    watchParty.sendChat(txt);
    chatInput = '';
  }

  function handleOpenShared(): void {
    const shared = watchParty.activeMedia;
    if (!shared) return;
    onOpenSharedMedia?.(shared.mediaItem, shared.season, shared.episode);
  }
</script>

<div class="wt-page">
  <div class="wt-layout">
    <div class="wt-card">
      <div class="wt-header">
        <div>
          <h1>{i18n.t.watchTogetherTitle}</h1>
          <p>{i18n.t.watchTogetherDesc}</p>
        </div>
        <button
          type="button"
          class="ghost-btn"
          onclick={() => (showRelaySettings = !showRelaySettings)}
        >
          {i18n.lang === 'ar' ? 'خادم Relay' : 'Relay Server'}
        </button>
      </div>

      {#if showRelaySettings}
        <div class="relay-box">
          <label>
            <span>
              {i18n.lang === 'ar'
                ? 'رابط خادم WebSocket Relay (اختياري للمشاهدة عبر الإنترنت):'
                : 'WebSocket Relay URL (for online rooms across devices):'}
            </span>
            <div class="relay-row">
              <input
                type="url"
                dir="ltr"
                bind:value={relayInput}
                placeholder="wss://your-relay.workers.dev"
              />
              <button type="button" class="secondary" onclick={saveRelay}>
                {i18n.lang === 'ar' ? 'حفظ' : 'Save'}
              </button>
            </div>
          </label>
          <p class="relay-hint">
            {i18n.lang === 'ar'
              ? 'بدون رابط Relay، تعمل الغرفة تلقائياً عبر BroadcastChannel للاختبار بين نافذتَين على نفس الجهاز.'
              : 'Without a relay URL, rooms automatically fall back to BroadcastChannel for same-device testing.'}
          </p>
        </div>
      {/if}

      {#if !watchParty.connected}
        <div class="actions">
          <button type="button" class="primary" onclick={handleCreateRoom}>
            {i18n.lang === 'ar' ? 'إنشاء غرفة جديدة' : i18n.t.createRoom}
          </button>
          <div class="join-box">
            <input
              type="text"
              dir="ltr"
              bind:value={joinCodeInput}
              placeholder={i18n.lang === 'ar' ? 'أدخل رمز الغرفة (مثل TBN-8K4P)' : i18n.t.roomCodePlaceholder}
              onkeydown={(e) => e.key === 'Enter' && handleJoinRoom()}
            />
            <button type="button" class="secondary" onclick={handleJoinRoom}>
              {i18n.t.joinRoom}
            </button>
          </div>
        </div>
      {:else}
        <div class="room-active">
          <div class="room-badge">
            <div class="room-code-wrap">
              <span class="muted-label">{i18n.lang === 'ar' ? 'رمز الغرفة:' : 'Room:'}</span>
              <strong class="code-pill" dir="ltr">{watchParty.roomCode}</strong>
              <span class="mode-pill" class:online={watchParty.connectionMode === 'ws'}>
                {watchParty.connectionMode === 'ws'
                  ? i18n.lang === 'ar'
                    ? 'متصل عبر الإنترنت'
                    : 'Online Relay'
                  : i18n.lang === 'ar'
                    ? 'محلي (BroadcastChannel)'
                    : 'Local Channel'}
              </span>
            </div>
            <div class="room-btns">
              <button type="button" class="secondary" onclick={() => void handleCopyCode()}>
                {copiedCode
                  ? i18n.lang === 'ar'
                    ? 'تم النسخ'
                    : 'Copied'
                  : i18n.lang === 'ar'
                    ? 'نسخ الكود'
                    : 'Copy Code'}
              </button>
              <button type="button" class="secondary" onclick={() => void handleCopyInvite()}>
                {copiedInvite
                  ? i18n.lang === 'ar'
                    ? 'تم نسخ الدعوة'
                    : 'Invite Copied'
                  : i18n.lang === 'ar'
                    ? 'نسخ رسالة دعوة'
                    : 'Copy Invite'}
              </button>
              <button type="button" class="danger-ghost" onclick={() => watchParty.leaveRoom()}>
                {i18n.lang === 'ar' ? 'مغادرة' : 'Leave'}
              </button>
            </div>
          </div>

          {#if watchParty.lastError}
            <p class="warn-note">{watchParty.lastError}</p>
          {/if}

          <!-- Control Permissions -->
          <section class="perms-box">
            <div class="perms-head">
              <h3>{i18n.lang === 'ar' ? 'صلاحيات التحكم بالفيديو' : 'Playback Controls'}</h3>
              {#if watchParty.role === 'host'}
                <div class="perms-toggle">
                  <button
                    type="button"
                    class:active={watchParty.controlMode === 'everyone'}
                    onclick={() => watchParty.setControlMode('everyone')}
                  >
                    {i18n.lang === 'ar' ? 'الجميع يتحكم' : 'Everyone'}
                  </button>
                  <button
                    type="button"
                    class:active={watchParty.controlMode === 'host_only'}
                    onclick={() => watchParty.setControlMode('host_only')}
                  >
                    {i18n.lang === 'ar' ? 'المضيف فقط' : 'Host Only'}
                  </button>
                </div>
              {:else}
                <span class="role-badge" class:host={watchParty.controlMode === 'host_only'}>
                  {watchParty.controlMode === 'host_only'
                    ? i18n.lang === 'ar'
                      ? 'التحكم للمضيف فقط'
                      : 'Host Only'
                    : i18n.lang === 'ar'
                      ? 'الجميع يتحكم'
                      : 'Everyone'}
                </span>
              {/if}
            </div>
          </section>

          <!-- Members List -->
          <section class="members-box">
            <h3>
              {i18n.lang === 'ar' ? 'الأعضاء المتصلون' : 'Connected Members'}:
              {watchParty.members.length} / {MAX_ROOM_MEMBERS}
            </h3>
            <div class="members-list">
              {#each watchParty.members as member (member.id)}
                <div class="member-row">
                  <div class="member-info">
                    <span class="status-dot" class:buffering={member.status === 'buffering'} class:watching={member.status === 'watching'}></span>
                    <strong>{member.name}</strong>
                    <span class="role-badge" class:host={member.role === 'host'}>
                      {member.role === 'host'
                        ? i18n.lang === 'ar'
                          ? 'مضيف (Host)'
                          : 'Host'
                        : i18n.lang === 'ar'
                          ? 'ضيف'
                          : 'Guest'}
                    </span>
                  </div>
                  <span class="member-status">{statusLabel(member.status)}</span>
                </div>
              {/each}
            </div>
          </section>

          <!-- Shared Media Card -->
          <section class="shared-media-box">
            <h3>{i18n.lang === 'ar' ? 'العمل النشط في الغرفة' : 'Now Sharing'}</h3>
            {#if watchParty.activeMedia}
              {@const sm = watchParty.activeMedia}
              <div class="shared-card">
                {#if sm.mediaItem.posterUrl}
                  <img src={sm.mediaItem.posterUrl} alt={sm.mediaItem.title} class="shared-poster" />
                {:else}
                  <div class="shared-poster-fallback">{sm.mediaItem.title.slice(0, 1)}</div>
                {/if}
                <div class="shared-info">
                  <strong>{sm.mediaItem.title}</strong>
                  <span class="shared-meta">
                    {sm.mediaItem.year}
                    {#if sm.mediaItem.mediaType === 'tv' && sm.season && sm.episode}
                      · S{String(sm.season).padStart(2, '0')}E{String(sm.episode).padStart(2, '0')}
                    {/if}
                  </span>
                  <span class="shared-by">
                    {i18n.lang === 'ar' ? `بواسطة ${sm.sender}` : `Shared by ${sm.sender}`}
                  </span>
                </div>
                <button type="button" class="primary" onclick={handleOpenShared}>
                  {i18n.lang === 'ar' ? 'تشغيل الفيلم المتزامن' : 'Play Synced Media'}
                </button>
              </div>
            {:else}
              <p class="shared-empty">
                {watchParty.role === 'host'
                  ? i18n.lang === 'ar'
                    ? 'افتح أي فيلم أو مسلسل واضغط «إرسال للغرفة ومشاهدة معاً».'
                    : 'Open any movie or show and click "Share to Room & Watch".'
                  : i18n.lang === 'ar'
                    ? 'بانتظار اختيار المضيف للفيلم أو الحلقة…'
                    : 'Waiting for the Host to pick a movie or episode…'}
              </p>
            {/if}
          </section>
        </div>
      {/if}
    </div>

    <aside class="chat-panel">
      <h3>{i18n.lang === 'ar' ? 'الدردشة الفورية' : 'Live Chat'}</h3>
      <div class="chat-log">
        {#if watchParty.messages.length === 0}
          <p class="empty">
            {i18n.lang === 'ar'
              ? 'أنشئ غرفة أو انضم برمز لبدء الدردشة.'
              : 'Create or join a room to start chatting.'}
          </p>
        {:else}
          {#each watchParty.messages as m (m.id)}
            <div class="chat-msg" class:system={m.system}>
              {#if m.system}
                <span class="sys-text">{m.text}</span>
              {:else}
                <div class="msg-head">
                  <strong>{m.sender}</strong>
                  <span class="msg-time">{formatMsgTime(m.ts)}</span>
                </div>
                <p class="msg-body">{m.text}</p>
              {/if}
            </div>
          {/each}
        {/if}
      </div>
      <div class="chat-input-row">
        <input
          type="text"
          bind:value={chatInput}
          disabled={!watchParty.connected}
          placeholder={i18n.lang === 'ar' ? 'اكتب رسالة...' : 'Type a message...'}
          onkeydown={(e) => e.key === 'Enter' && handleSendChat()}
        />
        <button type="button" class="primary" disabled={!watchParty.connected} onclick={handleSendChat}>
          {i18n.lang === 'ar' ? 'إرسال' : 'Send'}
        </button>
      </div>
    </aside>
  </div>
</div>

<style>
  .wt-page {
    padding: 28px;
    max-width: 1180px;
    margin: 0 auto;
  }

  .wt-layout {
    display: grid;
    grid-template-columns: 1.35fr 1fr;
    gap: 20px;
    align-items: start;
  }

  @media (max-width: 900px) {
    .wt-layout {
      grid-template-columns: 1fr;
    }
  }

  .wt-card,
  .chat-panel {
    padding: 26px;
    border-radius: 18px;
    background: var(--surface);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .wt-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  h1,
  h3 {
    margin: 0;
  }

  h3 {
    font-size: 0.98rem;
  }

  p {
    margin: 0;
    color: var(--text-muted);
    line-height: 1.55;
  }

  .relay-box {
    padding: 14px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .relay-box label {
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 0.84rem;
    font-weight: 600;
  }

  .relay-row {
    display: flex;
    gap: 8px;
  }

  .relay-hint,
  .warn-note {
    font-size: 0.8rem;
    color: var(--text-muted);
  }

  .warn-note {
    color: #fbbf24;
  }

  .actions,
  .chat-input-row,
  .room-badge,
  .room-code-wrap,
  .room-btns {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .room-active {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .room-badge {
    justify-content: space-between;
    padding: 14px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
  }

  .muted-label {
    font-size: 0.86rem;
    color: var(--text-muted);
  }

  .code-pill {
    padding: 4px 10px;
    border-radius: 8px;
    background: var(--surface);
    border: 1px solid var(--border);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: 0.06em;
  }

  .mode-pill {
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 700;
    background: rgba(255, 255, 255, 0.1);
    color: var(--text-muted);
  }

  .mode-pill.online {
    background: rgba(16, 185, 129, 0.18);
    color: #10b981;
  }

  .join-box {
    display: flex;
    gap: 8px;
    flex: 1;
    min-width: 240px;
  }

  input {
    flex: 1;
    height: 42px;
    padding: 0 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
  }

  button {
    height: 40px;
    padding: 0 16px;
    border-radius: 10px;
    border: none;
    font-weight: 700;
    cursor: pointer;
    font-size: 0.88rem;
  }

  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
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

  .ghost-btn {
    height: 36px;
    padding: 0 12px;
    background: transparent;
    color: var(--text-muted);
    border: 1px solid var(--border);
    font-size: 0.82rem;
  }

  .danger-ghost {
    background: rgba(239, 68, 68, 0.14);
    color: #fca5a5;
    border: 1px solid rgba(239, 68, 68, 0.35);
  }

  .members-box,
  .shared-media-box,
  .perms-box {
    padding: 14px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .perms-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .perms-toggle {
    display: flex;
    gap: 6px;
  }

  .perms-toggle button {
    height: 32px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text-muted);
    font-size: 0.78rem;
    font-weight: 700;
    cursor: pointer;
  }

  .perms-toggle button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .members-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .member-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 9px;
    background: var(--surface);
  }

  .member-info {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #10b981;
  }

  .status-dot.buffering {
    background: #f59e0b;
  }

  .status-dot.watching {
    background: var(--accent);
  }

  .role-badge {
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 700;
    background: var(--surface-hover);
    color: var(--text-muted);
  }

  .role-badge.host {
    background: rgba(229, 9, 20, 0.18);
    color: #f87171;
  }

  .member-status {
    font-size: 0.78rem;
    color: var(--text-muted);
  }

  .shared-card {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  .shared-poster,
  .shared-poster-fallback {
    width: 56px;
    height: 84px;
    border-radius: 8px;
    object-fit: cover;
    flex-shrink: 0;
    background: var(--surface);
    display: grid;
    place-items: center;
    font-weight: 800;
  }

  .shared-info {
    flex: 1;
    min-width: 140px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .shared-meta,
  .shared-by,
  .shared-empty {
    font-size: 0.82rem;
    color: var(--text-muted);
  }

  .chat-log {
    flex: 1;
    min-height: 260px;
    max-height: 400px;
    overflow-y: auto;
    padding: 12px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .chat-msg {
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--surface);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .chat-msg.system {
    background: transparent;
    padding: 2px 4px;
    text-align: center;
  }

  .sys-text {
    font-size: 0.78rem;
    color: var(--text-muted);
  }

  .msg-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.78rem;
  }

  .msg-time {
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .msg-body {
    font-size: 0.88rem;
    color: var(--text);
  }

  .empty {
    font-size: 0.86rem;
    text-align: center;
    margin-top: 40px;
  }
</style>
