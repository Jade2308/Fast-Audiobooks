import { useCallback, useEffect, useState } from 'react';
import type { ThemeMode } from '../../shared/types.js';
import { storageService } from '../services/storageService.js';

export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => storageService.getThemeMode());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const isDark =
    themeMode === 'DARK' ? true : themeMode === 'LIGHT' ? false : systemPrefersDark;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#111411' : '#2E7D32');
    }
  }, [isDark]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    storageService.setThemeMode(mode);
  }, []);

  return {
    themeMode,
    isDark,
    setThemeMode,
  };
}
