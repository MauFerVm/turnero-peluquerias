import type { ReactNode } from 'react';
import type { TonoBanda } from './bandasTonos';

/** Contenedor horizontal compartido por Hero, Bandas y Footer en la plantilla «bandas». */
export const BANDA_CONTAINER_CLASS = 'mx-auto w-full max-w-6xl px-5 sm:px-8';

export interface BandaProps {
  tono: TonoBanda;
  ariaLabel: string;
  titulo?: string;
  subtitulo?: string;
  centrado?: boolean;
  compacto?: boolean;
  anchoContenido?: 'full' | 'narrow';
  children: ReactNode;
}

/** Contenedor de banda de ancho completo con encabezado editorial y subtítulo en acento debajo. */
export function Banda({
  tono,
  ariaLabel,
  titulo,
  subtitulo,
  centrado = false,
  compacto = false,
  anchoContenido = 'full',
  children,
}: BandaProps) {
  const claseTono =
    tono === 'contraste' ? 'ui-banda-contraste' : 'ui-banda-clara';
  const paddingVertical = compacto ? 'py-10 sm:py-12' : 'py-11 sm:py-14';

  return (
    <section aria-label={ariaLabel} className={claseTono}>
      <div className={`${BANDA_CONTAINER_CLASS} ${paddingVertical}`}>
        <div
          className={
            anchoContenido === 'narrow' ? 'mx-auto w-full max-w-3xl' : undefined
          }
        >
          {titulo && (
            <header className={`mb-7 ${centrado ? 'text-center' : ''}`}>
              <h2 className="text-2xl font-bold tracking-tight sm:text-[1.75rem]">
                {titulo}
              </h2>
              {subtitulo && (
                <p
                  className="mt-1 text-[11px] font-bold uppercase tracking-[0.14em]"
                  style={{ color: 'var(--color-brand-accent)' }}
                >
                  {subtitulo}
                </p>
              )}
            </header>
          )}
          {children}
        </div>
      </div>
    </section>
  );
}
