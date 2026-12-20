export type AppearanceTheme = 'light' | 'dark' | 'auto';
export type AppearanceFontSize = 'small' | 'medium' | 'large';

export interface AppearanceSettings {
  theme: AppearanceTheme;
  fontSize: AppearanceFontSize;
}

export const APPEARANCE_STORAGE_KEY = 'awrad_appearance';

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'light',
  fontSize: 'medium',
};

export function loadAppearance(): AppearanceSettings {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    const parsed = JSON.parse(raw);
    return {
      theme: ['light', 'dark', 'auto'].includes(parsed?.theme) ? parsed.theme : 'light',
      fontSize: ['small', 'medium', 'large'].includes(parsed?.fontSize) ? parsed.fontSize : 'medium',
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function resolveDarkMode(theme: AppearanceTheme): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

export function applyAppearance(settings: AppearanceSettings, persist = true): boolean {
  const dark = resolveDarkMode(settings.theme);
  const root = document.documentElement;
  root.classList.toggle('awrad-dark', dark);
  root.dataset.awradTheme = settings.theme;
  root.dataset.awradFontSize = settings.fontSize;
  root.style.colorScheme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#0b1712' : '#065f46');
  if (persist) {
    try {
      localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // التطبيق يظل يعمل حتى لو منع المتصفح الحفظ المحلي.
    }
  }
  return dark;
}
