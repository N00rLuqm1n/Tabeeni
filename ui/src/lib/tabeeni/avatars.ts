// SPDX-License-Identifier: MIT OR Apache-2.0

export interface AvatarPreset {
  id: string;
  label: string;
  group: 'cinema' | 'anime' | 'gaming' | 'classic';
  bg: string;
  accent: string;
  eyes: 'smile' | 'cool' | 'wink' | 'spark';
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'crimson', label: 'Cinema Crimson', group: 'cinema', bg: 'linear-gradient(135deg, #e50914, #6e040a)', accent: '#ffffff', eyes: 'smile' },
  { id: 'obsidian', label: 'Noir Studio', group: 'cinema', bg: 'linear-gradient(135deg, #3f3f46, #09090b)', accent: '#f4f4f5', eyes: 'cool' },
  { id: 'amber', label: 'Golden Oscar', group: 'cinema', bg: 'linear-gradient(135deg, #f59e0b, #92400e)', accent: '#fef3c7', eyes: 'spark' },
  { id: 'sakura', label: 'Anime Sakura', group: 'anime', bg: 'linear-gradient(135deg, #ec4899, #831843)', accent: '#fce7f3', eyes: 'wink' },
  { id: 'shonen', label: 'Sunset Orange', group: 'anime', bg: 'linear-gradient(135deg, #f97316, #7c2d12)', accent: '#ffedd5', eyes: 'spark' },
  { id: 'violet', label: 'Neon Violet', group: 'anime', bg: 'linear-gradient(135deg, #8b5cf6, #3b0764)', accent: '#ede9fe', eyes: 'smile' },
  { id: 'cobalt', label: 'Cyber Blue', group: 'gaming', bg: 'linear-gradient(135deg, #2563eb, #172554)', accent: '#bfdbfe', eyes: 'cool' },
  { id: 'emerald', label: 'Emerald Arcade', group: 'gaming', bg: 'linear-gradient(135deg, #10b981, #064e3b)', accent: '#d1fae5', eyes: 'wink' },
  { id: 'cyan', label: 'Arctic Pulse', group: 'gaming', bg: 'linear-gradient(135deg, #06b6d4, #164e63)', accent: '#cffafe', eyes: 'cool' },
  { id: 'rose', label: 'Velvet Rose', group: 'classic', bg: 'linear-gradient(135deg, #e11d48, #4c0519)', accent: '#ffe4e6', eyes: 'smile' },
  { id: 'teal', label: 'Deep Teal', group: 'classic', bg: 'linear-gradient(135deg, #14b8a6, #134e4a)', accent: '#ccfbf1', eyes: 'spark' },
  { id: 'slate', label: 'Charcoal Slate', group: 'classic', bg: 'linear-gradient(135deg, #64748b, #0f172a)', accent: '#e2e8f0', eyes: 'smile' },
];

export function getAvatarPreset(id?: string): AvatarPreset {
  return AVATAR_PRESETS.find((a) => a.id === id) ?? (AVATAR_PRESETS[0] as AvatarPreset);
}
