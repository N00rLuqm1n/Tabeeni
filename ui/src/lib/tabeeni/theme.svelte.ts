// SPDX-License-Identifier: MIT OR Apache-2.0

export type ThemeMode = 'dark' | 'light';

const THEME_KEY = 'tabeeni.theme';

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

function applyTheme(mode: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', mode);
  }
}

class ThemeState {
  mode = $state<ThemeMode>(loadInitialTheme());

  constructor() {
    applyTheme(this.mode);
  }

  set(mode: ThemeMode): void {
    this.mode = mode;
    applyTheme(mode);
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {
      // ignore
    }
  }

  toggle(): void {
    this.set(this.mode === 'dark' ? 'light' : 'dark');
  }
}

export const theme = new ThemeState();
