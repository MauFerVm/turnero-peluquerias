import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import type {
  CrearExcepcionAgendaInput,
  ExcepcionAgendaItem,
  TurnoComprometidoItem,
} from '../../../../shared/schemas/excepciones';
import type { PeluqueroActivoResumen } from '../../../../shared/schemas/horarios';
import { StatusNotice, type StatusNoticeVariant } from '../../../components/StatusNotice';
import { ExcepcionFormCard } from './ExcepcionFormCard';
import {
  crearExcepcionAdminApi,
  describirRangoFechasAr,
  eliminarExcepcionAdminApi,
  obtenerExcepcionesAdminApi,
} from './excepcionesApi';
import { TurnosComprometidosModal } from './TurnosComprometidosModal';

export interface ExcepcionesPanelProps {
  peluquerosActivosIniciales?: readonly PeluqueroActivoResumen[];
}

interface ConflictoPendienteState {
  solicitud: CrearExcepcionAgendaInput;
  mensaje: string;
  turnos: TurnoComprometidoItem[];
}

const BADGE_GLOBAL_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-accent)',
  borderColor: 'var(--color-brand-accent)',
  color: 'var(--color-brand-accent-fg)',
};

const BADGE_NEUTRO_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-surface)',
  borderColor: 'var(--color-brand-border)',
  color: 'var(--color-brand-text)',
};

const BADGE_DIA_COMPLETO_STYLE: CSSProperties = {
  backgroundColor: 'var(--status-warning-bg)',
  borderColor: 'var(--status-warning-border)',
  color: 'var(--status-warning-text)',
};

export function ExcepcionesPanel({
  peluquerosActivosIniciales = [],
}: ExcepcionesPanelProps = {}) {
  const [excepciones, setExcepciones] = useState<ExcepcionAgendaItem[]>([]);
  const [peluquerosActivos, setPeluquerosActivos] = useState<
    readonly PeluqueroActivoResumen[]
  >(peluquerosActivosIniciales);
  const [hoyCordoba, setHoyCordoba] = useState<string>('');
  const [incluirPasadas, setIncluirPasadas] = useState<boolean>(false);

  const [cargando, setCargando] = useState<boolean>(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<boolean>(false);
  const [confirmandoIdBaja, setConfirmandoIdBaja] = useState<string | null>(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  const [aviso, setAviso] = useState<{ variant: StatusNoticeVariant; message: string } | null>(
    null,
  );
  const [avisoSeq, setAvisoSeq] = useState<number>(0);
  const [conflictoPendiente, setConflictoPendiente] =
    useState<ConflictoPendienteState | null>(null);
  const [formResetSeq, setFormResetSeq] = useState<number>(0);

  const dispararAviso = useCallback((variant: StatusNoticeVariant, message: string) => {
    setAviso({ variant, message });
    setAvisoSeq((s) => s + 1);
  }, []);

  const cargarExcepciones = useCallback(
    async (mostrarPasadas: boolean, signal?: AbortSignal) => {
      try {
        setCargando(true);
        setErrorCarga(null);
        const data = await obtenerExcepcionesAdminApi({
          incluirPasadas: mostrarPasadas,
          signal,
        });
        setExcepciones(data.excepciones);
        setPeluquerosActivos(data.peluqueros_activos);
        setHoyCordoba(data.hoy_cordoba);
      } catch (err) {
        if (signal?.aborted) return;
        setErrorCarga(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las excepciones de agenda.',
        );
      } finally {
        if (!signal?.aborted) setCargando(false);
      }
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void cargarExcepciones(incluirPasadas, controller.signal);
    return () => controller.abort();
  }, [cargarExcepciones, incluirPasadas]);

  async function handleRegistrarExcepcion(
    input: CrearExcepcionAgendaInput,
  ): Promise<boolean> {
    setEnviando(true);
    const resultado = await crearExcepcionAdminApi(input);
    setEnviando(false);

    if (resultado.ok) {
      await cargarExcepciones(incluirPasadas);
      const cancelados = resultado.data.turnos_cancelados_count;
      dispararAviso(
        'success',
        cancelados > 0
          ? `Excepción registrada correctamente (${cancelados} ${
              cancelados === 1 ? 'turno cancelado' : 'turnos cancelados'
            }).`
          : 'Excepción registrada correctamente.',
      );
      return true;
    }

    if (resultado.conflictoTurnos) {
      setConflictoPendiente({
        solicitud: input,
        mensaje: resultado.mensaje,
        turnos: resultado.turnosComprometidos,
      });
      return false;
    }

    dispararAviso('error', resultado.error);
    return false;
  }

  async function handleConfirmarCancelacionYBloqueo() {
    if (!conflictoPendiente) return;
    setEnviando(true);
    const resultado = await crearExcepcionAdminApi({
      ...conflictoPendiente.solicitud,
      confirmar_cancelacion_turnos: true,
    });
    setEnviando(false);

    if (!resultado.ok) {
      setConflictoPendiente(null);
      dispararAviso(
        'error',
        resultado.conflictoTurnos ? resultado.mensaje : resultado.error,
      );
      return;
    }

    setConflictoPendiente(null);
    setFormResetSeq((s) => s + 1);
    await cargarExcepciones(incluirPasadas);
    const cancelados = resultado.data.turnos_cancelados_count;
    dispararAviso(
      'success',
      `Bloqueo aplicado y ${cancelados} ${
        cancelados === 1
          ? 'turno pasado a cancelado por peluquero.'
          : 'turnos pasados a cancelado por peluquero.'
      }`,
    );
  }

  async function handleLevantarExcepcion(id: string) {
    setEliminandoId(id);
    const res = await eliminarExcepcionAdminApi(id);
    setEliminandoId(null);
    setConfirmandoIdBaja(null);

    if (!res.ok) {
      dispararAviso('error', res.error);
      return;
    }

    setExcepciones((prev) => prev.filter((item) => item.id !== id));
    dispararAviso('success', res.data);
  }

  if (cargando && !hoyCordoba) {
    return (
      <div className="ui-card p-8 text-center">
        <p className="text-sm font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
          Cargando excepciones y cierres de agenda...
        </p>
      </div>
    );
  }

  if (errorCarga && !hoyCordoba) {
    return (
      <div role="alert" className="ui-alert-error">
        <p className="font-semibold">No se pudieron cargar las excepciones</p>
        <p className="mt-1">{errorCarga}</p>
        <button
          type="button"
          onClick={() => void cargarExcepciones(incluirPasadas)}
          className="mt-3 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
          style={{ borderColor: 'var(--status-error-border)' }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="ui-card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold tracking-tight">
                Excepciones y cierres de agenda
              </h2>
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--color-brand-accent)',
                  color: 'var(--color-brand-accent-fg)',
                }}
              >
                {excepciones.length} {excepciones.length === 1 ? 'vigente' : 'vigentes'}
              </span>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
              Feriados, vacaciones o recortes puntuales en zona horaria de Córdoba (UTC-3). Si
              existen turnos confirmados en ese rango, el sistema avisará antes de bloquear.
            </p>
          </div>
        </div>

        <StatusNotice
          variant={aviso?.variant ?? 'success'}
          message={aviso?.message ?? null}
          triggerKey={avisoSeq}
          className="mt-4"
          onClose={() => setAviso(null)}
        />
      </div>

      <ExcepcionFormCard
        key={formResetSeq}
        hoyCordoba={hoyCordoba}
        peluquerosActivos={peluquerosActivos}
        enviando={enviando}
        onErrorValidacion={(msg) => dispararAviso('error', msg)}
        onLimpiarAvisos={() => {
          if (aviso) setAviso(null);
        }}
        onRegistrarExcepcion={handleRegistrarExcepcion}
      />

      <section className="ui-card p-4 shadow-sm sm:p-5">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
          style={{ borderColor: 'var(--color-brand-border)' }}
        >
          <h3 className="text-sm font-bold tracking-tight sm:text-base">
            {incluirPasadas
              ? 'Excepciones activas e historial'
              : 'Excepciones vigentes y próximas'}
          </h3>
          <button
            type="button"
            onClick={() => setIncluirPasadas((prev) => !prev)}
            className="ui-btn-secondary px-2.5 py-1 text-xs"
          >
            {incluirPasadas ? 'Ocultar pasadas' : 'Ver también pasadas'}
          </button>
        </div>

        {excepciones.length === 0 ? (
          <p
            className="py-6 text-center text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            No hay excepciones ni cierres registrados para este filtro.
          </p>
        ) : (
          <div className="mt-3.5 space-y-2.5">
            {excepciones.map((item) => {
              const pidiendoConfirmar = confirmandoIdBaja === item.id;
              const eliminandoEsta = eliminandoId === item.id;
              const etiquetaAlcance = item.es_global
                ? 'Todo el local'
                : item.peluquero
                  ? `${item.peluquero.nombre} ${item.peluquero.apellido}`.trim()
                  : 'Profesional';

              return (
                <article
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  style={{
                    backgroundColor: 'var(--color-brand-bg)',
                    borderColor: 'var(--color-brand-border)',
                  }}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                        style={item.es_global ? BADGE_GLOBAL_STYLE : BADGE_NEUTRO_STYLE}
                      >
                        {etiquetaAlcance}
                      </span>

                      <span className="text-sm font-bold">
                        {describirRangoFechasAr(item.fecha_inicio, item.fecha_fin)}
                      </span>

                      <span
                        className="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold"
                        style={
                          item.es_dia_completo ? BADGE_DIA_COMPLETO_STYLE : BADGE_NEUTRO_STYLE
                        }
                      >
                        {item.es_dia_completo
                          ? 'Día completo'
                          : `${item.hora_inicio}–${item.hora_fin}`}
                      </span>
                    </div>

                    {item.motivo && (
                      <p className="text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
                        Motivo: {item.motivo}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {pidiendoConfirmar ? (
                      <>
                        <button
                          type="button"
                          disabled={eliminandoEsta}
                          onClick={() => void handleLevantarExcepcion(item.id)}
                          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-90 disabled:opacity-60"
                          style={{
                            backgroundColor: 'var(--status-error-bg)',
                            borderColor: 'var(--status-error-border)',
                            color: 'var(--status-error-text)',
                          }}
                        >
                          {eliminandoEsta ? 'Levantando...' : 'Confirmar baja'}
                        </button>
                        <button
                          type="button"
                          disabled={eliminandoEsta}
                          onClick={() => setConfirmandoIdBaja(null)}
                          className="ui-btn-secondary px-2.5 py-1.5 text-xs"
                        >
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={eliminandoId !== null}
                        onClick={() => setConfirmandoIdBaja(item.id)}
                        className="ui-btn-secondary px-3 py-1.5 text-xs"
                      >
                        Levantar
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {conflictoPendiente && (
        <TurnosComprometidosModal
          solicitudPendiente={conflictoPendiente.solicitud}
          turnos={conflictoPendiente.turnos}
          mensajeConflicto={conflictoPendiente.mensaje}
          peluquerosActivos={peluquerosActivos}
          confirmando={enviando}
          onCancelarModal={() => setConflictoPendiente(null)}
          onConfirmarBloqueo={() => void handleConfirmarCancelacionYBloqueo()}
        />
      )}
    </div>
  );
}
