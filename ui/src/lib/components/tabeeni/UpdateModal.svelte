<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { updater } from '../../tabeeni/updater.svelte';
</script>

{#if updater.available && !updater.dismissed}
  <div class="upd-backdrop" role="dialog" aria-modal="true" aria-label="Software Update">
    <div class="upd-card" dir={i18n.dir}>
      <div class="upd-head">
        <span class="upd-badge" class:mandatory={updater.available.mandatory}>
          {updater.available.mandatory
            ? i18n.lang === 'ar'
              ? 'تحديث إجباري'
              : 'Mandatory Update'
            : i18n.lang === 'ar'
              ? 'تحديث جديد متوفر'
              : 'Update Available'}
        </span>
        <span class="upd-ver" dir="ltr">
          v{updater.available.currentVersion} → v{updater.available.version}
        </span>
      </div>

      <h2>
        {i18n.lang === 'ar'
          ? `يتوفر إصدار جديد من تابعني (v${updater.available.version})`
          : `A new version of Tabeeni is available (v${updater.available.version})`}
      </h2>

      {#if updater.available.notes}
        <div class="upd-notes">{updater.available.notes}</div>
      {/if}

      {#if updater.status === 'downloading' || updater.status === 'installing'}
        <div class="upd-progress">
          <div class="upd-bar">
            <div class="upd-fill" style:width={`${updater.progressPct ?? 100}%`}></div>
          </div>
          <span>
            {updater.status === 'installing'
              ? i18n.lang === 'ar'
                ? 'جاري التثبيت وإعادة التشغيل...'
                : 'Installing & restarting...'
              : i18n.lang === 'ar'
                ? `جاري التحميل... ${updater.progressPct ?? 0}%`
                : `Downloading... ${updater.progressPct ?? 0}%`}
          </span>
        </div>
      {/if}

      {#if updater.errorMsg}
        <p class="upd-err">{updater.errorMsg}</p>
      {/if}

      <div class="upd-actions">
        <button
          type="button"
          class="upd-primary"
          disabled={updater.status === 'downloading' || updater.status === 'installing'}
          onclick={() => void updater.installUpdate()}
        >
          {i18n.lang === 'ar' ? 'تحديث وإعادة التشغيل الآن' : 'Update & Restart Now'}
        </button>
        {#if !updater.available.mandatory}
          <button
            type="button"
            class="upd-secondary"
            disabled={updater.status === 'downloading' || updater.status === 'installing'}
            onclick={() => updater.dismiss()}
          >
            {i18n.lang === 'ar' ? 'لاحقاً' : 'Later'}
          </button>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .upd-backdrop {
    position: fixed;
    inset: 0;
    z-index: 220;
    background: rgba(0, 0, 0, 0.78);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .upd-card {
    width: 100%;
    max-width: 480px;
    padding: 24px;
    border-radius: 18px;
    background: var(--bg-elevated);
    border: 1px solid rgba(229, 9, 20, 0.45);
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
    gap: 14px;
    color: var(--text);
  }

  .upd-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .upd-badge {
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 0.76rem;
    font-weight: 800;
  }

  .upd-badge.mandatory {
    background: var(--accent);
    color: #fff;
  }

  .upd-ver {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.82rem;
    color: var(--text-muted);
  }

  h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 800;
  }

  .upd-notes {
    max-height: 160px;
    overflow-y: auto;
    padding: 12px;
    border-radius: 10px;
    background: var(--bg);
    border: 1px solid var(--border);
    font-size: 0.84rem;
    line-height: 1.55;
    white-space: pre-wrap;
    color: var(--text-muted);
  }

  .upd-progress {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 0.82rem;
    color: var(--text-muted);
  }

  .upd-bar {
    height: 6px;
    border-radius: 999px;
    background: var(--border);
    overflow: hidden;
  }

  .upd-fill {
    height: 100%;
    background: var(--accent);
    transition: width 0.2s ease;
  }

  .upd-err {
    margin: 0;
    font-size: 0.82rem;
    color: #f87171;
  }

  .upd-actions {
    display: flex;
    gap: 10px;
    justify-content: flex-end;
  }

  .upd-primary,
  .upd-secondary {
    height: 40px;
    padding: 0 18px;
    border-radius: 10px;
    border: none;
    font-weight: 700;
    font-size: 0.88rem;
    cursor: pointer;
  }

  .upd-primary {
    background: var(--accent);
    color: #fff;
  }

  .upd-secondary {
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
  }

  button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
</style>
