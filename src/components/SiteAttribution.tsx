/**
 * Atribución de autoría del sitio: encabezado con autor y año de producción,
 * pie con el link público a GitHub. Se renderizan desde el layout raíz, así
 * aparecen en todas las páginas.
 */

const AUTHOR = 'Ignacio Martinez';
const PRODUCTION_YEAR = '2026';
const GITHUB_URL = 'https://github.com/ignamartinezz';

export function SiteHeader() {
  return (
    <header className="py-2 text-center text-xs font-semibold text-ink-soft">
      Aplicación hecha por {AUTHOR} · Año de producción: {PRODUCTION_YEAR}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="py-3 text-center">
      <a
        href={GITHUB_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm font-bold text-ink-soft underline decoration-dotted underline-offset-4 hover:text-ink"
      >
        github.com/ignamartinezz
      </a>
    </footer>
  );
}
