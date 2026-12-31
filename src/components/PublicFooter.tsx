import {
  currentSiteConfig,
  PLATFORM_FOOTER_CREDIT,
} from '../config/siteConfig';

export interface PublicFooterProps {
  nombreLocal?: string;
  /** Línea divisoria de 1px arriba del pie en la plantilla clásica (`true` por defecto). */
  conBordeSuperior?: boolean;
  /** Tono de banda opcional para alternancia automática en la plantilla `bandas`. */
  tonoBanda?: 'clara' | 'contraste';
  /** Clases de ancho y padding horizontal del contenedor interno. */
  contenedorClassName?: string;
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
  tonoBanda,
  contenedorClassName = 'max-w-4xl px-4',
}: PublicFooterProps) {
  const anioActual = new Date().getFullYear();
  const nombreVisible =
    nombreLocal?.trim() || currentSiteConfig.nombreComercial;
  const creditoTexto = PLATFORM_FOOTER_CREDIT?.texto.trim() || '';
  const creditoUrl = obtenerUrlExternaSegura(PLATFORM_FOOTER_CREDIT?.url);

  const claseTono =
    tonoBanda === 'contraste'
      ? 'ui-banda-contraste border-t'
      : tonoBanda === 'clara'
        ? 'ui-banda-clara border-t'
        : conBordeSuperior
          ? 'border-t'
          : '';

  const colorTexto = tonoBanda
    ? 'var(--banda-muted)'
    : 'var(--color-brand-text-muted)';

  return (
    <footer
      className={`mt-auto w-full ${claseTono}`}
      style={{
        borderColor: tonoBanda
          ? 'light-dark(transparent, var(--color-brand-border))'
          : 'var(--color-brand-border)',
        color: colorTexto,
      }}
    >
      <div
        className={`mx-auto flex ${contenedorClassName} flex-col items-center gap-1.5 py-5 text-center text-xs sm:flex-row sm:gap-4 ${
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
                style={{ color: colorTexto }}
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
