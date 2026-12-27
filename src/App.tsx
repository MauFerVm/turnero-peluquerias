import { useCallback, useEffect, useState } from 'react';
import type {
  FotoGaleriaPublicaItem,
  HorarioPublicoNegocioItem,
  NegocioPublicoItem,
  ServicioPublicoItem,
} from '../shared/schemas/negocio';
import { PublicFooter } from './components/PublicFooter';
import { SitioSuspendido } from './components/SitioSuspendido';
import { currentSiteConfig } from './config/siteConfig';
import { PanelLayout } from './features/admin-panel/PanelLayout';
import { AccesoPage } from './features/auth/AccesoPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import {
  PublicLandingPage,
  RUTA_RESERVA_PUBLICA,
} from './features/public-booking/PublicLandingPage';
import { navigate, usePathname } from './lib/router';

interface NegocioApiResponse {
  ok: boolean;
  suspendido?: boolean;
  mensaje?: string;
  negocio?: NegocioPublicoItem;
  horarios?: HorarioPublicoNegocioItem[];
  galeria?: FotoGaleriaPublicaItem[];
  servicios?: ServicioPublicoItem[];
  error?: string;
}

function esRutaAutogestionTurno(pathname: string): boolean {
  return /^\/turno\/[^/]+$/.test(pathname);
}

function esRutaAccesoOculto(pathname: string): boolean {
  return pathname === '/acceso';
}

function esRutaPanelInterno(pathname: string): boolean {
  return pathname === '/panel' || pathname.startsWith('/panel/');
}

function esRutaReservaPublica(pathname: string): boolean {
  return pathname === RUTA_RESERVA_PUBLICA;
}

export function App() {
  const pathname = usePathname();
  const [negocio, setNegocio] = useState<NegocioPublicoItem | null>(null);
  const [horarios, setHorarios] = useState<HorarioPublicoNegocioItem[]>([]);
  const [galeria, setGaleria] = useState<FotoGaleriaPublicaItem[]>([]);
  const [servicios, setServicios] = useState<ServicioPublicoItem[]>([]);
  const [suspendido, setSuspendido] = useState(false);
  const [mensajeSuspension, setMensajeSuspension] = useState<string | undefined>(
    undefined,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargarNegocio = useCallback(async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch('/api/public/negocio', {
        signal,
        headers: { Accept: 'application/json' },
      });

      const data = (await response.json()) as NegocioApiResponse;

      if (!response.ok || !data.ok) {
        throw new Error(data.error ?? `Error HTTP ${response.status}`);
      }

      if (data.suspendido) {
        setSuspendido(true);
        setMensajeSuspension(data.mensaje);
        setNegocio(null);
        setHorarios([]);
        setGaleria([]);
        setServicios([]);
        return;
      }

      if (!data.negocio) {
        throw new Error('No se recibieron datos del negocio.');
      }

      setSuspendido(false);
      setNegocio(data.negocio);
      setHorarios(data.horarios ?? []);
      setGaleria(data.galeria ?? []);
      setServicios(data.servicios ?? []);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la información del local.',
      );
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void cargarNegocio(controller.signal);
    return () => controller.abort();
  }, [cargarNegocio]);

  // Cuando el negocio está en estado `pausado` o `baja`, bloqueamos toda la web
  // pública, `/acceso` y `/panel` con la pantalla neutra, dejando libre únicamente
  // `/turno/:token` (consulta y cancelación, que se completará en el Paso 7).
  if (!loading && suspendido && !esRutaAutogestionTurno(pathname)) {
    return <SitioSuspendido mensaje={mensajeSuspension} />;
  }

  // Vista oculta `/acceso` (sin enlaces visibles desde el sitio público)
  if (!loading && !error && !suspendido && esRutaAccesoOculto(pathname)) {
    return <AccesoPage />;
  }

  // Panel interno protegido `/panel` y sub-rutas `/panel/*`
  if (!loading && !error && !suspendido && esRutaPanelInterno(pathname)) {
    return (
      <ProtectedRoute>
        {(usuario, onLogout) => (
          <PanelLayout usuario={usuario} onLogout={onLogout} />
        )}
      </ProtectedRoute>
    );
  }

  const nombreLocal =
    negocio?.nombre_comercial?.trim() || currentSiteConfig.nombreComercial;

  return (
    <div className="flex min-h-screen flex-col">
      {esRutaAutogestionTurno(pathname) ? (
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12">
          <section className="ui-card p-6 shadow-sm">
            <h1 className="text-lg font-bold">Autogestión de turno</h1>
            <p
              className="mt-1.5 text-sm"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              La consulta, reprogramación y cancelación por enlace seguro (
              <code>/turno/:token</code>) se conectará en el Paso 7.
            </p>
          </section>
        </main>
      ) : esRutaReservaPublica(pathname) ? (
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12">
          <section className="ui-card p-6 text-center shadow-sm sm:p-8">
            <span
              className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--color-brand-accent)',
                color: 'var(--color-brand-accent-fg)',
              }}
            >
              Reserva online · {nombreLocal}
            </span>
            <h1 className="mt-3 text-xl font-bold tracking-tight sm:text-2xl">
              Asistente de reserva de turnos
            </h1>
            <p
              className="mt-2 text-sm"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              El flujo interactivo de reserva en 5 pasos se conectará en el
              sub-paso 6.3.
            </p>
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="ui-btn-secondary"
              >
                ← Volver al inicio
              </button>
            </div>
          </section>
        </main>
      ) : (
        <PublicLandingPage
          negocio={negocio}
          horarios={horarios}
          galeria={galeria}
          servicios={servicios}
          loading={loading}
          error={error}
          onReintentar={() => void cargarNegocio()}
        />
      )}

      {!esRutaAutogestionTurno(pathname) && (
        <PublicFooter nombreLocal={negocio?.nombre_comercial} />
      )}
    </div>
  );
}
