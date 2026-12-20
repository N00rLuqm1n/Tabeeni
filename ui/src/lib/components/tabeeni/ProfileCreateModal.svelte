<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { AVATAR_PRESETS } from '../../tabeeni/avatars';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { store } from '../../tabeeni/store.svelte';

  interface Props {
    onCreated: () => void;
  }

  let { onCreated }: Props = $props();

  let name = $state('');
  let selectedAvatarId = $state(AVATAR_PRESETS[0]?.id ?? 'crimson');
  let pin = $state('');

  function submit(): void {
    if (!name.trim()) return;
    const preset = AVATAR_PRESETS.find((a) => a.id === selectedAvatarId) ?? AVATAR_PRESETS[0];
    store.addProfile(name, preset?.bg ?? '#e50914', selectedAvatarId, pin);
    onCreated();
  }
</script>

<div class="welcome-backdrop" role="presentation">
  <div class="welcome-card" role="dialog" aria-modal="true" aria-labelledby="profile-setup-title">
    <h2 id="profile-setup-title">
      {i18n.lang === 'ar' ? 'إنشاء بروفايلك الأول' : 'Create Your First Profile'}
    </h2>
    <p class="desc">
      {i18n.lang === 'ar'
        ? 'اختر اسماً وأفاتار خاصاً بك (ويمكنك إضافة رمز PIN اختياري لحماية البروفايل).'
        : 'Pick a name and avatar (plus an optional PIN to lock your profile).'}
    </p>

    <div class="avatar-grid">
      {#each AVATAR_PRESETS as av (av.id)}
        <button
          type="button"
          class="av-btn"
          class:selected={selectedAvatarId === av.id}
          style:background={av.bg}
          onclick={() => (selectedAvatarId = av.id)}
          aria-label={av.label}
        >
          <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
            <circle cx="22" cy="26" r="4" fill={av.accent} />
            <circle cx="42" cy="26" r="4" fill={av.accent} />
            <path d="M20 40 Q32 50 44 40" fill="none" stroke={av.accent} stroke-width="3.5" stroke-linecap="round" />
          </svg>
        </button>
      {/each}
    </div>

    <input
      type="text"
      bind:value={name}
      placeholder={i18n.t.profileNamePlaceholder}
      onkeydown={(e) => e.key === 'Enter' && submit()}
    />

    <input
      type="password"
      inputmode="numeric"
      maxlength="8"
      bind:value={pin}
      placeholder={i18n.lang === 'ar' ? 'أدخل رمز PIN من 4 أرقام (اختياري)' : 'Optional 4-digit PIN (••••)'}
      onkeydown={(e) => e.key === 'Enter' && submit()}
    />

    <button type="button" class="primary" disabled={!name.trim()} onclick={submit}>
      {i18n.lang === 'ar' ? 'إنشاء وبدء المشاهدة' : 'Create & Start Watching'}
    </button>
  </div>
</div>

<style>
  .welcome-backdrop {
    position: fixed;
    inset: 0;
    z-index: 125;
    background: rgba(0, 0, 0, 0.88);
    backdrop-filter: blur(12px);
    display: grid;
    place-items: center;
    padding: 24px;
  }

  .welcome-card {
    width: 100%;
    max-width: 520px;
    padding: 30px;
    border-radius: 20px;
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  h2 {
    margin: 0;
    font-size: 1.55rem;
    font-weight: 800;
  }

  .desc {
    margin: 0;
    color: var(--text-muted);
    font-size: 0.92rem;
  }

  .avatar-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;
  }

  .av-btn {
    aspect-ratio: 1;
    border-radius: 14px;
    border: 3px solid transparent;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .av-btn.selected {
    border-color: #ffffff;
    transform: scale(1.06);
  }

  input {
    height: 44px;
    padding: 0 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    font-size: 0.94rem;
  }

  .primary {
    height: 44px;
    border-radius: 10px;
    border: none;
    background: var(--accent);
    color: #fff;
    font-weight: 700;
    font-size: 0.96rem;
    cursor: pointer;
  }

  .primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>
