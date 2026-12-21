import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'ulsavam-theme';

interface ThemeValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeValue>({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
});

function readInitialTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    /* storage unavailable */
  }
  return 'light';
}

/**
 * Flip the theme attribute synchronously. Child effects (the 3D map, Leaflet
 * maps) read CSS tokens during their own effects, which run before a parent
 * useEffect; if the attribute is only set there, they would redraw with the
 * previous theme's colours.
 */
function applyThemeAttribute(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const initial = readInitialTheme();
    if (typeof document !== 'undefined') applyThemeAttribute(initial);
    return initial;
  });

  useEffect(() => {
    applyThemeAttribute(theme);
    // Read the resolved page token from the public wrapper (or the root for admin).
    const host = document.querySelector('.pub') ?? document.documentElement;
    const raw = getComputedStyle(host).getPropertyValue('--c-night-950').trim().split(/\s+/).map(Number);
    if (raw.length >= 3 && raw.slice(0, 3).every(Number.isFinite)) {
      const content = `rgb(${raw[0]}, ${raw[1]}, ${raw[2]})`;
      let meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'theme-color');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', content);
    }
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  const setTheme = useCallback((t: Theme) => {
    applyThemeAttribute(t);
    setThemeState(t);
  }, []);
  const toggleTheme = useCallback(() => {
    setThemeState((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      applyThemeAttribute(next);
      return next;
    });
  }, []);

  const value = useMemo<ThemeValue>(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}
