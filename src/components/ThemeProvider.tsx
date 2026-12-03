'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY='amigo-invisible-theme';
const THEME_CHANGE_EVENT = 'amigo-invisible-theme-change';

/** Fallback en memoria si localStorage está bloqueado (modo privado). */
let memoryFallback: Theme | null = null;

/**
 * Tema resuelto: lo guardado en localStorage manda; si no hay nada,
 * respeta prefers-color-scheme; sin señal, arranca en claro.
 */
function readTheme(): Theme {
  if (memoryFallback) return memoryFallback;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // localStorage bloqueado: seguimos con la media query.
  }
  if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

/**
 * Suscripción a las tres fuentes del tema: la media query del sistema
 * (addEventListener, nunca setState sincrónico en un efecto), el evento
 * 'storage' para cambios entre pestañas y un evento custom tras un toggle.
 */
function subscribeToTheme(onStoreChange: () => void): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', onStoreChange);
  window.addEventListener('storage', onStoreChange);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  return () => {
    media.removeEventListener('change', onStoreChange);
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
}

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Modo claro/noche "Pasito Nocturno". Sin scripts inline: el SSR renderiza
 * siempre la misma marca y la clase .dark se aplica al montar en cliente,
 * respetando la CSP existente (ni CSP ni headers se tocan).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  // Snapshot de servidor fijo ('light'): cero mismatch de hidratación.
  const theme = useSyncExternalStore<Theme>(
    subscribeToTheme,
    readTheme,
    () => 'light',
  );

  // Sincronización con el DOM: agrega/quita .dark en <html>.
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next: Theme = readTheme() === 'dark' ? 'light' : 'dark';
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      memoryFallback = next;
    }
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  const value = useMemo<ThemeContextValue>(() => ({ theme, toggleTheme }), [theme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme tiene que usarse dentro de <ThemeProvider>.');
  }
  return context;
}
