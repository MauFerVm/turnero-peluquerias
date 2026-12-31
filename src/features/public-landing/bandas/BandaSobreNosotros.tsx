import { Banda } from './Banda';
import type { TonoBanda } from './bandasTonos';

export interface BandaSobreNosotrosProps {
  tono: TonoBanda;
  texto: string;
}

/** Banda 3 — Sobre nosotros: alineado a la izquierda sobre el eje general con lectura cómoda en max-w-4xl. */
export function BandaSobreNosotros({ tono, texto }: BandaSobreNosotrosProps) {
  return (
    <Banda
      tono={tono}
      ariaLabel="Sobre nosotros"
      titulo="Sobre nosotros"
      subtitulo="QUIÉNES SOMOS"
      compacto
    >
      <p
        className="mx-auto max-w-4xl whitespace-pre-line text-center text-sm leading-relaxed sm:text-[0.95rem]"
        style={{
          color: 'color-mix(in srgb, var(--banda-fg) 88%, transparent)',
        }}
      >
        {texto}
      </p>
    </Banda>
  );
}
