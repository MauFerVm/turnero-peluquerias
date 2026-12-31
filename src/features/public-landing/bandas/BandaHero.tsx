import type { MouseEvent } from 'react';
import type { NegocioPublicoItem } from '../../../../shared/schemas/negocio';
import { currentSiteConfig } from '../../../config/siteConfig';
import { construirRutaPublica } from '../../../lib/plantillaLanding';
import { navigate } from '../../../lib/router';
import { esUrlHttpSegura } from '../../public-booking/PublicInfoCards';

export const RUTA_RESERVA = '/reservar';

export function irAReservar(event: MouseEvent<HTMLElement>, servicioId?: string) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  event.preventDefault();
  navigate(construirRutaPublica(RUTA_RESERVA, { servicioId }));
}

export interface BandaHeroProps {
  negocio: NegocioPublicoItem | null;
}

/**
 * Hero (posición 0, siempre banda de contraste): logo, nombre, ubicación y único CTA.
 * Con portada → 2 columnas en escritorio (foto a sangre en su mitad); sin portada → 1 columna compacta.
 */
export function BandaHero({ negocio }: BandaHeroProps) {
  const nombre = negocio?.nombre_comercial?.trim() || currentSiteConfig.nombreComercial;
  const portadaUrl = esUrlHttpSegura(negocio?.foto_portada_url);
  const ubicacion = negocio?.direccion?.trim() || null;
  const logoUrl = currentSiteConfig.logoUrl?.trim() || null;

  const marca = (
    <div
      className={`flex flex-col justify-center ${
        portadaUrl
          ? 'items-center px-6 py-12 text-center md:items-start md:px-12 md:py-16 md:text-left lg:px-16'
          : 'items-center px-6 py-10 text-center sm:py-14'
      }`}
    >
      {logoUrl && (
        <img
          src={logoUrl}
          alt={`Logo de ${nombre}`}
          className="h-16 w-16 rounded-2xl border p-1 sm:h-20 sm:w-20"
          style={{
            backgroundColor: 'var(--color-brand-surface)',
            borderColor: 'var(--banda-line)',
          }}
        />
      )}

      <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
        {nombre}
      </h1>

      {ubicacion && (
        <p className="ui-banda-muted mt-3 max-w-md text-sm sm:text-base">{ubicacion}</p>
      )}

      <a
        href={RUTA_RESERVA}
        onClick={(e) => irAReservar(e)}
        className="ui-banda-cta mt-7 w-full max-w-xs sm:w-auto"
      >
        Sacar turno
      </a>
    </div>
  );

  if (!portadaUrl) {
    return (
      <header className="ui-banda-contraste" aria-label="Presentación del local">
        <div className="mx-auto w-full max-w-5xl">{marca}</div>
      </header>
    );
  }

  return (
    <header className="ui-banda-contraste" aria-label="Presentación del local">
      <div className="grid grid-cols-1 md:grid-cols-2">
        {marca}
        <div className="relative min-h-60 md:min-h-[26rem]">
          <img
            src={portadaUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
      </div>
    </header>
  );
}
