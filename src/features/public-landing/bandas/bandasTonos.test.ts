import { describe, expect, it } from 'vitest';
import {
  BandaLandingId,
  construirBandasLanding,
  TONO_FOOTER,
} from './bandasTonos';

function idsYTonos(opciones: { tieneSobreNosotros: boolean; tieneTrabajos: boolean }) {
  const r = construirBandasLanding(opciones);
  return {
    resultado: r,
    ids: r.bandas.map((b) => b.id) as BandaLandingId[],
    tonos: r.bandas.map((b) => b.tono),
  };
}

function sinAdyacentesIguales(tonos: readonly string[]): boolean {
  return tonos.every((t, i) => i === 0 || t !== tonos[i - 1]);
}

describe('construirBandasLanding — alternancia automática de bandas', () => {
  it('con Sobre nosotros y Trabajos: hero, servicios, sobre, trabajos, horarios (C, L, C, L, C)', () => {
    const { resultado, ids, tonos } = idsYTonos({
      tieneSobreNosotros: true,
      tieneTrabajos: true,
    });
    expect(ids).toEqual([
      'hero',
      'servicios',
      'sobre_nosotros',
      'trabajos',
      'horarios_ubicacion',
    ]);
    expect(tonos).toEqual(['contraste', 'clara', 'contraste', 'clara', 'contraste']);
    expect(sinAdyacentesIguales(tonos)).toBe(true);
    expect(resultado.tonoUltimaBanda).toBe('contraste');
    expect(resultado.footerNecesitaDivisor).toBe(false);
  });

  it('sin Sobre nosotros: los tonos se reacomodan (C, L, C, L) y el footer lleva divisor', () => {
    const { resultado, ids, tonos } = idsYTonos({
      tieneSobreNosotros: false,
      tieneTrabajos: true,
    });
    expect(ids).toEqual(['hero', 'servicios', 'trabajos', 'horarios_ubicacion']);
    expect(tonos).toEqual(['contraste', 'clara', 'contraste', 'clara']);
    expect(sinAdyacentesIguales(tonos)).toBe(true);
    expect(resultado.tonoUltimaBanda).toBe(TONO_FOOTER);
    expect(resultado.footerNecesitaDivisor).toBe(true);
  });

  it('sin Trabajos: hero, servicios, sobre, horarios (C, L, C, L) y footer con divisor', () => {
    const { resultado, ids, tonos } = idsYTonos({
      tieneSobreNosotros: true,
      tieneTrabajos: false,
    });
    expect(ids).toEqual(['hero', 'servicios', 'sobre_nosotros', 'horarios_ubicacion']);
    expect(tonos).toEqual(['contraste', 'clara', 'contraste', 'clara']);
    expect(sinAdyacentesIguales(tonos)).toBe(true);
    expect(resultado.footerNecesitaDivisor).toBe(true);
  });

  it('sin ninguna opcional: hero, servicios, horarios (C, L, C) y footer sin divisor', () => {
    const { resultado, ids, tonos } = idsYTonos({
      tieneSobreNosotros: false,
      tieneTrabajos: false,
    });
    expect(ids).toEqual(['hero', 'servicios', 'horarios_ubicacion']);
    expect(tonos).toEqual(['contraste', 'clara', 'contraste']);
    expect(sinAdyacentesIguales(tonos)).toBe(true);
    expect(resultado.footerNecesitaDivisor).toBe(false);
  });

  it('el hero (posición 0) es siempre contraste y Servicios siempre es la posición 1 clara', () => {
    for (const tieneSobreNosotros of [true, false]) {
      for (const tieneTrabajos of [true, false]) {
        const { bandas } = construirBandasLanding({ tieneSobreNosotros, tieneTrabajos });
        expect(bandas[0]).toMatchObject({ id: 'hero', indice: 0, tono: 'contraste' });
        expect(bandas[1]).toMatchObject({ id: 'servicios', indice: 1, tono: 'clara' });
      }
    }
  });
});
