import type { MouseEvent } from 'react';
import type {
  FotoGaleriaPublicaItem,
  HorarioPublicoNegocioItem,
  NegocioPublicoItem,
  ServicioPublicoItem,
} from '../../../shared/schemas/negocio';
import { currentSiteConfig, type SiteConfig } from '../../config/siteConfig';
import { navigate } from '../../lib/router';
import { GaleriaCarousel } from './GaleriaCarousel';
import {
  esUrlHttpSegura,
  PublicContactoCard,
  PublicHorariosCard,
} from './PublicInfoCards';
import { PublicServiciosSection } from './PublicServiciosSection';

export const RUTA_RESERVA_PUBLICA = '/reservar';

export interface PublicLandingPageProps {
  negocio: NegocioPublicoItem | null;
  horarios: readonly HorarioPublicoNegocioItem[];
  galeria: readonly FotoGaleriaPublicaItem[];
  servicios: readonly ServicioPublicoItem[];
  loading: boolean;
  error: string | null;
  onReintentar: () => void;
  /** Solo para previsualización de desarrollo: permite evaluar otra `SiteConfig` sin alterar `/`. */
  siteConfigOverride?: SiteConfig;
}

export function PublicLandingPage({
  negocio,
  horarios,
  galeria,
  servicios,
  loading,
  error,
  onReintentar,
  siteConfigOverride,
}: PublicLandingPageProps) {
  const siteConfigActiva = siteConfigOverride ?? currentSiteConfig;
  const nombreVisible =
    negocio?.nombre_comercial?.trim() || siteConfigActiva.nombreComercial;
  const portadaUrl = esUrlHttpSegura(negocio?.foto_portada_url);
  const sobreNosotrosTexto = negocio?.sobre_nosotros?.trim() || null;

  function handleIrAReservar(event: MouseEvent<HTMLAnchorElement>) {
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
    navigate(RUTA_RESERVA_PUBLICA);
  }

  // Tokens adaptativos para overlay oscuro y texto claro sobre foto de portada (0 hex hardcodeados)
  const colorOscuroPortada =
    'light-dark(var(--color-brand-text), var(--color-brand-bg))';
  const colorClaroPortada =
    'light-dark(var(--color-brand-surface), var(--color-brand-text))';

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      {/* Cabecera principal: limpia por defecto o con foto de portada + overlay oscuro sutil */}
      <section className="ui-card relative overflow-hidden shadow-sm">
        {portadaUrl ? (
          <>
            <img
              src={portadaUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background: `linear-gradient(180deg, color-mix(in srgb, ${colorOscuroPortada} 64%, transparent) 0%, color-mix(in srgb, ${colorOscuroPortada} 78%, transparent) 100%)`,
              }}
            />
          </>
        ) : (
          <div
            aria-hidden="true"
            className="h-1.5 w-full"
            style={{ backgroundColor: 'var(--color-brand-accent)' }}
          />
        )}

        <div
          className="relative z-10 flex flex-col items-center px-6 py-9 text-center sm:px-10 sm:py-12"
          style={portadaUrl ? { color: colorClaroPortada } : undefined}
        >
          <img
            src={siteConfigActiva.logoUrl}
            alt={nombreVisible}
            className="h-20 w-20 rounded-2xl border p-1 shadow-md sm:h-24 sm:w-24"
            style={{
              backgroundColor: 'var(--color-brand-surface)',
              borderColor: 'var(--color-brand-border)',
            }}
          />

          <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
            {nombreVisible}
          </h1>

          <p
            className="mt-2 max-w-lg text-sm leading-relaxed sm:text-base"
            style={{
              color: portadaUrl
                ? `color-mix(in srgb, ${colorClaroPortada} 88%, transparent)`
                : 'var(--color-brand-text-muted)',
            }}
          >
            {siteConfigActiva.eslogan}
          </p>

          {negocio?.direccion && (
            <p
              className="mt-3 inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium"
              style={
                portadaUrl
                  ? {
                      backgroundColor: `color-mix(in srgb, ${colorOscuroPortada} 55%, transparent)`,
                      borderColor: `color-mix(in srgb, ${colorClaroPortada} 28%, transparent)`,
                      color: colorClaroPortada,
                    }
                  : {
                      backgroundColor: 'var(--color-brand-bg)',
                      borderColor: 'var(--color-brand-border)',
                      color: 'var(--color-brand-text-muted)',
                    }
              }
            >
              {negocio.direccion}
            </p>
          )}

          <div className="mt-6 flex w-full justify-center">
            <a
              href={RUTA_RESERVA_PUBLICA}
              onClick={handleIrAReservar}
              className={
                portadaUrl
                  ? 'inline-flex w-full max-w-xs cursor-pointer items-center justify-center rounded-xl border py-3 text-center text-sm font-bold shadow-md transition hover:opacity-95 sm:w-auto sm:px-10 sm:text-base'
                  : 'ui-btn-primary inline-flex w-full max-w-xs items-center justify-center py-3 text-center text-sm font-bold sm:w-auto sm:px-10 sm:text-base'
              }
              style={
                portadaUrl
                  ? {
                      backgroundColor: 'var(--color-brand-accent)',
                      borderColor: 'var(--color-brand-accent)',
                      color: 'var(--color-brand-accent-fg)',
                    }
                  : undefined
              }
            >
              Sacar turno
            </a>
          </div>
        </div>
      </section>

      {loading && (
        <div className="ui-card p-6 text-center">
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Cargando horarios e información del local...
          </p>
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="ui-alert-error">
          <p className="font-semibold">No se pudo cargar la información del local</p>
          <p className="mt-1">{error}</p>
          <button
            type="button"
            onClick={onReintentar}
            className="mt-3 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--status-error-border)' }}
          >
            Reintentar
          </button>
        </div>
      )}

      {!loading && negocio && (
        <>
          <PublicServiciosSection servicios={servicios} />

          {sobreNosotrosTexto && (
            <section
              aria-label="Sobre nosotros"
              className="ui-card p-5 shadow-sm sm:p-6"
            >
              <div
                className="border-b pb-3"
                style={{ borderColor: 'var(--color-brand-border)' }}
              >
                <h2 className="text-base font-bold tracking-tight sm:text-lg">
                  Sobre nosotros
                </h2>
              </div>
              <p
                className="mt-3.5 whitespace-pre-line text-sm leading-relaxed sm:text-base"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                {sobreNosotrosTexto}
              </p>
            </section>
          )}

          <GaleriaCarousel
            fotos={galeria}
            nombreLocal={negocio.nombre_comercial}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <PublicHorariosCard
              horarios={horarios}
              margenCancelacionHoras={negocio.margen_cancelacion_horas}
            />
            <PublicContactoCard negocio={negocio} />
          </div>
        </>
      )}
    </main>
  );
}
