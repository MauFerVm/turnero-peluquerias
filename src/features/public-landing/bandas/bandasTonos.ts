export type TonoBanda = 'contraste' | 'clara';

export type BandaLandingId =
  | 'hero'
  | 'servicios'
  | 'sobre_nosotros'
  | 'trabajos'
  | 'horarios_ubicacion';

export interface BandaLandingConfig {
  id: BandaLandingId;
  /** Posición efectiva dentro de la lista filtrada (0 = hero). */
  indice: number;
  tono: TonoBanda;
}

export interface BandasLandingResultado {
  bandas: BandaLandingConfig[];
  tonoUltimaBanda: TonoBanda;
  /** El pie de página adopta siempre el tono opuesto a la última banda visible. */
  tonoFooter: TonoBanda;
}

/**
 * Construye la lista real de bandas visibles y asigna el tono según su índice efectivo
 * (par = contraste, impar = clara). Así, si faltan «Sobre nosotros» o «Nuestros trabajos»,
 * los tonos se reacomodan solos —incluido el footer— sin repetir dos franjas iguales seguidas.
 * El hero (posición 0) siempre es banda de contraste.
 */
export function construirBandasLanding(opciones: {
  tieneSobreNosotros: boolean;
  tieneTrabajos: boolean;
}): BandasLandingResultado {
  const ids: BandaLandingId[] = ['hero', 'servicios'];
  if (opciones.tieneSobreNosotros) ids.push('sobre_nosotros');
  if (opciones.tieneTrabajos) ids.push('trabajos');
  ids.push('horarios_ubicacion');

  const bandas = ids.map<BandaLandingConfig>((id, indice) => ({
    id,
    indice,
    tono: indice % 2 === 0 ? 'contraste' : 'clara',
  }));

  const tonoUltimaBanda = bandas[bandas.length - 1]!.tono;
  const tonoFooter: TonoBanda =
    tonoUltimaBanda === 'contraste' ? 'clara' : 'contraste';

  return {
    bandas,
    tonoUltimaBanda,
    tonoFooter,
  };
}

export function tonoDeBanda(
  resultado: BandasLandingResultado,
  id: BandaLandingId,
): TonoBanda {
  return resultado.bandas.find((b) => b.id === id)?.tono ?? 'clara';
}
