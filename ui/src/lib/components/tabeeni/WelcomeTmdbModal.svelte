<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { openLink } from '../../ipc';
  import { AVATAR_PRESETS, getAvatarPreset } from '../../tabeeni/avatars';
  import { i18n } from '../../tabeeni/i18n.svelte';
  import { store } from '../../tabeeni/store.svelte';
  import { setTmdbApiKey } from '../../tabeeni/tmdb';

  interface Props {
    onSaved: () => void;
    onSkip: () => void;
  }

  let { onSaved, onSkip }: Props = $props();

  let step = $state<1 | 2 | 3>(store.profiles.length === 0 ? 1 : 2);
  let profileName = $state('');
  let selectedAvatarId = $state(AVATAR_PRESETS[0]?.id ?? 'crimson');
  let profilePin = $state('');

  let apiKey = $state('');
  let checkingKey = $state(false);
  let keyCheckMsg = $state<{ ok: boolean; text: string } | null>(null);

  const previewPreset = $derived(getAvatarPreset(selectedAvatarId));

  function nextFromProfile(): void {
    if (store.profiles.length === 0) {
      const name = profileName.trim() || (i18n.lang === 'ar' ? 'المشاهد الرئيسي' : 'Main Profile');
      store.addProfile(name, previewPreset.bg, selectedAvatarId, profilePin);
    }
    step = 2;
  }

  async function verifyTmdbKey(): Promise<void> {
    const trimmed = apiKey.trim();
    if (!trimmed) return;
    checkingKey = true;
    keyCheckMsg = null;
    try {
      const res = await fetch(
        `https://api.themoviedb.org/3/configuration?api_key=${encodeURIComponent(trimmed)}`,
      );
      if (res.ok) {
        keyCheckMsg = {
          ok: true,
          text: i18n.lang === 'ar' ? 'المفتاح صالح ويعمل بنجاح!' : 'API key is valid and working!',
        };
      } else {
        keyCheckMsg = {
          ok: false,
          text:
            i18n.lang === 'ar'
              ? `المفتاح غير صالح (HTTP ${res.status}). تأكد من نسخه كاملاً.`
              : `Invalid API key (HTTP ${res.status}). Double-check the key.`,
        };
      }
    } catch {
      keyCheckMsg = {
        ok: false,
        text:
          i18n.lang === 'ar'
            ? 'تعذّر التحقق الآن — يمكنك الحفظ والمتابعة.'
            : 'Could not verify right now — you can still save and continue.',
      };
    } finally {
      checkingKey = false;
    }
  }

  function saveKeyAndNext(): void {
    if (!apiKey.trim()) return;
    setTmdbApiKey(apiKey);
    step = 3;
  }

  function finish(): void {
    if (apiKey.trim()) {
      setTmdbApiKey(apiKey);
      onSaved();
    } else {
      onSkip();
    }
  }
</script>

<div class="welcome-backdrop" role="presentation">
  <div class="welcome-card" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
    <div class="wizard-top">
      <div class="brand-badge">
        <div class="play-mark">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M7 5.25L19 12L7 18.75V5.25Z" fill="#ffffff" />
          </svg>
        </div>
        <span>{i18n.t.appName} — {i18n.t.appSub}</span>
      </div>
      <div class="step-dots" aria-label={`Step ${step} of 3`}>
        {#each [1, 2, 3] as n (n)}
          <span class="s-dot" class:active={step === n} class:done={step > n}></span>
        {/each}
      </div>
    </div>

    {#if step === 1}
      <h2 id="welcome-title">
        {i18n.lang === 'ar' ? 'أهلاً بك في تابعني' : 'Welcome to Tabeeni'}
      </h2>
      <p class="desc">
        {i18n.lang === 'ar'
          ? 'أنشئ بروفايلك الأول لحفظ مفضلتك وسجل مشاهدتك بشكل منفصل لكل شخص.'
          : 'Create your first profile so favorites and watch history stay isolated per person.'}
      </p>

      <div class="preview-strip">
        <div class="preview-avatar" style:background={previewPreset.bg}>
          <svg viewBox="0 0 64 64" width="46" height="46" aria-hidden="true">
            <circle cx="22" cy="26" r="4" fill={previewPreset.accent} />
            <circle cx="42" cy="26" r="4" fill={previewPreset.accent} />
            <path d="M20 40 Q32 50 44 40" fill="none" stroke={previewPreset.accent} stroke-width="3.5" stroke-linecap="round" />
          </svg>
        </div>
        <div>
          <span class="preview-kicker">{i18n.lang === 'ar' ? 'معاينة حيّة' : 'Live Preview'}</span>
          <strong class="preview-name">
            {profileName.trim() || (i18n.lang === 'ar' ? 'المشاهد الرئيسي' : 'Main Profile')}
          </strong>
        </div>
      </div>

      <div class="avatar-grid">
        {#each AVATAR_PRESETS as av (av.id)}
          <button
            type="button"
            class="av-btn"
            class:selected={selectedAvatarId === av.id}
            style:background={av.bg}
            aria-label={av.label}
            title={av.label}
            onclick={() => (selectedAvatarId = av.id)}
          >
            <svg viewBox="0 0 64 64" width="34" height="34" aria-hidden="true">
              <circle cx="22" cy="26" r="4" fill={av.accent} />
              <circle cx="42" cy="26" r="4" fill={av.accent} />
              <path d="M20 40 Q32 50 44 40" fill="none" stroke={av.accent} stroke-width="3.5" stroke-linecap="round" />
            </svg>
          </button>
        {/each}
      </div>

      <input
        type="text"
        bind:value={profileName}
        placeholder={i18n.t.profileNamePlaceholder}
        onkeydown={(e) => e.key === 'Enter' && nextFromProfile()}
      />
      <input
        type="password"
        inputmode="numeric"
        maxlength="8"
        bind:value={profilePin}
        placeholder={i18n.lang === 'ar' ? 'أدخل رمز PIN من 4 أرقام (اختياري)' : 'Optional 4-digit PIN (••••)'}
        onkeydown={(e) => e.key === 'Enter' && nextFromProfile()}
      />

      <div class="actions">
        <button type="button" class="primary" onclick={nextFromProfile}>
          {i18n.lang === 'ar' ? 'التالي' : 'Next'}
        </button>
      </div>
    {:else if step === 2}
      <h2 id="welcome-title">
        {i18n.lang === 'ar' ? 'ربط مفتاح TMDB API المجاني' : 'Connect Free TMDB API Key'}
      </h2>
      <p class="desc">
        {i18n.lang === 'ar'
          ? 'يمنحك مفتاح TMDB المجاني عرض البوسترات والتقييمات والحلقات والتوصيات الحية. افتح صفحة TMDB، أنشئ حساباً مجانياً وانسخ API Key (v3).'
          : 'A free TMDB key unlocks live posters, ratings, episodes, and recommendations. Open TMDB, sign up for free, and copy your API Key (v3).'}
      </p>

      <button
        type="button"
        class="guide-link-btn"
        onclick={() => void openLink('https://www.themoviedb.org/settings/api')}
      >
        {i18n.lang === 'ar'
          ? 'فتح صفحة مفتاح TMDB في المتصفح ↗'
          : 'Open TMDB API Settings in Browser ↗'}
      </button>

      <div class="key-row">
        <input
          type="password"
          dir="ltr"
          bind:value={apiKey}
          placeholder={i18n.t.tmdbPlaceholder}
          onkeydown={(e) => e.key === 'Enter' && saveKeyAndNext()}
        />
        <button
          type="button"
          class="secondary"
          disabled={!apiKey.trim() || checkingKey}
          onclick={() => void verifyTmdbKey()}
        >
          {checkingKey
            ? '...'
            : i18n.lang === 'ar'
              ? 'تحقق من المفتاح'
              : 'Verify Key'}
        </button>
      </div>

      {#if keyCheckMsg}
        <p class="check-note" class:ok={keyCheckMsg.ok} class:bad={!keyCheckMsg.ok}>
          {keyCheckMsg.text}
        </p>
      {/if}

      <div class="actions">
        <button type="button" class="primary" disabled={!apiKey.trim()} onclick={saveKeyAndNext}>
          {i18n.lang === 'ar' ? 'حفظ والمتابعة' : 'Save & Continue'}
        </button>
        <button type="button" class="secondary" onclick={() => (step = 3)}>
          {i18n.lang === 'ar' ? 'تخطي الآن' : 'Skip Now'}
        </button>
      </div>
    {:else}
      <h2 id="welcome-title">
        {i18n.lang === 'ar' ? 'كل شيء جاهز للمشاهدة!' : 'You Are All Set!'}
      </h2>
      <p class="desc">
        {i18n.lang === 'ar'
          ? 'تم تفعيل محرك Emberglow وأهم إضافات Stremio والترجمة تلقائياً.'
          : 'Emberglow and essential Stremio streaming/subtitle addons are pre-enabled.'}
      </p>

      <div class="features-grid">
        <div class="feat-card">
          <strong>{i18n.lang === 'ar' ? 'المشاهدة معاً' : 'Watch Together'}</strong>
          <span>
            {i18n.lang === 'ar'
              ? 'أنشئ غرفة حتى 10 أعضاء مع تشغيل تلقائي ودردشة فورية ومزامنة كاملة.'
              : 'Create rooms up to 10 members with auto-launch, chat, and full sync.'}
          </span>
        </div>
        <div class="feat-card">
          <strong>{i18n.lang === 'ar' ? 'الترجمة العربية الذكية' : 'Smart Arabic Subs'}</strong>
          <span>
            {i18n.lang === 'ar'
              ? 'جلب تلقائي لأفضل ترجمة عربية مطابقة مع فلترة اللغات الأخرى ودعم Windows-1256.'
              : 'Auto-selects best matching Arabic subtitle with smart filtering & encoding.'}
          </span>
        </div>
        <div class="feat-card">
          <strong>{i18n.lang === 'ar' ? 'بحث فوري (Ctrl + K)' : 'Instant Search (Ctrl + K)'}</strong>
          <span>
            {i18n.lang === 'ar'
              ? 'ابحث في الأفلام والمسلسلات والأنمي والممثلين من أي صفحة.'
              : 'Search movies, TV shows, anime, and actors from anywhere.'}
          </span>
        </div>
      </div>

      <div class="actions">
        <button type="button" class="primary" onclick={finish}>
          {i18n.lang === 'ar' ? 'ابدأ المشاهدة الآن' : 'Start Watching Now'}
        </button>
      </div>
    {/if}
  </div>
</div>

<style>
  .welcome-backdrop {
    position: fixed;
    inset: 0;
    z-index: 120;
    background: rgba(0, 0, 0, 0.88);
    backdrop-filter: blur(12px);
    display: grid;
    place-items: center;
    padding: 24px;
  }

  .welcome-card {
    width: 100%;
    max-width: 540px;
    padding: 30px;
    border-radius: 22px;
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
    display: flex;
    flex-direction: column;
    gap: 15px;
  }

  .wizard-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .brand-badge {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-weight: 800;
    font-size: 0.92rem;
  }

  .play-mark {
    width: 32px;
    height: 32px;
    border-radius: 9px;
    background: linear-gradient(135deg, #e50914 0%, #99060e 100%);
    display: grid;
    place-items: center;
  }

  .step-dots {
    display: flex;
    gap: 6px;
  }

  .s-dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.2);
    transition: width 0.2s ease, background 0.2s ease;
  }

  .s-dot.active {
    width: 22px;
    background: var(--accent);
  }

  .s-dot.done {
    background: #10b981;
  }

  h2 {
    margin: 0;
    font-size: 1.5rem;
    font-weight: 800;
  }

  .desc {
    margin: 0;
    color: var(--text-muted);
    font-size: 0.92rem;
    line-height: 1.55;
  }

  .preview-strip {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
  }

  .preview-avatar {
    width: 56px;
    height: 56px;
    border-radius: 13px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .preview-kicker {
    display: block;
    font-size: 0.72rem;
    color: var(--text-muted);
  }

  .preview-name {
    font-size: 1rem;
  }

  .avatar-grid {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 8px;
  }

  .av-btn {
    aspect-ratio: 1;
    border-radius: 11px;
    border: 2px solid transparent;
    display: grid;
    place-items: center;
    cursor: pointer;
    transition: transform 0.15s ease, border-color 0.15s ease;
  }

  .av-btn:hover {
    transform: translateY(-2px);
  }

  .av-btn.selected {
    border-color: #ffffff;
    transform: scale(1.06);
  }

  .guide-link-btn {
    height: 40px;
    border-radius: 10px;
    border: 1px solid rgba(229, 9, 20, 0.45);
    background: rgba(229, 9, 20, 0.12);
    color: #fca5a5;
    font-weight: 700;
    cursor: pointer;
  }

  .key-row {
    display: flex;
    gap: 8px;
  }

  .key-row input {
    flex: 1;
  }

  input {
    height: 44px;
    padding: 0 14px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text);
    font-size: 0.92rem;
  }

  .check-note {
    margin: 0;
    font-size: 0.84rem;
    font-weight: 600;
    padding: 8px 12px;
    border-radius: 9px;
  }

  .check-note.ok {
    background: rgba(16, 185, 129, 0.14);
    color: #34d399;
  }

  .check-note.bad {
    background: rgba(239, 68, 68, 0.14);
    color: #fca5a5;
  }

  .features-grid {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .feat-card {
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .feat-card strong {
    font-size: 0.94rem;
  }

  .feat-card span {
    font-size: 0.83rem;
    color: var(--text-muted);
    line-height: 1.45;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 4px;
  }

  .primary,
  .secondary {
    height: 42px;
    padding: 0 20px;
    border-radius: 10px;
    border: none;
    font-weight: 700;
    cursor: pointer;
  }

  .primary {
    flex: 1;
    background: var(--accent);
    color: #fff;
  }

  .primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .secondary {
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
  }
</style>
