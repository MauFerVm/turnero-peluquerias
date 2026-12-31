import {
  normalizarPlantillaLanding,
  type PlantillaLanding,
} from '../../shared/schemas/negocio';
import { usePathname } from './router';

export const PARAM_PLANTILLA_DEV = 'plantilla';
export const PARAM_SERVICIO_RESERVA = 'servicio';

/**
 * Lee `?plantilla=bandas|clasica` SOLO en desarrollo. En producción siempre devuelve `null`
 * (el query param se ignora por completo).
 */
export function leerOverridePlantillaDev(
  search: string,
  esDev: boolean,
): PlantillaLanding | null {
  if (!esDev) return null;
  const valor = new URLSearchParams(search).get(PARAM_PLANTILLA_DEV);
  return valor === 'bandas' || valor === 'clasica' ? valor : null;
}

export function resolverPlantillaLanding(params: {
  plantillaNegocio: string | null | undefined;
  search: string;
  esDev: boolean;
}): PlantillaLanding {
  return (
    leerOverridePlantillaDev(params.search, params.esDev) ??
    normalizarPlantillaLanding(params.plantillaNegocio)
  );
}

function searchActual(): string {
  return typeof window === 'undefined' ? '' : window.location.search;
}

/**
 * Construye una ruta pública interna conservando (solo en DEV) el override `?plantilla=`
 * y, opcionalmente, preseleccionando un servicio en `/reservar` (`?servicio=<id>`).
 */
export function construirRutaPublica(
  path: string,
  opciones: { servicioId?: string; search?: string; esDev?: boolean } = {},
): string {
  const esDev = opciones.esDev ?? import.meta.env.DEV;
  const params = new URLSearchParams();
  if (opciones.servicioId) {
    params.set(PARAM_SERVICIO_RESERVA, opciones.servicioId);
  }
  const override = leerOverridePlantillaDev(
    opciones.search ?? searchActual(),
    esDev,
  );
  if (override) {
    params.set(PARAM_PLANTILLA_DEV, override);
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * Plantilla activa de la web pública. `resuelta` es `false` mientras todavía no se conoce
 * (negocio sin cargar y sin override DEV) para evitar parpadeos entre plantillas.
 */
export function usePlantillaLanding(
  plantillaNegocio: string | null | undefined,
): { plantilla: PlantillaLanding; resuelta: boolean } {
  usePathname(); // re-evalúa el query param ante navegaciones SPA
  const search = searchActual();
  const esDev = import.meta.env.DEV;
  const override = leerOverridePlantillaDev(search, esDev);
  return {
    plantilla: resolverPlantillaLanding({ plantillaNegocio, search, esDev }),
    resuelta: override !== null || plantillaNegocio != null,
  };
}
