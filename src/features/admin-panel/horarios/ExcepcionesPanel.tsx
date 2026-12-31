import { useCallback, useEffect, useState } from 'react';
import type { UsuarioAutenticadoPublico } from '../../../../shared/schemas/auth';
import type {
  CrearExcepcionAgendaInput,
  ExcepcionAgendaItem,
  TurnoComprometidoItem,
} from '../../../../shared/schemas/excepciones';
import type { PeluqueroActivoResumen } from '../../../../shared/schemas/horarios';
import {
  StatusNotice,
  type StatusNoticeVariant,
} from '../../../components/StatusNotice';
import { ExcepcionFormCard } from './ExcepcionFormCard';
import { ExcepcionItemCard } from './ExcepcionItemCard';
import {
  crearExcepcionAdminApi,
  eliminarExcepcionAdminApi,
  obtenerExcepcionesAdminApi,
} from './excepcionesApi';
import { TurnosComprometidosModal } from './TurnosComprometidosModal';

export interface ExcepcionesPanelProps {
  usuarioActual?: UsuarioAutenticadoPublico;
  peluquerosActivosIniciales?: readonly PeluqueroActivoResumen[];
}

interface ConflictoPendienteState {
  solicitud: CrearExcepcionAgendaInput;
  mensaje: string;
  turnos: TurnoComprometidoItem[];
}

export function ExcepcionesPanel({
  usuarioActual,
  peluquerosActivosIniciales = [],
}: ExcepcionesPanelProps = {}) {
  const esModoPeluquero = usuarioActual?.rol === 'peluquero';
  const peluqueroFijoId = esModoPeluquero ? usuarioActual.id : null;

  const [excepciones, setExcepciones] = useState<ExcepcionAgendaItem[]>([]);
  const [peluquerosActivos, setPeluquerosActivos] = useState<
    readonly PeluqueroActivoResumen[]
  >(peluquerosActivosIniciales);
  const [hoyCordoba, setHoyCordoba] = useState<string>('');
  const [incluirPasadas, setIncluirPasadas] = useState<boolean>(false);

  const [cargando, setCargando] = useState<boolean>(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<boolean>(false);
  const [confirmandoIdBaja, setConfirmandoIdBaja] = useState<string | null>(
    null,
  );
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  const [aviso, setAviso] = useState<{
    variant: StatusNoticeVariant;
    message: string;
  } | null>(null);
  const [avisoSeq, setAvisoSeq] = useState<number>(0);
  const [conflictoPendiente, setConflictoPendiente] =
    useState<ConflictoPendienteState | null>(null);
  const [formResetSeq, setFormResetSeq] = useState<number>(0);

  const dispararAviso = useCallback(
    (variant: StatusNoticeVariant, message: string) => {
      setAviso({ variant, message });
      setAvisoSeq((s) => s + 1);
    },
    [],
  );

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
    setAviso(null);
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
    setAviso(null);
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
    setAviso(null);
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
        <p
          className="text-sm font-medium"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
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
                {esModoPeluquero
                  ? 'Mis excepciones de agenda'
                  : 'Excepciones y cierres de agenda'}
              </h2>
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--color-brand-accent)',
                  color: 'var(--color-brand-accent-fg)',
                }}
              >
                {excepciones.length}{' '}
                {excepciones.length === 1 ? 'vigente' : 'vigentes'}
              </span>
            </div>
            <p
              className="mt-1 text-xs"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {esModoPeluquero
                ? 'Ausencias, vacaciones o recortes puntuales sobre tu jornada en horario de Córdoba (UTC-3). Los cierres generales del local se muestran a modo informativo.'
                : 'Feriados, vacaciones o recortes puntuales en zona horaria de Córdoba (UTC-3). Si existen turnos confirmados en ese rango, el sistema avisará antes de bloquear.'}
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
        peluqueroFijoId={peluqueroFijoId}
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
            onClick={() => {
              setAviso(null);
              setIncluirPasadas((prev) => !prev);
            }}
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
            {excepciones.map((item) => (
              <ExcepcionItemCard
                key={item.id}
                item={item}
                esSoloInformativa={esModoPeluquero && item.es_global}
                pidiendoConfirmar={confirmandoIdBaja === item.id}
                eliminandoEsta={eliminandoId === item.id}
                bloqueoEliminacion={eliminandoId !== null}
                onPedirConfirmar={setConfirmandoIdBaja}
                onConfirmarLevantar={(id) => void handleLevantarExcepcion(id)}
              />
            ))}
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
