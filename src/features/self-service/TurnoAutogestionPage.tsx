import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  HorarioPublicoNegocioItem,
  NegocioPublicoItem,
} from '../../../shared/schemas/negocio';
import type {
  ReprogramacionTurnoAutogestionData,
  TurnoAutogestionData,
  TurnoAutogestionItem,
} from '../../../shared/schemas/turnosAutogestion';
import { SitioSuspendido } from '../../components/SitioSuspendido';
import {
  StatusNotice,
  type StatusNoticeVariant,
} from '../../components/StatusNotice';
import { currentSiteConfig } from '../../config/siteConfig';
import { navigate } from '../../lib/router';
import { RUTA_RESERVA_PUBLICA } from '../public-booking/PublicLandingPage';
import {
  AutogestionEnlaceExpiradoCard,
  AutogestionTurnoCanceladoCard,
  BannerTurnoReprogramado,
} from './AutogestionEstadosEspeciales';
import {
  cancelarTurnoPorTokenApi,
  consultarTurnoPorTokenApi,
} from './autogestionApi';
import { ReprogramarTurnoPanel } from './ReprogramarTurnoPanel';
import { TurnoDetalleCard } from './TurnoDetalleCard';

export interface TurnoAutogestionPageProps {
  token: string;
  negocioPublico: NegocioPublicoItem | null;
  horariosNegocio: readonly HorarioPublicoNegocioItem[];
}

type EstadoVistaAutogestion =
  | { fase: 'cargando' }
  | { fase: 'sitio_suspendido'; mensaje: string }
  | { fase: 'token_expirado' }
  | { fase: 'error'; mensaje: string }
  | { fase: 'activo'; datos: TurnoAutogestionData }
  | {
      fase: 'cancelado';
      turnoCancelado: TurnoAutogestionItem;
      nombreLocal: string;
      negocioPausado: boolean;
    };

interface NoticeState {
  variant: StatusNoticeVariant;
  title?: string;
  message: string;
  triggerKey: number;
}

export function TurnoAutogestionPage({
  token,
  negocioPublico,
  horariosNegocio,
}: TurnoAutogestionPageProps) {
  const [vista, setVista] = useState<EstadoVistaAutogestion>({
    fase: 'cargando',
  });
  const [panelReprogramarAbierto, setPanelReprogramarAbierto] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [reprogramacionReciente, setReprogramacionReciente] = useState<{
    rutaAutogestion: string;
    correoEnviado: boolean;
  } | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  // Evita recargar con parpadeo cuando rotamos la URL con `replace` tras reprogramar
  const tokenHidratadoLocalmenteRef = useRef<string | null>(null);

  const mostrarAviso = useCallback(
    (variant: StatusNoticeVariant, message: string, title?: string) => {
      setNotice((prev) => ({
        variant,
        title,
        message,
        triggerKey: (prev?.triggerKey ?? 0) + 1,
      }));
    },
    [],
  );

  const limpiarAviso = useCallback(() => setNotice(null), []);

  const cargarTurno = useCallback(
    async (
      tokenConsulta: string,
      options?: { silencioso?: boolean; signal?: AbortSignal },
    ) => {
      if (!options?.silencioso) {
        setVista({ fase: 'cargando' });
      }

      const resultado = await consultarTurnoPorTokenApi(
        tokenConsulta,
        options?.signal,
      );
      if (options?.signal?.aborted) return;

      switch (resultado.tipo) {
        case 'sitio_suspendido':
          setVista({ fase: 'sitio_suspendido', mensaje: resultado.mensaje });
          return;
        case 'token_expirado':
          setVista({ fase: 'token_expirado' });
          return;
        case 'error':
          if (!options?.silencioso) {
            setVista({ fase: 'error', mensaje: resultado.mensaje });
          }
          return;
        case 'ok':
          setVista({ fase: 'activo', datos: resultado.data });
          return;
      }
    },
    [],
  );

  useEffect(() => {
    if (tokenHidratadoLocalmenteRef.current === token) {
      return;
    }
    setPanelReprogramarAbierto(false);
    setReprogramacionReciente(null);
    limpiarAviso();

    const controller = new AbortController();
    void cargarTurno(token, { signal: controller.signal });
    return () => controller.abort();
  }, [cargarTurno, limpiarAviso, token]);

  if (vista.fase === 'sitio_suspendido') {
    return <SitioSuspendido mensaje={vista.mensaje} />;
  }

  const nombreLocalVisible =
    (vista.fase === 'activo' ? vista.datos.negocio.nombre_comercial : null) ||
    (vista.fase === 'cancelado' ? vista.nombreLocal : null) ||
    negocioPublico?.nombre_comercial?.trim() ||
    currentSiteConfig.nombreComercial;

  const esNegocioPausado =
    vista.fase === 'activo'
      ? vista.datos.negocio_pausado
      : vista.fase === 'cancelado'
        ? vista.negocioPausado
        : false;

  async function handleConfirmarCancelacion() {
    if (vista.fase !== 'activo' || cancelando) return;
    limpiarAviso();
    setCancelando(true);
    const datosActuales = vista.datos;

    try {
      const res = await cancelarTurnoPorTokenApi(token);
      if (res.ok) {
        setPanelReprogramarAbierto(false);
        setReprogramacionReciente(null);
        setVista({
          fase: 'cancelado',
          turnoCancelado: datosActuales.turno,
          nombreLocal: datosActuales.negocio.nombre_comercial,
          negocioPausado: datosActuales.negocio_pausado,
        });
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      if (res.status === 503 || res.raw?.codigo === 'SITIO_SUSPENDIDO') {
        setVista({ fase: 'sitio_suspendido', mensaje: res.error });
        return;
      }

      if (
        res.status === 404 ||
        res.status === 410 ||
        res.raw?.codigo === 'TOKEN_INVALIDO_O_EXPIRADO'
      ) {
        setVista({ fase: 'token_expirado' });
        return;
      }

      mostrarAviso('error', res.error, 'No se pudo cancelar el turno');
      void cargarTurno(token, { silencioso: true });
    } finally {
      setCancelando(false);
    }
  }

  function handleReprogramadoExitoso(res: ReprogramacionTurnoAutogestionData) {
    limpiarAviso();
    setPanelReprogramarAbierto(false);
    tokenHidratadoLocalmenteRef.current = res.token_autogestion;

    setVista((prev) => {
      if (prev.fase !== 'activo') return prev;
      const restantes = Math.max(0, prev.datos.reprogramaciones_restantes - 1);
      const llegoAlTope = restantes === 0;
      return {
        fase: 'activo',
        datos: {
          ...prev.datos,
          turno: res.turno,
          reprogramaciones_restantes: restantes,
          puede_reprogramar:
            !llegoAlTope &&
            !prev.datos.negocio_pausado &&
            prev.datos.puede_cancelar,
          motivo_restriccion_reprogramacion: llegoAlTope
            ? 'MAX_REPROGRAMACIONES_ALCANZADO'
            : prev.datos.motivo_restriccion_reprogramacion,
        },
      };
    });

    setReprogramacionReciente({
      rutaAutogestion: res.ruta_autogestion,
      correoEnviado: res.correo_enviado,
    });

    navigate(res.ruta_autogestion, { replace: true });
    void cargarTurno(res.token_autogestion, { silencioso: true });

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-4 px-4 py-6 sm:px-6 sm:py-10">
      <header className="ui-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 shadow-sm sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={currentSiteConfig.logoUrl}
            alt={nombreLocalVisible}
            className="h-10 w-10 shrink-0 rounded-xl border p-0.5"
            style={{
              backgroundColor: 'var(--color-brand-surface)',
              borderColor: 'var(--color-brand-border)',
            }}
          />
          <div className="min-w-0">
            <span
              className="text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-accent)' }}
            >
              Autogestión de turno
            </span>
            <h1 className="truncate text-base font-bold tracking-tight sm:text-lg">
              {nombreLocalVisible}
            </h1>
          </div>
        </div>

        {!esNegocioPausado && (
          <button
            type="button"
            onClick={() => navigate('/')}
            className="ui-btn-secondary py-1.5 text-xs sm:text-sm"
          >
            ← Volver al inicio
          </button>
        )}
      </header>

      <StatusNotice
        variant={notice?.variant ?? 'error'}
        title={notice?.title}
        message={notice?.message ?? null}
        triggerKey={notice?.triggerKey}
        onClose={limpiarAviso}
      />

      {vista.fase === 'cargando' && (
        <section className="ui-card p-6 text-center shadow-sm">
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Verificando tu enlace de autogestión...
          </p>
        </section>
      )}

      {vista.fase === 'error' && (
        <section role="alert" className="ui-alert-error">
          <p className="font-semibold">No pudimos consultar tu turno</p>
          <p className="mt-1">{vista.mensaje}</p>
          <button
            type="button"
            onClick={() => void cargarTurno(token)}
            className="mt-3 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--status-error-border)' }}
          >
            Reintentar
          </button>
        </section>
      )}

      {vista.fase === 'token_expirado' && (
        <AutogestionEnlaceExpiradoCard
          nombreLocal={nombreLocalVisible}
          whatsappNegocio={negocioPublico?.whatsapp ?? null}
          onVolverInicio={() => navigate('/')}
        />
      )}

      {vista.fase === 'cancelado' && (
        <AutogestionTurnoCanceladoCard
          turno={vista.turnoCancelado}
          nombreLocal={vista.nombreLocal}
          negocioPausado={vista.negocioPausado}
          onSacarNuevoTurno={() => navigate(RUTA_RESERVA_PUBLICA)}
          onVolverInicio={() => navigate('/')}
        />
      )}

      {vista.fase === 'activo' && (
        <>
          {reprogramacionReciente && (
            <BannerTurnoReprogramado
              rutaAutogestion={reprogramacionReciente.rutaAutogestion}
              correoEnviado={reprogramacionReciente.correoEnviado}
            />
          )}

          <TurnoDetalleCard
            datos={vista.datos}
            panelReprogramacionAbierto={panelReprogramarAbierto}
            cancelando={cancelando}
            onAlternarReprogramacion={() => {
              limpiarAviso();
              setPanelReprogramarAbierto((prev) => !prev);
            }}
            onConfirmarCancelacion={handleConfirmarCancelacion}
          />

          {panelReprogramarAbierto &&
            vista.datos.puede_reprogramar &&
            !vista.datos.negocio_pausado && (
              <ReprogramarTurnoPanel
                tokenActual={token}
                turno={vista.datos.turno}
                horariosNegocio={horariosNegocio}
                onCerrar={() => {
                  limpiarAviso();
                  setPanelReprogramarAbierto(false);
                }}
                onMostrarAviso={mostrarAviso}
                onLimpiarAviso={limpiarAviso}
                onReprogramadoExitoso={handleReprogramadoExitoso}
                onTokenExpirado={() => setVista({ fase: 'token_expirado' })}
                onSitioSuspendido={(msg) =>
                  setVista({
                    fase: 'sitio_suspendido',
                    mensaje: msg ?? 'Sitio temporalmente suspendido',
                  })
                }
                onRecargarTurno={() =>
                  void cargarTurno(token, { silencioso: true })
                }
              />
            )}
        </>
      )}
    </main>
  );
}
