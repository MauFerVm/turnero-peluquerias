import { useEffect, useMemo, useState } from 'react';
import type {
  DisponibilidadPublicaData,
  SlotPublicoDisponible,
} from '../../../shared/schemas/disponibilidad';
import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import type { HorarioPublicoNegocioItem } from '../../../shared/schemas/negocio';
import type {
  ReprogramacionTurnoAutogestionData,
  TurnoAutogestionItem,
} from '../../../shared/schemas/turnosAutogestion';
import type { StatusNoticeVariant } from '../../components/StatusNotice';
import {
  formatearFechaHumanaArgentina,
  obtenerHoyCordobaFrontend,
} from '../../lib/fechasCordoba';
import {
  fetchDisponibilidadPublica,
  type PreferenciaProfesional,
} from '../public-booking/reservaPublicaApi';
import { SelectorFechaHorario } from '../public-booking/SelectorFechaHorario';
import { reprogramarTurnoPorTokenApi } from './autogestionApi';

export interface ReprogramarTurnoPanelProps {
  tokenActual: string;
  turno: TurnoAutogestionItem;
  horariosNegocio: readonly HorarioPublicoNegocioItem[];
  onCerrar: () => void;
  onMostrarAviso: (
    variant: StatusNoticeVariant,
    mensaje: string,
    titulo?: string,
  ) => void;
  onLimpiarAviso: () => void;
  onReprogramadoExitoso: (data: ReprogramacionTurnoAutogestionData) => void;
  onTokenExpirado: () => void;
  onSitioSuspendido: (mensaje?: string) => void;
  onRecargarTurno: () => void;
}

export function ReprogramarTurnoPanel({
  tokenActual,
  turno,
  horariosNegocio,
  onCerrar,
  onMostrarAviso,
  onLimpiarAviso,
  onReprogramadoExitoso,
  onTokenExpirado,
  onSitioSuspendido,
  onRecargarTurno,
}: ReprogramarTurnoPanelProps) {
  const hoyCordoba = useMemo(() => obtenerHoyCordobaFrontend(), []);
  const fechaInicial = turno.fecha >= hoyCordoba ? turno.fecha : hoyCordoba;

  const [fechaSeleccionada, setFechaSeleccionada] = useState(fechaInicial);
  const [preferenciaProfesional, setPreferenciaProfesional] =
    useState<PreferenciaProfesional>(turno.peluquero.id);
  const [peluquerosHabilitados, setPeluquerosHabilitados] = useState<
    PeluqueroActivoResumen[]
  >([turno.peluquero]);
  const [disponibilidad, setDisponibilidad] =
    useState<DisponibilidadPublicaData | null>(null);
  const [cargandoSlots, setCargandoSlots] = useState(true);
  const [errorSlots, setErrorSlots] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [slotElegido, setSlotElegido] = useState<SlotPublicoDisponible | null>(
    null,
  );
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setCargandoSlots(true);
    setErrorSlots(null);

    fetchDisponibilidadPublica({
      fecha: fechaSeleccionada,
      servicioId: turno.servicio.id,
      peluqueroId: preferenciaProfesional,
      excluirToken: tokenActual,
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        setPeluquerosHabilitados(data.peluqueros_habilitados);
        setDisponibilidad(data);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        // Si el profesional original dejó de estar activo/habilitado para este servicio,
        // reintentamos automáticamente con "cualquiera".
        if (preferenciaProfesional !== 'cualquiera') {
          setPreferenciaProfesional('cualquiera');
          return;
        }
        setErrorSlots(
          err instanceof Error
            ? err.message
            : 'No se pudo consultar la disponibilidad.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCargandoSlots(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    fechaSeleccionada,
    preferenciaProfesional,
    refreshTick,
    tokenActual,
    turno.servicio.id,
  ]);

  function handleCambiarProfesional(nuevaPref: PreferenciaProfesional) {
    onLimpiarAviso();
    setPreferenciaProfesional(nuevaPref);
    setSlotElegido(null);
  }

  function handleCambiarFecha(nuevaFecha: string) {
    if (nuevaFecha < hoyCordoba) return;
    onLimpiarAviso();
    setFechaSeleccionada(nuevaFecha);
    setSlotElegido(null);
  }

  async function handleConfirmarReprogramacion() {
    if (!slotElegido || enviando) return;
    onLimpiarAviso();
    setEnviando(true);

    try {
      const res = await reprogramarTurnoPorTokenApi(tokenActual, {
        fecha: fechaSeleccionada,
        hora_inicio: slotElegido.hora_inicio,
        peluquero_id:
          preferenciaProfesional === 'cualquiera'
            ? null
            : preferenciaProfesional,
      });

      if (res.ok) {
        onReprogramadoExitoso(res.data);
        return;
      }

      if (res.status === 503 || res.raw?.codigo === 'SITIO_SUSPENDIDO') {
        onSitioSuspendido(res.error);
        return;
      }

      if (
        res.status === 404 ||
        res.status === 410 ||
        res.raw?.codigo === 'TOKEN_INVALIDO_O_EXPIRADO'
      ) {
        onTokenExpirado();
        return;
      }

      if (res.status === 409 || res.raw?.codigo === 'HORARIO_NO_DISPONIBLE') {
        setSlotElegido(null);
        setRefreshTick((prev) => prev + 1);
        onMostrarAviso(
          'warning',
          `${res.error} Actualizamos los horarios disponibles de la fecha para que elijas otro.`,
          'Horario recién ocupado',
        );
        return;
      }

      if (res.status === 403 || res.status === 422) {
        onMostrarAviso('error', res.error, 'No se pudo reprogramar');
        onRecargarTurno();
        return;
      }

      onMostrarAviso('error', res.error, 'No se pudo reprogramar');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section
      aria-label="Panel de reprogramación"
      className="ui-card space-y-5 p-5 shadow-sm sm:p-6"
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b pb-3.5"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div>
          <h2 className="text-base font-bold tracking-tight sm:text-lg">
            Elegí el nuevo día y horario
          </h2>
          <p
            className="mt-0.5 text-xs sm:text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Tu turno actual no se modifica hasta que confirmes el cambio.
          </p>
        </div>

        <button
          type="button"
          disabled={enviando}
          onClick={onCerrar}
          className="ui-btn-secondary py-1.5 text-xs"
        >
          Cerrar
        </button>
      </div>

      {/* Selector de profesional solo cuando hay 2+ profesionales habilitados */}
      {peluquerosHabilitados.length >= 2 && (
        <div className="space-y-2">
          <span className="ui-label">Profesional</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={enviando}
              onClick={() => handleCambiarProfesional('cualquiera')}
              className="cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-95 disabled:opacity-60"
              style={
                preferenciaProfesional === 'cualquiera'
                  ? {
                      backgroundColor: 'var(--color-brand-primary)',
                      borderColor: 'var(--color-brand-accent)',
                      color: 'var(--color-brand-primary-fg)',
                    }
                  : {
                      backgroundColor: 'var(--color-brand-bg)',
                      borderColor: 'var(--color-brand-border)',
                      color: 'var(--color-brand-text)',
                    }
              }
            >
              ★ Cualquiera disponible
            </button>

            {peluquerosHabilitados.map((p) => {
              const activo = preferenciaProfesional === p.id;
              const esActual = p.id === turno.peluquero.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={enviando}
                  onClick={() => handleCambiarProfesional(p.id)}
                  className="cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-95 disabled:opacity-60"
                  style={
                    activo
                      ? {
                          backgroundColor: 'var(--color-brand-primary)',
                          borderColor: 'var(--color-brand-accent)',
                          color: 'var(--color-brand-primary-fg)',
                        }
                      : {
                          backgroundColor: 'var(--color-brand-bg)',
                          borderColor: 'var(--color-brand-border)',
                          color: 'var(--color-brand-text)',
                        }
                  }
                >
                  {p.nombre} {p.apellido}
                  {esActual ? ' (actual)' : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <SelectorFechaHorario
        idInputFecha="reprogramar-fecha-input"
        servicioNombre={turno.servicio.nombre}
        preferenciaProfesional={preferenciaProfesional}
        peluquerosHabilitados={peluquerosHabilitados}
        horariosNegocio={horariosNegocio}
        hoyCordoba={hoyCordoba}
        fechaSeleccionada={fechaSeleccionada}
        horaSeleccionada={slotElegido?.hora_inicio ?? null}
        slots={disponibilidad?.slots ?? []}
        motivoSinDisponibilidad={
          disponibilidad?.motivo_sin_disponibilidad ?? null
        }
        cargandoSlots={cargandoSlots}
        errorSlots={errorSlots}
        deshabilitado={enviando}
        onCambiarFecha={handleCambiarFecha}
        onSeleccionarSlot={(slot) => {
          onLimpiarAviso();
          setSlotElegido(slot);
        }}
        onCambiarACualquiera={() => handleCambiarProfesional('cualquiera')}
        onReintentarSlots={() => setRefreshTick((prev) => prev + 1)}
      />

      {slotElegido && (
        <div
          className="flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
          style={{
            backgroundColor:
              'color-mix(in srgb, var(--color-brand-accent) 12%, var(--color-brand-surface))',
            borderColor: 'var(--color-brand-accent)',
          }}
        >
          <div className="text-xs sm:text-sm">
            <span className="ui-label">Nuevo horario seleccionado</span>
            <p className="mt-0.5 font-bold">
              {formatearFechaHumanaArgentina(fechaSeleccionada)} ·{' '}
              <span className="font-mono">
                {slotElegido.hora_inicio} a {slotElegido.hora_fin} hs
              </span>
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              disabled={enviando}
              onClick={() => setSlotElegido(null)}
              className="ui-btn-secondary py-2 text-xs"
            >
              Elegir otra hora
            </button>
            <button
              type="button"
              disabled={enviando}
              onClick={() => void handleConfirmarReprogramacion()}
              className="ui-btn-primary py-2 text-xs font-bold sm:px-5"
            >
              {enviando ? 'Reprogramando...' : 'Confirmar reprogramación'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
