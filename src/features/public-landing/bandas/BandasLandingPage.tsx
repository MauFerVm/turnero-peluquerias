import type {
  FotoGaleriaPublicaItem,
  HorarioPublicoNegocioItem,
  NegocioPublicoItem,
  ServicioPublicoItem,
} from '../../../../shared/schemas/negocio';
import { PublicFooter } from '../../../components/PublicFooter';
import { BANDA_CONTAINER_CLASS } from './Banda';
import { BandaHero } from './BandaHero';
import { BandaHorariosUbicacion } from './BandaHorariosUbicacion';
import { BandaServicios } from './BandaServicios';
import { BandaSobreNosotros } from './BandaSobreNosotros';
import { BandaTrabajos } from './BandaTrabajos';
import { construirBandasLanding, tonoDeBanda } from './bandasTonos';

export interface BandasLandingPageProps {
  negocio: NegocioPublicoItem | null;
  horarios: readonly HorarioPublicoNegocioItem[];
  galeria: readonly FotoGaleriaPublicaItem[];
  servicios: readonly ServicioPublicoItem[];
  loading: boolean;
  error: string | null;
  onReintentar: () => void;
}

/**
 * Plantilla pública «bandas» (landing `/`): sin barra superior, hero de contraste y bandas
 * que alternan tono automáticamente según las secciones realmente visibles.
 */
export function BandasLandingPage({
  negocio,
  horarios,
  galeria,
  servicios,
  loading,
  error,
  onReintentar,
}: BandasLandingPageProps) {
  const sobreNosotros = negocio?.sobre_nosotros?.trim() || null;
  const listo = !loading && negocio !== null;

  const bandas = construirBandasLanding({
    tieneSobreNosotros: Boolean(sobreNosotros),
    tieneTrabajos: galeria.length > 0,
  });

  return (
    <>
      <main className="flex-1">
        <BandaHero negocio={negocio} />

        {loading && (
          <section className="ui-banda-clara" aria-live="polite">
            <p
              className={`ui-banda-muted ${BANDA_CONTAINER_CLASS} py-10 text-center text-sm font-medium`}
            >
              Cargando horarios e información del local...
            </p>
          </section>
        )}

        {!loading && error && (
          <section className="ui-banda-clara">
            <div className={`${BANDA_CONTAINER_CLASS} py-10`}>
              <div role="alert" className="ui-alert-error">
                <p className="font-semibold">
                  No se pudo cargar la información del local
                </p>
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
            </div>
          </section>
        )}

        {listo && (
          <>
            <BandaServicios
              tono={tonoDeBanda(bandas, 'servicios')}
              servicios={servicios}
            />

            {sobreNosotros && (
              <BandaSobreNosotros
                tono={tonoDeBanda(bandas, 'sobre_nosotros')}
                texto={sobreNosotros}
              />
            )}

            {galeria.length > 0 && (
              <BandaTrabajos
                tono={tonoDeBanda(bandas, 'trabajos')}
                fotos={galeria}
                nombreLocal={negocio.nombre_comercial}
              />
            )}

            <BandaHorariosUbicacion
              tono={tonoDeBanda(bandas, 'horarios_ubicacion')}
              negocio={negocio}
              horarios={horarios}
            />
          </>
        )}
      </main>

      <PublicFooter
        nombreLocal={negocio?.nombre_comercial}
        tonoBanda={listo ? bandas.tonoFooter : 'contraste'}
        contenedorClassName="max-w-6xl px-5 sm:px-8"
      />
    </>
  );
}
