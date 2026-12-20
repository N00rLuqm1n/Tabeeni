// SPDX-License-Identifier: MIT OR Apache-2.0

export type ProviderId =
  | 'netflix'
  | 'disney'
  | 'marvel'
  | 'prime'
  | 'apple'
  | 'max'
  | 'warner'
  | 'hulu'
  | 'paramount'
  | 'peacock'
  | 'crunchyroll'
  | 'pixar'
  | 'sony'
  | 'universal'
  | 'a24'
  | 'ghibli';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  accent: string;
  bgGradient: string;
  tmdbWatchProviderId?: number;
  tmdbCompanyId?: number;
  tmdbNetworkId?: number;
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    accent: '#E50914',
    bgGradient: 'linear-gradient(145deg, #1b0507 0%, #09090b 100%)',
    tmdbWatchProviderId: 8,
    tmdbNetworkId: 213,
  },
  {
    id: 'disney',
    name: 'Disney+',
    accent: '#0063E5',
    bgGradient: 'linear-gradient(145deg, #041638 0%, #080b14 100%)',
    tmdbWatchProviderId: 337,
    tmdbNetworkId: 2739,
  },
  {
    id: 'marvel',
    name: 'Marvel',
    accent: '#ED1D24',
    bgGradient: 'linear-gradient(145deg, #2b0709 0%, #0b0b0f 100%)',
    tmdbCompanyId: 420,
  },
  {
    id: 'prime',
    name: 'Prime Video',
    accent: '#00A8E1',
    bgGradient: 'linear-gradient(145deg, #052030 0%, #090b10 100%)',
    tmdbWatchProviderId: 119,
    tmdbNetworkId: 1024,
  },
  {
    id: 'apple',
    name: 'Apple TV+',
    accent: '#E5E7EB',
    bgGradient: 'linear-gradient(145deg, #1c1c21 0%, #09090b 100%)',
    tmdbWatchProviderId: 350,
    tmdbNetworkId: 2552,
  },
  {
    id: 'max',
    name: 'HBO / Max',
    accent: '#002BE7',
    bgGradient: 'linear-gradient(145deg, #071247 0%, #09090f 100%)',
    tmdbWatchProviderId: 1899,
    tmdbNetworkId: 49,
  },
  {
    id: 'warner',
    name: 'Warner Bros / DC',
    accent: '#2563EB',
    bgGradient: 'linear-gradient(145deg, #0b1b3d 0%, #09090d 100%)',
    tmdbCompanyId: 174,
  },
  {
    id: 'hulu',
    name: 'Hulu',
    accent: '#1CE783',
    bgGradient: 'linear-gradient(145deg, #062818 0%, #090c0b 100%)',
    tmdbWatchProviderId: 15,
    tmdbNetworkId: 453,
  },
  {
    id: 'paramount',
    name: 'Paramount+',
    accent: '#0064FF',
    bgGradient: 'linear-gradient(145deg, #051c45 0%, #090a10 100%)',
    tmdbWatchProviderId: 531,
    tmdbNetworkId: 4330,
  },
  {
    id: 'peacock',
    name: 'Peacock',
    accent: '#FACC15',
    bgGradient: 'linear-gradient(145deg, #1f1b08 0%, #0a0a0c 100%)',
    tmdbWatchProviderId: 386,
    tmdbNetworkId: 3353,
  },
  {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    accent: '#F47521',
    bgGradient: 'linear-gradient(145deg, #2d1405 0%, #0b0a09 100%)',
    tmdbWatchProviderId: 283,
  },
  {
    id: 'pixar',
    name: 'Pixar',
    accent: '#38BDF8',
    bgGradient: 'linear-gradient(145deg, #082032 0%, #090b10 100%)',
    tmdbCompanyId: 3,
  },
  {
    id: 'sony',
    name: 'Sony Pictures',
    accent: '#D4D4D8',
    bgGradient: 'linear-gradient(145deg, #1d1d24 0%, #09090b 100%)',
    tmdbCompanyId: 34,
  },
  {
    id: 'universal',
    name: 'Universal',
    accent: '#60A5FA',
    bgGradient: 'linear-gradient(145deg, #0a1b33 0%, #090a0f 100%)',
    tmdbCompanyId: 33,
  },
  {
    id: 'a24',
    name: 'A24',
    accent: '#F4F4F5',
    bgGradient: 'linear-gradient(145deg, #1f1f23 0%, #09090b 100%)',
    tmdbCompanyId: 41077,
  },
  {
    id: 'ghibli',
    name: 'Studio Ghibli',
    accent: '#34D399',
    bgGradient: 'linear-gradient(145deg, #07261f 0%, #090c0b 100%)',
    tmdbCompanyId: 10342,
  },
];

export function getProvider(id: ProviderId): ProviderInfo {
  const first = PROVIDERS[0] as ProviderInfo;
  return PROVIDERS.find((p) => p.id === id) ?? first;
}
