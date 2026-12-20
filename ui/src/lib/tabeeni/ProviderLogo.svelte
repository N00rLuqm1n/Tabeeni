<!-- SPDX-License-Identifier: MIT OR Apache-2.0 -->
<script lang="ts">
  import type { ProviderId } from './providers';

  interface Props {
    id: ProviderId;
  }

  let { id }: Props = $props();
</script>

<div class="logo-box" aria-label={id}>
  {#if id === 'netflix'}
    <!-- Iconic Netflix N Ribbon + Wordmark -->
    <svg viewBox="0 0 180 54" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Netflix">
      <g transform="translate(26, 9)">
        <rect x="0" y="0" width="7" height="36" fill="#B20710" />
        <rect x="15" y="0" width="7" height="36" fill="#B20710" />
        <polygon points="0,0 7,0 22,36 15,36" fill="#E50914" />
      </g>
      <text
        x="105"
        y="35"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Arial Black, Impact, sans-serif"
        font-size="22"
        font-weight="900"
        letter-spacing="1.8">NETFLIX</text
      >
    </svg>
  {:else if id === 'disney'}
    <svg viewBox="0 0 180 56" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Disney+">
      <path
        d="M26 17 C64 2, 118 2, 145 18"
        fill="none"
        stroke="#38BDF8"
        stroke-width="2.6"
        stroke-linecap="round"
      />
      <text
        x="80"
        y="40"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Georgia, serif"
        font-size="25"
        font-weight="700"
        letter-spacing="0.5">Disney</text
      >
      <path d="M137 23 V37 M130 30 H144" stroke="#38BDF8" stroke-width="3.2" stroke-linecap="round" />
    </svg>
  {:else if id === 'marvel'}
    <svg viewBox="0 0 180 52" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Marvel">
      <rect x="20" y="7" width="140" height="38" rx="4" fill="#ED1D24" />
      <text
        x="90"
        y="35"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Impact, Arial Black, sans-serif"
        font-size="27"
        font-weight="900"
        letter-spacing="2">MARVEL</text
      >
    </svg>
  {:else if id === 'prime'}
    <svg viewBox="0 0 190 56" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Prime Video">
      <text
        x="95"
        y="28"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Segoe UI, Arial, sans-serif"
        font-size="21"
        font-weight="700"
        letter-spacing="0.5">prime video</text
      >
      <path
        d="M46 37 Q95 51 144 37"
        fill="none"
        stroke="#00A8E1"
        stroke-width="3"
        stroke-linecap="round"
      />
      <path d="M137 33 L146 37 L139 43" fill="none" stroke="#00A8E1" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  {:else if id === 'apple'}
    <svg viewBox="0 0 180 52" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Apple TV+">
      <path
        d="M50 18 C50 14, 54 11, 57 11 C57 14, 54 18, 50 18 Z M43 21 C46 21, 48 22, 50 22 C52 22, 54 21, 57 21 C60 21, 62 23, 63 25 C59 27, 60 33, 64 34 C63 37, 60 40, 57 40 C55 40, 54 39, 51 39 C48 39, 47 40, 45 40 C42 40, 39 36, 38 32 C37 27, 39 21, 43 21 Z"
        fill="#FFFFFF"
      />
      <text
        x="110"
        y="36"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="SF Pro Display, Segoe UI, Arial, sans-serif"
        font-size="25"
        font-weight="700">tv+</text
      >
    </svg>
  {:else if id === 'max'}
    <svg viewBox="0 0 180 52" preserveAspectRatio="xMidYMid meet" role="img" aria-label="HBO Max">
      <text
        x="50"
        y="33"
        text-anchor="middle"
        fill="#A1A1AA"
        font-family="Arial Black, sans-serif"
        font-size="16"
        font-weight="900">HBO</text
      >
      <text
        x="118"
        y="36"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Segoe UI, Arial, sans-serif"
        font-size="28"
        font-weight="800"
        letter-spacing="1">max</text
      >
      <circle cx="101" cy="27" r="4" fill="#3B82F6" />
    </svg>
  {:else if id === 'warner'}
    <svg viewBox="0 0 180 54" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Warner Bros / DC">
      <path
        d="M34 12 H66 V30 C66 40 50 46 50 46 C50 46 34 40 34 30 Z"
        fill="#1D4ED8"
        fill-opacity="0.25"
        stroke="#60A5FA"
        stroke-width="2.5"
      />
      <text
        x="50"
        y="33"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Georgia, serif"
        font-size="15"
        font-weight="700">WB</text
      >
      <circle cx="122" cy="28" r="16" fill="#2563EB" fill-opacity="0.22" stroke="#3B82F6" stroke-width="2.8" />
      <text
        x="122"
        y="34"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Arial Black, sans-serif"
        font-size="16"
        font-weight="900">DC</text
      >
    </svg>
  {:else if id === 'hulu'}
    <svg viewBox="0 0 180 50" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Hulu">
      <rect x="30" y="9" width="120" height="32" rx="8" fill="#1CE783" fill-opacity="0.12" />
      <text
        x="90"
        y="35"
        text-anchor="middle"
        fill="#1CE783"
        font-family="Arial Black, Segoe UI, sans-serif"
        font-size="30"
        font-weight="900"
        letter-spacing="1.5">hulu</text
      >
    </svg>
  {:else if id === 'paramount'}
    <svg viewBox="0 0 190 54" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Paramount+">
      <polygon points="40,36 54,14 68,36" fill="#0064FF" />
      <path d="M32 27 A24 20 0 0 1 76 27" fill="none" stroke="#60A5FA" stroke-width="1.8" stroke-dasharray="3 4" />
      <text
        x="124"
        y="34"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Segoe UI, Arial, sans-serif"
        font-size="18"
        font-weight="700">Paramount+</text
      >
    </svg>
  {:else if id === 'peacock'}
    <svg viewBox="0 0 180 52" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Peacock">
      <circle cx="34" cy="14" r="3.5" fill="#FACC15" />
      <circle cx="42" cy="19" r="3.5" fill="#FB923C" />
      <circle cx="42" cy="28" r="3.5" fill="#EF4444" />
      <circle cx="34" cy="33" r="3.5" fill="#A855F7" />
      <circle cx="26" cy="28" r="3.5" fill="#3B82F6" />
      <circle cx="26" cy="19" r="3.5" fill="#22C55E" />
      <text
        x="110"
        y="33"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Segoe UI, Arial, sans-serif"
        font-size="22"
        font-weight="700">peacock</text
      >
    </svg>
  {:else if id === 'crunchyroll'}
    <svg viewBox="0 0 190 52" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Crunchyroll">
      <circle cx="36" cy="26" r="13" fill="#F47521" />
      <circle cx="39" cy="26" r="7" fill="#0B0A09" />
      <circle cx="43" cy="23" r="3" fill="#F47521" />
      <text
        x="118"
        y="32"
        text-anchor="middle"
        fill="#F47521"
        font-family="Segoe UI, Arial, sans-serif"
        font-size="19"
        font-weight="800">Crunchyroll</text
      >
    </svg>
  {:else if id === 'pixar'}
    <!-- Pixar Luxo Lamp Emblem + Wordmark -->
    <svg viewBox="0 0 190 54" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Pixar">
      <g transform="translate(24, 10)" stroke="#38BDF8" stroke-width="2.2" fill="none" stroke-linecap="round">
        <line x1="6" y1="32" x2="22" y2="32" />
        <line x1="14" y1="32" x2="10" y2="19" />
        <line x1="10" y1="19" x2="18" y2="9" />
        <polygon points="15,6 26,12 20,17" fill="#38BDF8" />
      </g>
      <text
        x="115"
        y="35"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Georgia, Times New Roman, serif"
        font-size="22"
        font-weight="700"
        letter-spacing="5">PIXAR</text
      >
    </svg>
  {:else if id === 'sony'}
    <svg viewBox="0 0 180 50" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Sony Pictures">
      <text
        x="90"
        y="27"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Georgia, serif"
        font-size="21"
        font-weight="700"
        letter-spacing="4">SONY</text
      >
      <text
        x="90"
        y="40"
        text-anchor="middle"
        fill="#A1A1AA"
        font-family="Segoe UI, Arial, sans-serif"
        font-size="9"
        font-weight="600"
        letter-spacing="3">PICTURES</text
      >
    </svg>
  {:else if id === 'universal'}
    <svg viewBox="0 0 190 52" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Universal">
      <circle cx="95" cy="26" r="19" fill="none" stroke="#60A5FA" stroke-width="2" />
      <ellipse cx="95" cy="26" rx="19" ry="7" fill="none" stroke="#3B82F6" stroke-width="1.4" />
      <text
        x="95"
        y="30"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Arial Black, sans-serif"
        font-size="14"
        font-weight="900"
        letter-spacing="2">UNIVERSAL</text
      >
    </svg>
  {:else if id === 'a24'}
    <svg viewBox="0 0 180 50" preserveAspectRatio="xMidYMid meet" role="img" aria-label="A24">
      <rect x="44" y="8" width="92" height="34" fill="none" stroke="#FFFFFF" stroke-width="2.2" />
      <text
        x="90"
        y="34"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Impact, Arial Black, sans-serif"
        font-size="24"
        font-weight="900"
        letter-spacing="4">A24</text
      >
    </svg>
  {:else if id === 'ghibli'}
    <svg viewBox="0 0 190 52" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Studio Ghibli">
      <circle cx="38" cy="26" r="13" fill="none" stroke="#34D399" stroke-width="2" />
      <circle cx="34" cy="23" r="2" fill="#34D399" />
      <circle cx="42" cy="23" r="2" fill="#34D399" />
      <path d="M33 29 Q38 33 43 29" fill="none" stroke="#34D399" stroke-width="1.8" stroke-linecap="round" />
      <text
        x="118"
        y="31"
        text-anchor="middle"
        fill="#FFFFFF"
        font-family="Georgia, serif"
        font-size="16"
        font-weight="700"
        letter-spacing="1">STUDIO GHIBLI</text
      >
    </svg>
  {/if}
</div>

<style>
  .logo-box {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 10px 14px;
  }

  .logo-box svg {
    width: 100%;
    height: 100%;
    max-height: 46px;
    object-fit: contain;
    display: block;
  }
</style>
