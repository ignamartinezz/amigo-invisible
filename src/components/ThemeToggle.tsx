'use client';

import { Moon, Sun } from 'lucide-react';

import { useTheme } from './ThemeProvider';

const ICON_PROPS = { strokeWidth: 2.5 } as const;

/**
 * Botón táctil 3D estilo Pasito para cambiar entre modo día y modo noche.
 * Luna en modo claro (activa la noche), sol en modo noche (vuelve el día).
 */
export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isNight = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="pasito-btn pasito-btn-sm shrink-0"
      aria-label={isNight ? 'Activar modo día' : 'Activar modo noche'}
      title={isNight ? 'Activar modo día' : 'Activar modo noche'}
    >
      {isNight ? (
        <Sun {...ICON_PROPS} className="h-5 w-5" />
      ) : (
        <Moon {...ICON_PROPS} className="h-5 w-5" />
      )}
    </button>
  );
}
