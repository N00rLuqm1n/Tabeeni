<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { listen } from '@tauri-apps/api/event';
  import { onDestroy, onMount } from 'svelte';
  import {
    dismissCustomToast,
    getToastPayload,
    openToastMedia,
    type CustomToastPayload,
  } from '../../ipc';

  let payload = $state<CustomToastPayload | null>(null);
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let hovered = false;
  let remainingMs = 8000;
  let timerStartedAt = 0;

  function scheduleAutoClose(ms = 8000): void {
    clearTimeout(closeTimer);
    remainingMs = ms;
    if (hovered) return;
    timerStartedAt = Date.now();
    closeTimer = setTimeout(() => {
      void dismissCustomToast().catch(() => undefined);
    }, ms);
  }

  function handleMouseEnter(): void {
    hovered = true;
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = undefined;
      remainingMs = Math.max(1500, remainingMs - (Date.now() - timerStartedAt));
    }
  }

  function handleMouseLeave(): void {
    hovered = false;
    scheduleAutoClose(remainingMs);
  }

  onMount(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';

    void getToastPayload()
      .then((p) => {
        if (p) {
          payload = p;
          scheduleAutoClose(p.durationMs ?? 8000);
        }
      })
      .catch(() => undefined);

    let unlisten: (() => void) | undefined;
    void listen<CustomToastPayload>('tabeeni-toast-updated', (ev) => {
      payload = ev.payload;
      scheduleAutoClose(ev.payload.durationMs ?? 8000);
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => undefined);

    return () => {
      unlisten?.();
    };
  });

  onDestroy(() => {
    clearTimeout(closeTimer);
  });

  function handleOpen(): void {
    void openToastMedia(payload?.mediaId, payload?.mediaType).catch(() => undefined);
  }

  function handleDismiss(): void {
    void dismissCustomToast().catch(() => undefined);
  }
</script>

<div class="toast-viewport" dir="rtl">
  {#if payload}
    <div
      class="toast-card"
      role="alert"
      onmouseenter={handleMouseEnter}
      onmouseleave={handleMouseLeave}
    >
      {#if payload.posterUrl}
        <img src={payload.posterUrl} alt={payload.title} class="toast-poster" />
      {:else}
        <div class="toast-poster-fallback" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
            <path d="M7 5.25L19 12L7 18.75V5.25Z" />
          </svg>
        </div>
      {/if}

      <div class="toast-content">
        <div class="toast-head">
          <span class="brand-kicker">تابعني</span>
          <button type="button" class="close-btn" onclick={handleDismiss} aria-label="Close">×</button>
        </div>
        <strong class="toast-title">{payload.title}</strong>
        <span class="toast-reason">{payload.reason}</span>
        {#if payload.mediaId && payload.mediaType}
          <button type="button" class="open-btn" onclick={handleOpen}>فتح الآن</button>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .toast-viewport {
    width: 100vw;
    height: 100vh;
    padding: 6px;
    background: transparent;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .toast-card {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 14px;
    background: rgba(14, 14, 18, 0.96);
    border: 1px solid rgba(229, 9, 20, 0.45);
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.72);
    color: #ffffff;
    font-family: 'Segoe UI', system-ui, sans-serif;
  }

  .toast-poster,
  .toast-poster-fallback {
    width: 62px;
    height: 92px;
    border-radius: 9px;
    flex-shrink: 0;
    object-fit: cover;
    background: linear-gradient(135deg, #e50914, #6e040a);
    display: grid;
    place-items: center;
    color: #fff;
  }

  .toast-content {
    flex: 1;
    min-width: 0;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 3px;
  }

  .toast-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .brand-kicker {
    font-size: 0.72rem;
    font-weight: 800;
    color: #f87171;
  }

  .close-btn {
    border: none;
    background: transparent;
    color: rgba(255, 255, 255, 0.65);
    font-size: 1.15rem;
    line-height: 1;
    cursor: pointer;
    padding: 0 4px;
  }

  .close-btn:hover {
    color: #fff;
  }

  .toast-title {
    font-size: 0.92rem;
    font-weight: 800;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .toast-reason {
    font-size: 0.76rem;
    color: rgba(255, 255, 255, 0.76);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .open-btn {
    margin-top: 4px;
    align-self: flex-start;
    height: 26px;
    padding: 0 12px;
    border-radius: 7px;
    border: none;
    background: #e50914;
    color: #fff;
    font-size: 0.75rem;
    font-weight: 700;
    cursor: pointer;
  }

  .open-btn:hover {
    filter: brightness(1.1);
  }
</style>
