<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { i18n } from '../../tabeeni/i18n.svelte';
</script>

<div class="live-page">
  <div class="coming-card">
    <div class="pulse-dot"></div>
    <h1>{i18n.t.liveTvTitle}</h1>
    <p>
      {i18n.lang === 'ar'
        ? 'قريباً — سيتم تطوير البث المباشر في التحديث القادم'
        : 'Coming Soon — Live TV streaming will be introduced in the next update'}
    </p>
  </div>
</div>

<style>
  .live-page {
    min-height: 100%;
    padding: 32px;
    display: grid;
    place-items: center;
  }

  .coming-card {
    max-width: 520px;
    width: 100%;
    padding: 48px 32px;
    border-radius: 20px;
    background: var(--surface);
    border: 1px solid var(--border);
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }

  .pulse-dot {
    width: 14px;
    height: 14px;
    border-radius: 999px;
    background: var(--accent);
    box-shadow: 0 0 18px var(--accent);
  }

  h1 {
    margin: 0;
    font-size: 1.75rem;
  }

  p {
    margin: 0;
    color: var(--text-muted);
    font-size: 1rem;
  }
</style>
