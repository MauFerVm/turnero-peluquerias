import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  FotoGaleriaPublicaItem,
  HorarioPublicoNegocioItem,
  NegocioPublicoItem,
  ServicioPublicoItem,
} from '../shared/schemas/negocio';
import { PublicFooter } from './components/PublicFooter';
import { SitioSuspendido } from './components/SitioSuspendido';
import { PanelLayout } from './features/admin-panel/PanelLayout';
import { AccesoPage } from './features/auth/AccesoPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { PublicBookingPage } from './features/public-booking/PublicBookingPage';
import {
  PublicLandingPage,
  RUTA_RESERVA_PUBLICA,
} from './features/public-booking/PublicLandingPage';
import { TurnoAutogestionPage } from './features/self-service/TurnoAutogestionPage';
import { navigate, usePathname } from './lib/router';
import { usePlantillaLanding } from './lib/plantillaLanding';
import { BandasLandingPage } from './features/public-landing/bandas/BandasLandingPage';

interface NegocioApiResponse {
  ok: boolean;
  suspendido?: boolean;
  mensaje?: string;
  negocio?: NegocioPublicoItem;
  horarios?: HorarioPublicoNegocioItem[];
  galeria?: FotoGaleriaPublicaItem[];
  servicios?: ServicioPublicoItem[];
  total_peluqueros_activos?: number;
  error?: string;
}

function extraerTokenAutogestion(pathname: string): string | null {
  const match = /^\/turno\/([^/]+)$/.exec(pathname);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function esRutaAutogestionTurno(pathname: string): boolean {
  return extraerTokenAutogestion(pathname) !== null;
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

function esRutaConocidaSpa(pathname: string): boolean {
  return (
    pathname === '/' ||
    esRutaReservaPublica(pathname) ||
    esRutaAutogestionTurno(pathname) ||
    esRutaAccesoOculto(pathname) ||
    esRutaPanelInterno(pathname)
  );
}

export function App() {
  const pathname = usePathname();
  const [negocio, setNegocio] = useState<NegocioPublicoItem | null>(null);
  const [horarios, setHorarios] = useState<HorarioPublicoNegocioItem[]>([]);
  const [galeria, setGaleria] = useState<FotoGaleriaPublicaItem[]>([]);
  const [servicios, setServicios] = useState<ServicioPublicoItem[]>([]);
  const [totalPeluquerosActivos, setTotalPeluquerosActivos] = useState(0);
  const [suspendido, setSuspendido] = useState(false);
  const [mensajeSuspension, setMensajeSuspension] = useState<string | undefined>(
    undefined,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const estabaEnPanelRef = useRef(esRutaPanelInterno(pathname));
  const { plantilla, resuelta: plantillaResuelta } = usePlantillaLanding(
    negocio?.plantilla_landing,
  );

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
        setTotalPeluquerosActivos(0);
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
      setTotalPeluquerosActivos(data.total_peluqueros_activos ?? 0);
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
    if (pathname === '/panel/mi-agenda') {
      navigate('/panel/agenda', { replace: true });
      return;
    }
    if (!esRutaConocidaSpa(pathname)) {
      navigate('/', { replace: true });
    }
  }, [pathname]);

  useEffect(() => {
    const controller = new AbortController();
    void cargarNegocio(controller.signal);
    return () => controller.abort();
  }, [cargarNegocio]);

  // Al volver del panel interno hacia la web pública en la misma pestaña, recargamos
  // los datos públicos para reflejar cambios en galería, servicios u horarios al instante.
  useEffect(() => {
    const ahoraEnPanel = esRutaPanelInterno(pathname);
    if (estabaEnPanelRef.current && !ahoraEnPanel) {
      const controller = new AbortController();
      void cargarNegocio(controller.signal);
      estabaEnPanelRef.current = false;
      return () => controller.abort();
    }
    estabaEnPanelRef.current = ahoraEnPanel;
  }, [pathname, cargarNegocio]);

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

  const tokenAutogestion = extraerTokenAutogestion(pathname);
  const esperandoPlantilla = loading && !plantillaResuelta;
  const esLandingBandas =
    plantilla === 'bandas' &&
    tokenAutogestion === null &&
    !esRutaReservaPublica(pathname);

  const placeholderPlantilla = (
    <main className="flex flex-1 items-center justify-center px-4" aria-busy="true">
      <p className="text-sm font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
        Cargando...
      </p>
    </main>
  );

  return (
    <div className="flex min-h-screen flex-col">
      {tokenAutogestion !== null ? (
        <TurnoAutogestionPage
          token={tokenAutogestion}
          negocioPublico={negocio}
          horariosNegocio={horarios}
        />
      ) : esRutaReservaPublica(pathname) ? (
        esperandoPlantilla ? (
          placeholderPlantilla
        ) : (
          <PublicBookingPage
            plantilla={plantilla}
            negocio={negocio}
            horarios={horarios}
            servicios={servicios}
            totalPeluquerosActivos={totalPeluquerosActivos}
            loading={loading}
            error={error}
            onReintentar={() => void cargarNegocio()}
          />
        )
      ) : esperandoPlantilla ? (
        placeholderPlantilla
      ) : esLandingBandas ? (
        <BandasLandingPage
          negocio={negocio}
          horarios={horarios}
          galeria={galeria}
          servicios={servicios}
          loading={loading}
          error={error}
          onReintentar={() => void cargarNegocio()}
        />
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

      {!esRutaAutogestionTurno(pathname) && !esLandingBandas && (
        <PublicFooter nombreLocal={negocio?.nombre_comercial} />
      )}
    </div>
  );
}
