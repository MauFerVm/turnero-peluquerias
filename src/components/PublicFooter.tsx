import {
  currentSiteConfig,
  PLATFORM_FOOTER_CREDIT,
} from '../config/siteConfig';

export interface PublicFooterProps {
  nombreLocal?: string;
  /** Línea divisoria de 1px arriba del pie (por defecto `true`). */
  conBordeSuperior?: boolean;
}

function obtenerUrlExternaSegura(rawUrl?: string): string | null {
  const limpio = rawUrl?.trim();
  if (!limpio) {
    return null;
  }
  try {
    const parsed = new URL(limpio);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export function PublicFooter({
  nombreLocal,
  conBordeSuperior = true,
}: PublicFooterProps) {
  const anioActual = new Date().getFullYear();
  const nombreVisible =
    nombreLocal?.trim() || currentSiteConfig.nombreComercial;
  const creditoTexto = PLATFORM_FOOTER_CREDIT?.texto.trim() || '';
  const creditoUrl = obtenerUrlExternaSegura(PLATFORM_FOOTER_CREDIT?.url);

  return (
    <footer
      className={`mt-auto w-full ${conBordeSuperior ? 'border-t' : ''}`}
      style={{
        borderColor: 'var(--color-brand-border)',
        color: 'var(--color-brand-text-muted)',
      }}
    >
      <div
        className={`mx-auto flex max-w-4xl flex-col items-center gap-1.5 px-4 py-5 text-center text-xs sm:flex-row sm:gap-4 ${
          creditoTexto ? 'sm:justify-between sm:text-left' : 'sm:justify-center'
        }`}
      >
        <p>
          © {anioActual} {nombreVisible}
        </p>

        {creditoTexto && (
          <p className="opacity-85 sm:text-right">
            {creditoUrl ? (
              <a
                href={creditoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-dotted underline-offset-4 transition hover:opacity-100"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                {creditoTexto}
              </a>
            ) : (
              creditoTexto
            )}
          </p>
        )}
      </div>
    </footer>
  );
}
