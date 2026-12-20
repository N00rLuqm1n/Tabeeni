<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import { i18n } from '../../tabeeni/i18n.svelte';
  import type { MediaItem } from '../../tabeeni/store.svelte';
  import { fetchPersonDetails, type PersonDetails } from '../../tabeeni/tmdb';
  import PosterCard from './PosterCard.svelte';

  interface Props {
    personId: number;
    personName?: string;
    onClose: () => void;
    onSelectMedia: (item: MediaItem) => void;
  }

  let { personId, personName = '', onClose, onSelectMedia }: Props = $props();

  let person = $state<PersonDetails | null>(null);
  let loading = $state(true);
  let filter = $state<'all' | 'movie' | 'tv'>('all');

  $effect(() => {
    const id = personId;
    const lang = i18n.lang;
    loading = true;
    person = null;
    fetchPersonDetails(id, lang)
      .then((res) => {
        person = res;
      })
      .finally(() => {
        loading = false;
      });
  });

  function computeAge(birthday: string | null, deathday: string | null): number | null {
    if (!birthday) return null;
    const birth = new Date(birthday);
    if (Number.isNaN(birth.getTime())) return null;
    const end = deathday ? new Date(deathday) : new Date();
    let age = end.getFullYear() - birth.getFullYear();
    const m = end.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && end.getDate() < birth.getDate())) {
      age -= 1;
    }
    return age >= 0 ? age : null;
  }

  const age = $derived(person ? computeAge(person.birthday, person.deathday) : null);
  const filteredCredits = $derived(
    person
      ? person.credits.filter((c) => filter === 'all' || c.mediaType === filter)
      : [],
  );
</script>

<div class="person-backdrop" onclick={onClose} role="presentation">
  <div
    class="person-modal"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.key === 'Escape' && onClose()}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
  >
    <button type="button" class="close-btn" onclick={onClose} aria-label={i18n.t.close}>✕</button>

    {#if loading}
      <div class="loading-box">
        <p>{i18n.lang === 'ar' ? 'جاري تحميل بيانات الممثل...' : 'Loading actor profile...'}</p>
      </div>
    {:else if !person}
      <div class="loading-box">
        <h2>{personName || (i18n.lang === 'ar' ? 'ممثل' : 'Actor')}</h2>
        <p>{i18n.lang === 'ar' ? 'تعذّر جلب بيانات هذا الممثل حالياً.' : 'Could not load actor details right now.'}</p>
      </div>
    {:else}
      <div class="person-header">
        {#if person.profileUrl}
          <img src={person.profileUrl} alt={person.name} class="person-photo" />
        {:else}
          <div class="person-photo-fallback">{person.name.slice(0, 1)}</div>
        {/if}

        <div class="person-meta">
          <h2>{person.name}</h2>
          <div class="meta-pills">
            {#if age !== null}
              <span>
                {i18n.lang === 'ar' ? `${age} سنة` : `${age} yrs`}
                {person.deathday ? (i18n.lang === 'ar' ? ' (متوفى)' : ' (deceased)') : ''}
              </span>
            {/if}
            {#if person.placeOfBirth}
              <span>{person.placeOfBirth}</span>
            {/if}
            {#if person.knownFor}
              <span>{person.knownFor}</span>
            {/if}
          </div>
          {#if person.biography}
            <p class="bio">{person.biography}</p>
          {:else}
            <p class="bio muted">
              {i18n.lang === 'ar' ? 'لا توجد نبذة متاحة لهذا الممثل.' : 'No biography available.'}
            </p>
          {/if}
        </div>
      </div>

      <section class="filmography">
        <div class="film-head">
          <h3>
            {i18n.lang === 'ar' ? 'الأعمال الفنية' : 'Filmography'}
            ({filteredCredits.length})
          </h3>
          <div class="filter-pills">
            <button type="button" class:active={filter === 'all'} onclick={() => (filter = 'all')}>
              {i18n.lang === 'ar' ? 'الكل' : 'All'}
            </button>
            <button type="button" class:active={filter === 'movie'} onclick={() => (filter = 'movie')}>
              {i18n.lang === 'ar' ? 'أفلام' : 'Movies'}
            </button>
            <button type="button" class:active={filter === 'tv'} onclick={() => (filter = 'tv')}>
              {i18n.lang === 'ar' ? 'مسلسلات' : 'TV Shows'}
            </button>
          </div>
        </div>

        <div class="credits-grid">
          {#each filteredCredits.slice(0, 40) as c (`${c.mediaType}-${c.id}`)}
            <PosterCard
              item={c}
              onSelect={(m) => onSelectMedia(m)}
              onPlay={(m) => onSelectMedia(m)}
            />
          {/each}
        </div>
      </section>
    {/if}
  </div>
</div>

<style>
  .person-backdrop {
    position: fixed;
    inset: 0;
    z-index: 130;
    background: rgba(0, 0, 0, 0.84);
    backdrop-filter: blur(8px);
    display: grid;
    place-items: center;
    padding: 20px;
  }

  .person-modal {
    position: relative;
    width: 100%;
    max-width: 900px;
    max-height: 90vh;
    overflow-y: auto;
    border-radius: 18px;
    background: var(--bg-elevated);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    padding: 26px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }

  .close-btn {
    position: absolute;
    top: 14px;
    inset-inline-end: 14px;
    width: 34px;
    height: 34px;
    border-radius: 999px;
    border: none;
    background: rgba(0, 0, 0, 0.7);
    color: #fff;
    cursor: pointer;
  }

  .loading-box {
    padding: 40px 20px;
    text-align: center;
    color: var(--text-muted);
  }

  .person-header {
    display: flex;
    gap: 22px;
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .person-photo,
  .person-photo-fallback {
    width: 150px;
    height: 220px;
    border-radius: 14px;
    object-fit: cover;
    flex-shrink: 0;
    background: var(--surface);
    display: grid;
    place-items: center;
    font-size: 2.5rem;
    font-weight: 800;
    border: 1px solid var(--border);
  }

  .person-meta {
    flex: 1;
    min-width: 240px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .person-meta h2 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 800;
  }

  .meta-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .meta-pills span {
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--surface);
    border: 1px solid var(--border);
    font-size: 0.8rem;
    color: var(--text-muted);
  }

  .bio {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.65;
    color: var(--text);
    max-height: 140px;
    overflow-y: auto;
  }

  .bio.muted {
    color: var(--text-muted);
  }

  .filmography {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .film-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
  }

  .film-head h3 {
    margin: 0;
    font-size: 1.1rem;
  }

  .filter-pills {
    display: flex;
    gap: 6px;
  }

  .filter-pills button {
    padding: 6px 14px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--bg);
    color: var(--text-muted);
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
  }

  .filter-pills button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .credits-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
    gap: 16px;
    align-items: start;
  }
</style>
