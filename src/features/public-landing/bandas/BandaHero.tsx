import type { MouseEvent } from 'react';
import type { NegocioPublicoItem } from '../../../../shared/schemas/negocio';
import { currentSiteConfig } from '../../../config/siteConfig';
import { construirRutaPublica } from '../../../lib/plantillaLanding';
import { navigate } from '../../../lib/router';
import { esUrlHttpSegura } from '../../public-booking/PublicInfoCards';
import { BANDA_CONTAINER_CLASS } from './Banda';

export const RUTA_RESERVA = '/reservar';
const DEMO_DEFAULT_LOGO_PATH = '/logos/peluqueria-demo.svg';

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

export function obtenerInicialesMarca(nombre: string): string {
  const palabras = nombre
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (palabras.length >= 2) {
    return `${palabras[0]![0] ?? ''}${palabras[1]![0] ?? ''}`.toUpperCase();
  }
  return (palabras[0]?.slice(0, 2) || 'PD').toUpperCase();
}

export function BandasMarcaBadge({
  nombre,
  logoUrl,
  size = 'md',
}: {
  nombre: string;
  logoUrl?: string | null;
  size?: 'sm' | 'md';
}) {
  const dim = size === 'sm' ? 'h-9 w-9 text-xs' : 'h-11 w-11 text-base';
  const tieneLogoPropio =
    Boolean(logoUrl) && logoUrl !== DEMO_DEFAULT_LOGO_PATH;

  if (tieneLogoPropio && logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`Logo de ${nombre}`}
        className={`${dim} shrink-0 rounded-lg border object-contain`}
        style={{ borderColor: 'var(--color-brand-accent)' }}
      />
    );
  }

  return (
    <span
      aria-label={`Monograma de ${nombre}`}
      className={`font-heading inline-flex ${dim} shrink-0 select-none items-center justify-center rounded-lg border font-bold tracking-wider`}
      style={{
        borderColor: 'var(--color-brand-accent)',
        color: 'var(--color-brand-accent)',
      }}
    >
      {obtenerInicialesMarca(nombre)}
    </span>
  );
}

export interface BandaHeroProps {
  negocio: NegocioPublicoItem | null;
}

function IconoPinUbicacion() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
      style={{ color: 'var(--color-brand-accent)' }}
    >
      <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
      <circle cx="12" cy="11" r="2.2" />
    </svg>
  );
}

/**
 * Hero (posición 0, siempre banda de contraste):
 * - Con portada: 2 columnas de altura equilibrada en escritorio (`min-h-[380px]` / `410px`),
 *   columna izquierda alineada al contenedor general y foto a sangre en la mitad derecha.
 * - Sin portada: 1 columna centrada.
 */
export function BandaHero({ negocio }: BandaHeroProps) {
  const nombre =
    negocio?.nombre_comercial?.trim() || currentSiteConfig.nombreComercial;
  const portadaUrl = esUrlHttpSegura(negocio?.foto_portada_url);
  const eslogan = currentSiteConfig.eslogan?.trim() || null;
  const direccion = negocio?.direccion?.trim() || null;
  const logoUrl = currentSiteConfig.logoUrl?.trim() || null;

  if (!portadaUrl) {
    return (
      <header className="ui-banda-contraste" aria-label="Presentación del local">
        <div
          className={`${BANDA_CONTAINER_CLASS} flex flex-col items-center py-10 text-center sm:py-14 lg:py-16`}
        >
          <BandasMarcaBadge nombre={nombre} logoUrl={logoUrl} />

          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.8rem] lg:leading-[1.1]">
            {nombre}
          </h1>

          {eslogan && (
            <p className="ui-banda-muted mt-2.5 max-w-md text-sm leading-relaxed">
              {eslogan}
            </p>
          )}

          {direccion && (
            <p className="mt-2.5 inline-flex max-w-md items-center justify-center gap-1.5 text-base font-medium leading-snug">
              <IconoPinUbicacion />
              <span>{direccion}</span>
            </p>
          )}

          <a
            href={RUTA_RESERVA}
            onClick={(e) => irAReservar(e)}
            className="ui-banda-cta mt-6"
          >
            <span>Sacar turno</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </header>
    );
  }

  return (
    <header
      className="ui-banda-contraste relative overflow-hidden md:min-h-[380px] lg:min-h-[410px]"
      aria-label="Presentación del local"
    >
      <div
        className={`${BANDA_CONTAINER_CLASS} md:flex md:min-h-[380px] md:items-center lg:min-h-[410px]`}
      >
        <div className="flex flex-col items-start py-9 md:w-1/2 md:py-12 md:pr-10 lg:py-14 lg:pr-14">
          <BandasMarcaBadge nombre={nombre} logoUrl={logoUrl} />

          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.8rem] lg:leading-[1.1]">
            {nombre}
          </h1>

          {eslogan && (
            <p className="ui-banda-muted mt-2.5 max-w-md text-sm leading-relaxed">
              {eslogan}
            </p>
          )}

          {direccion && (
            <p className="mt-2.5 inline-flex max-w-md items-center gap-1.5 text-base font-medium leading-snug">
              <IconoPinUbicacion />
              <span>{direccion}</span>
            </p>
          )}

          <a
            href={RUTA_RESERVA}
            onClick={(e) => irAReservar(e)}
            className="ui-banda-cta mt-6"
          >
            <span>Sacar turno</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>

      <div className="relative h-60 w-full md:absolute md:inset-y-0 md:right-0 md:h-auto md:w-1/2">
        <img
          src={portadaUrl}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover"
        />
      </div>
    </header>
  );
}
