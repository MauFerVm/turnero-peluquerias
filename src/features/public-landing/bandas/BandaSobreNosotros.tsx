import { Banda } from './Banda';
import type { TonoBanda } from './bandasTonos';

export interface BandaSobreNosotrosProps {
  tono: TonoBanda;
  texto: string;
}

/** Sobre nosotros: bloque centrado de lectura cómoda (`max-w-3xl`), respeta saltos de línea. */
export function BandaSobreNosotros({ tono, texto }: BandaSobreNosotrosProps) {
  return (
    <Banda
      tono={tono}
      ariaLabel="Sobre nosotros"
      titulo="Sobre nosotros"
      centrado
      anchoMax="max-w-3xl"
    >
      <p
        className={`whitespace-pre-line text-base leading-relaxed sm:text-lg ${
          texto.length > 280 ? 'text-left' : 'text-center'
        }`}
      >
        {texto}
      </p>
    </Banda>
  );
}
