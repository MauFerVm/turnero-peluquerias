import { describe, expect, it } from 'vitest';
import {
  construirRutaPublica,
  leerOverridePlantillaDev,
  resolverPlantillaLanding,
} from './plantillaLanding';

describe('resolverPlantillaLanding — override solo en DEV', () => {
  it('usa la plantilla del negocio cuando no hay query param', () => {
    expect(
      resolverPlantillaLanding({ plantillaNegocio: 'bandas', search: '', esDev: true }),
    ).toBe('bandas');
    expect(
      resolverPlantillaLanding({ plantillaNegocio: 'clasica', search: '', esDev: false }),
    ).toBe('clasica');
  });

  it('en desarrollo el query param pisa a la plantilla del negocio', () => {
    expect(
      resolverPlantillaLanding({
        plantillaNegocio: 'clasica',
        search: '?plantilla=bandas',
        esDev: true,
      }),
    ).toBe('bandas');
    expect(
      resolverPlantillaLanding({
        plantillaNegocio: 'bandas',
        search: '?plantilla=clasica',
        esDev: true,
      }),
    ).toBe('clasica');
  });

  it('en producción ignora siempre el query param', () => {
    expect(leerOverridePlantillaDev('?plantilla=bandas', false)).toBeNull();
    expect(
      resolverPlantillaLanding({
        plantillaNegocio: 'clasica',
        search: '?plantilla=bandas',
        esDev: false,
      }),
    ).toBe('clasica');
  });

  it('valores inválidos o ausentes caen en la plantilla clásica', () => {
    expect(leerOverridePlantillaDev('?plantilla=otra', true)).toBeNull();
    expect(
      resolverPlantillaLanding({ plantillaNegocio: undefined, search: '', esDev: true }),
    ).toBe('clasica');
    expect(
      resolverPlantillaLanding({ plantillaNegocio: 'rara', search: '', esDev: false }),
    ).toBe('clasica');
  });
});

describe('construirRutaPublica', () => {
  it('agrega servicio y conserva el override únicamente en DEV', () => {
    expect(
      construirRutaPublica('/reservar', {
        servicioId: 'abc',
        search: '?plantilla=bandas',
        esDev: true,
      }),
    ).toBe('/reservar?servicio=abc&plantilla=bandas');
    expect(
      construirRutaPublica('/reservar', {
        servicioId: 'abc',
        search: '?plantilla=bandas',
        esDev: false,
      }),
    ).toBe('/reservar?servicio=abc');
    expect(construirRutaPublica('/', { search: '', esDev: true })).toBe('/');
  });
});
