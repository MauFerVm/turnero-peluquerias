import type { ReactNode } from 'react';
import type { TonoBanda } from './bandasTonos';

export interface BandaProps {
  tono: TonoBanda;
  ariaLabel: string;
  titulo?: string;
  subtitulo?: string;
  centrado?: boolean;
  anchoMax?: 'max-w-5xl' | 'max-w-3xl';
  children: ReactNode;
}

/** Contenedor de banda de ancho completo con tono `contraste` o `clara` (tokens `.ui-banda-*`). */
export function Banda({
  tono,
  ariaLabel,
  titulo,
  subtitulo,
  centrado = false,
  anchoMax = 'max-w-5xl',
  children,
}: BandaProps) {
  const claseTono = tono === 'contraste' ? 'ui-banda-contraste' : 'ui-banda-clara';

  return (
    <section aria-label={ariaLabel} className={claseTono}>
      <div className={`mx-auto w-full ${anchoMax} px-4 py-12 sm:px-6 sm:py-16`}>
        {titulo && (
          <header className={`mb-8 ${centrado ? 'text-center' : ''}`}>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{titulo}</h2>
            {subtitulo && (
              <p className="ui-banda-muted mt-1.5 text-sm sm:text-base">{subtitulo}</p>
            )}
          </header>
        )}
        {children}
      </div>
    </section>
  );
}
