<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { AVATAR_PRESETS, getAvatarPreset } from '../../tabeeni/avatars';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { store, type Profile } from '../../tabeeni/store.svelte';

  interface Props {
    onUnlocked?: () => void;
  }

  let { onUnlocked }: Props = $props();

  let adding = $state(false);
  let newName = $state('');
  let newAvatarId = $state(AVATAR_PRESETS[0]?.id ?? 'crimson');
  let newPin = $state('');

  let pinPromptProfile = $state<Profile | null>(null);
  let pinInput = $state('');
  let pinErr = $state(false);

  function selectProfile(p: Profile): void {
    if (p.pin) {
      pinPromptProfile = p;
      pinInput = '';
      pinErr = false;
      return;
    }
    store.setActiveProfile(p.id);
    onUnlocked?.();
  }

  function verifyPin(): void {
    if (!pinPromptProfile) return;
    if (pinInput.trim() === pinPromptProfile.pin) {
      store.setActiveProfile(pinPromptProfile.id);
      pinPromptProfile = null;
      pinInput = '';
      pinErr = false;
      onUnlocked?.();
    } else {
      pinErr = true;
    }
  }

  function saveNew(): void {
    if (!newName.trim()) return;
    const preset = getAvatarPreset(newAvatarId);
    store.addProfile(newName, preset.bg, newAvatarId, newPin);
    newName = '';
    newPin = '';
    adding = false;
    onUnlocked?.();
  }
</script>

<div class="profiles-page">
  <div class="center-box">
    <h1>{i18n.t.profilesTitle}</h1>
    <p>{i18n.t.profilesSubtitle}</p>

    <div class="profiles-grid">
      {#each store.profiles as profile (profile.id)}
        {@const preset = getAvatarPreset(profile.avatarId)}
        <div class="profile-card" class:active={profile.id === store.activeProfileId}>
          <button
            type="button"
            class="avatar-btn"
            style:background={preset.bg}
            onclick={() => selectProfile(profile)}
          >
            <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
              <circle cx="22" cy="26" r="4" fill={preset.accent} />
              <circle cx="42" cy="26" r="4" fill={preset.accent} />
              <path d="M20 40 Q32 50 44 40" fill="none" stroke={preset.accent} stroke-width="3.5" stroke-linecap="round" />
            </svg>
            {#if profile.pin}
              <span class="lock-badge">🔒</span>
            {/if}
          </button>
          <span class="pname">{profile.name}</span>
          {#if profile.id === store.activeProfileId}
            <span class="active-tag">{i18n.t.activeProfile}</span>
          {/if}
          <button type="button" class="del-btn" onclick={() => store.deleteProfile(profile.id)}>
            {i18n.t.deleteProfile}
          </button>
        </div>
      {/each}

      {#if !adding}
        <button type="button" class="add-card" onclick={() => (adding = true)}>
          <span class="plus">+</span>
          <span>{i18n.t.addProfile}</span>
        </button>
      {/if}
    </div>

    {#if pinPromptProfile}
      <div class="add-form">
        <strong>
          {i18n.lang === 'ar'
            ? `أدخل رمز PIN للبروفايل "${pinPromptProfile.name}"`
            : `Enter PIN for "${pinPromptProfile.name}"`}
        </strong>
        <input
          type="password"
          inputmode="numeric"
          bind:value={pinInput}
          placeholder="PIN"
          onkeydown={(e) => e.key === 'Enter' && verifyPin()}
        />
        {#if pinErr}
          <span class="err">{i18n.lang === 'ar' ? 'رمز غير صحيح' : 'Incorrect PIN'}</span>
        {/if}
        <div class="form-btns">
          <button type="button" class="save" onclick={verifyPin}>
            {i18n.lang === 'ar' ? 'دخول' : 'Unlock'}
          </button>
          <button type="button" class="cancel" onclick={() => (pinPromptProfile = null)}>
            {i18n.t.cancel}
          </button>
        </div>
      </div>
    {/if}

    {#if adding}
      {@const previewPreset = getAvatarPreset(newAvatarId)}
      <div class="add-form">
        <div class="live-preview">
          <div class="preview-avatar" style:background={previewPreset.bg}>
            <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
              <circle cx="22" cy="26" r="4" fill={previewPreset.accent} />
              <circle cx="42" cy="26" r="4" fill={previewPreset.accent} />
              <path d="M20 40 Q32 50 44 40" fill="none" stroke={previewPreset.accent} stroke-width="3.5" stroke-linecap="round" />
            </svg>
            {#if newPin.trim()}
              <span class="lock-badge">PIN</span>
            {/if}
          </div>
          <div class="preview-meta">
            <span class="preview-kicker">
              {i18n.lang === 'ar' ? 'معاينة حيّة' : 'Live Preview'}
            </span>
            <strong>{newName.trim() || (i18n.lang === 'ar' ? 'بروفايل جديد' : 'New Profile')}</strong>
          </div>
        </div>
        <input
          type="text"
          bind:value={newName}
          placeholder={i18n.t.profileNamePlaceholder}
        />
        <input
          type="password"
          inputmode="numeric"
          maxlength="8"
          bind:value={newPin}
          placeholder={i18n.lang === 'ar' ? 'أدخل رمز PIN من 4 أرقام (اختياري)' : 'Optional 4-digit PIN (••••)'}
        />
        <div class="color-picks">
          {#each AVATAR_PRESETS as av (av.id)}
            <button
              type="button"
              class="swatch"
              class:selected={newAvatarId === av.id}
              style:background={av.bg}
              aria-label={av.label}
              onclick={() => (newAvatarId = av.id)}
            ></button>
          {/each}
        </div>
        <div class="form-btns">
          <button type="button" class="save" onclick={saveNew}>{i18n.t.saveProfile}</button>
          <button type="button" class="cancel" onclick={() => (adding = false)}>{i18n.t.cancel}</button>
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .profiles-page {
    min-height: 100%;
    padding: 48px 28px;
    display: grid;
    place-items: center;
  }

  .center-box {
    max-width: 780px;
    width: 100%;
    text-align: center;
  }

  h1 {
    margin: 0 0 8px;
    font-size: 2rem;
  }

  p {
    margin: 0 0 32px;
    color: var(--text-muted);
  }

  .profiles-grid {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 24px;
  }

  .profile-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: 132px;
  }

  .avatar-btn {
    position: relative;
    width: 108px;
    height: 108px;
    border-radius: 18px;
    border: 3px solid transparent;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .lock-badge {
    position: absolute;
    bottom: 6px;
    right: 6px;
    font-size: 0.9rem;
  }

  .profile-card.active .avatar-btn,
  .avatar-btn:hover {
    transform: scale(1.05);
    border-color: var(--text);
  }

  .pname {
    font-weight: 600;
  }

  .active-tag {
    font-size: 0.75rem;
    padding: 2px 10px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 700;
  }

  .del-btn {
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-size: 0.78rem;
    cursor: pointer;
  }

  .add-card {
    width: 108px;
    height: 108px;
    border-radius: 18px;
    border: 2px dashed var(--border);
    background: var(--surface);
    color: var(--text-muted);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    cursor: pointer;
  }

  .plus {
    font-size: 2rem;
    line-height: 1;
  }

  .add-form {
    margin: 28px auto 0;
    max-width: 360px;
    padding: 20px;
    border-radius: 14px;
    background: var(--surface);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .live-preview {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
    text-align: start;
  }

  .preview-avatar {
    position: relative;
    width: 68px;
    height: 68px;
    border-radius: 14px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
    transition: background 0.2s ease;
  }

  .preview-meta {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .preview-kicker {
    font-size: 0.72rem;
    color: var(--text-muted);
    font-weight: 600;
  }

  .preview-meta strong {
    font-size: 1rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .add-form input {
    height: 40px;
    padding: 0 12px;
    border-radius: 8px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
  }

  .color-picks {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .swatch {
    width: 28px;
    height: 28px;
    border-radius: 8px;
    border: 2px solid transparent;
    cursor: pointer;
  }

  .swatch.selected {
    border-color: var(--text);
    transform: scale(1.15);
  }

  .err {
    color: #f87171;
    font-size: 0.84rem;
  }

  .form-btns {
    display: flex;
    gap: 10px;
    justify-content: center;
  }

  .form-btns button {
    padding: 8px 18px;
    border-radius: 8px;
    border: none;
    cursor: pointer;
    font-weight: 600;
  }

  .save {
    background: var(--accent);
    color: #fff;
  }

  .cancel {
    background: var(--surface-hover);
    color: var(--text);
  }
</style>
