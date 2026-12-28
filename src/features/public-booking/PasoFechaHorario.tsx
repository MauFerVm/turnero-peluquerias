import { useMemo } from 'react';
import type {
  MotivoSinDisponibilidad,
  SlotPublicoDisponible,
} from '../../../shared/schemas/disponibilidad';
import {
  NOMBRES_DIA_SEMANA,
  type PeluqueroActivoResumen,
} from '../../../shared/schemas/horarios';
import type {
  HorarioPublicoNegocioItem,
  ServicioPublicoItem,
} from '../../../shared/schemas/negocio';
import {
  formatearFechaHumanaArgentina,
  generarDiasRapidosReserva,
  obtenerDiaSemanaDeFechaIso,
} from '../../lib/fechasCordoba';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../lib/moneda';
import type { PreferenciaProfesional } from './reservaPublicaApi';

export interface PasoFechaHorarioProps {
  servicio: ServicioPublicoItem;
  totalPeluquerosActivos: number;
  preferenciaProfesional: PreferenciaProfesional;
  peluquerosHabilitados: readonly PeluqueroActivoResumen[];
  horariosNegocio: readonly HorarioPublicoNegocioItem[];
  hoyCordoba: string;
  fechaSeleccionada: string;
  horaSeleccionada: string | null;
  slots: readonly SlotPublicoDisponible[];
  motivoSinDisponibilidad: MotivoSinDisponibilidad | null;
  cargandoSlots: boolean;
  errorSlots: string | null;
  onCambiarFecha: (nuevaFechaIso: string) => void;
  onSeleccionarSlot: (slot: SlotPublicoDisponible) => void;
  onCambiarACualquiera: () => void;
  onReintentarSlots: () => void;
  onVolverPasoAnterior: () => void;
}

function resolverMensajeSinDisponibilidad(params: {
  motivo: MotivoSinDisponibilidad | null;
  esDiaCerradoEnNegocio: boolean;
  nombreDiaSeleccionado: string;
  nombreProfesionalElegido: string | null;
}): { titulo: string; detalle: string } {
  const motivoEfectivo: MotivoSinDisponibilidad =
    params.motivo ??
    (params.esDiaCerradoEnNegocio ? 'DIA_HABITUAL_CERRADO' : 'SIN_CUPOS');

  switch (motivoEfectivo) {
    case 'DIA_HABITUAL_CERRADO':
      return {
        titulo: `El local no atiende habitualmente los ${params.nombreDiaSeleccionado.toLowerCase()}.`,
        detalle: 'Seleccioná otro día abierto arriba para ver los turnos libres.',
      };
    case 'LOCAL_CERRADO_EXCEPCION':
      return {
        titulo: 'El local permanecerá cerrado en esta fecha.',
        detalle: 'Seleccioná otra fecha en el calendario para ver turnos disponibles.',
      };
    case 'PELUQUERO_NO_ATIENDE_EXCEPCION':
      return {
        titulo: params.nombreProfesionalElegido
          ? `${params.nombreProfesionalElegido} no atenderá en esta fecha.`
          : 'No hay profesionales atendiendo en esta fecha para este servicio.',
        detalle: 'Probá seleccionando otra fecha en el calendario para encontrar un turno disponible.',
      };
    case 'SIN_CUPOS':
      return {
        titulo: 'No quedan horarios disponibles en esta fecha.',
        detalle: 'Probá seleccionando otro día en el calendario para encontrar un turno libre.',
      };
  }
}

export function PasoFechaHorario({
  servicio,
  totalPeluquerosActivos,
  preferenciaProfesional,
  peluquerosHabilitados,
  horariosNegocio,
  hoyCordoba,
  fechaSeleccionada,
  horaSeleccionada,
  slots,
  motivoSinDisponibilidad,
  cargandoSlots,
  errorSlots,
  onCambiarFecha,
  onSeleccionarSlot,
  onCambiarACualquiera,
  onReintentarSlots,
  onVolverPasoAnterior,
}: PasoFechaHorarioProps) {
  const diasRapidos = useMemo(
    () => generarDiasRapidosReserva(hoyCordoba, 14, horariosNegocio),
    [hoyCordoba, horariosNegocio],
  );

  const profesionalElegido = useMemo(
    () =>
      preferenciaProfesional === 'cualquiera'
        ? null
        : (peluquerosHabilitados.find((p) => p.id === preferenciaProfesional) ?? null),
    [peluquerosHabilitados, preferenciaProfesional],
  );

  const nombreProfesionalElegido = profesionalElegido
    ? `${profesionalElegido.nombre} ${profesionalElegido.apellido}`.trim()
    : null;
  const etiquetaProfesional =
    nombreProfesionalElegido ?? 'Cualquiera disponible';

  const unicoProfesionalDelServicioEnEquipoMultiple =
    totalPeluquerosActivos >= 2 && peluquerosHabilitados.length === 1
      ? peluquerosHabilitados[0]!
      : null;

  const diaSemanaFecha = obtenerDiaSemanaDeFechaIso(fechaSeleccionada);
  const nombreDiaSeleccionado = NOMBRES_DIA_SEMANA[diaSemanaFecha];
  const esDiaCerradoEnNegocio =
    horariosNegocio.length > 0 &&
    !horariosNegocio.some((h) => h.dia_semana === diaSemanaFecha);

  const mensajeVacio = resolverMensajeSinDisponibilidad({
    motivo: motivoSinDisponibilidad,
    esDiaCerradoEnNegocio,
    nombreDiaSeleccionado,
    nombreProfesionalElegido,
  });

  const puedeProbarCualquiera =
    preferenciaProfesional !== 'cualquiera' &&
    peluquerosHabilitados.length > 1 &&
    motivoSinDisponibilidad !== 'DIA_HABITUAL_CERRADO' &&
    motivoSinDisponibilidad !== 'LOCAL_CERRADO_EXCEPCION' &&
    !esDiaCerradoEnNegocio;

  function handleDateInputChange(valor: string) {
    if (!valor) return;
    onCambiarFecha(valor < hoyCordoba ? hoyCordoba : valor);
  }

  return (
    <section className="ui-card space-y-5 p-5 shadow-sm sm:p-6">
      <div
        className="flex flex-wrap items-start justify-between gap-3 border-b pb-3.5"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div>
          <h2 className="text-base font-bold tracking-tight sm:text-lg">
            Elegí fecha y horario
          </h2>
          <p
            className="mt-0.5 text-xs sm:text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            <strong>{servicio.nombre}</strong> (
            {formatearDuracionMinutos(servicio.duracion_minutos)} ·{' '}
            {formatearMonedaARS(servicio.precio_actual)}) · Profesional:{' '}
            <strong>{etiquetaProfesional}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={onVolverPasoAnterior}
          className="ui-btn-secondary py-1.5 text-xs"
        >
          ← Paso anterior
        </button>
      </div>

      {unicoProfesionalDelServicioEnEquipoMultiple && (
        <div
          role="status"
          className="rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed sm:text-sm"
          style={{
            backgroundColor:
              'color-mix(in srgb, var(--color-brand-accent) 12%, var(--color-brand-surface))',
            borderColor: 'var(--color-brand-accent)',
            color: 'var(--color-brand-text)',
          }}
        >
          Se seleccionó a{' '}
          <strong>
            {`${unicoProfesionalDelServicioEnEquipoMultiple.nombre} ${unicoProfesionalDelServicioEnEquipoMultiple.apellido}`.trim()}
          </strong>{' '}
          porque es el único profesional que realiza este servicio.
        </div>
      )}

      {/* Selector de fecha (próximos 14 días + selector calendario completo) */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="ui-label">Fecha del turno (Hora Argentina)</span>
            <p className="mt-0.5 text-sm font-semibold">
              {formatearFechaHumanaArgentina(fechaSeleccionada)}
            </p>
          </div>

          <div className="w-full sm:w-52">
            <label htmlFor="reserva-fecha-input" className="ui-label mb-1">
              Otra fecha
            </label>
            <input
              id="reserva-fecha-input"
              type="date"
              min={hoyCordoba}
              value={fechaSeleccionada}
              onChange={(e) => handleDateInputChange(e.target.value)}
              className="ui-input py-2 text-xs sm:text-sm"
            />
          </div>
        </div>

        <div
          role="listbox"
          aria-label="Próximos días"
          className="flex gap-2 overflow-x-auto pb-1.5"
        >
          {diasRapidos.map((item) => {
            const activo = item.fechaIso === fechaSeleccionada;
            return (
              <button
                key={item.fechaIso}
                type="button"
                role="option"
                aria-selected={activo}
                onClick={() => onCambiarFecha(item.fechaIso)}
                className="flex min-w-[4.4rem] shrink-0 cursor-pointer flex-col items-center rounded-xl border px-2.5 py-2 text-center transition hover:opacity-95"
                style={
                  activo
                    ? {
                        backgroundColor: 'var(--color-brand-primary)',
                        borderColor: 'var(--color-brand-accent)',
                        color: 'var(--color-brand-primary-fg)',
                      }
                    : item.abiertoEnLocal
                      ? {
                          backgroundColor: 'var(--color-brand-bg)',
                          borderColor: 'var(--color-brand-border)',
                          color: 'var(--color-brand-text)',
                        }
                      : {
                          backgroundColor: 'transparent',
                          borderColor: 'var(--color-brand-border)',
                          color: 'var(--color-brand-text-muted)',
                          opacity: 0.65,
                        }
                }
              >
                <span className="text-[11px] font-semibold uppercase tracking-wide">{item.etiquetaSuperior}</span>
                <span className="mt-0.5 text-base font-bold leading-tight">{item.diaNumero}</span>
                <span className="text-[11px] opacity-85">{item.abiertoEnLocal ? item.mesCorto : 'Cerrado'}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grilla de horarios disponibles */}
      <div
        className="border-t pt-4"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="ui-label">Horarios disponibles</span>
          {!cargandoSlots && !errorSlots && slots.length > 0 && (
            <span
              className="text-xs font-semibold"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {slots.length} {slots.length === 1 ? 'opción' : 'opciones'}
            </span>
          )}
        </div>

        {cargandoSlots ? (
          <div
            aria-busy="true"
            className="rounded-2xl border p-6 text-center"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <p
              className="text-sm font-medium"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Buscando horarios disponibles...
            </p>
          </div>
        ) : errorSlots ? (
          <div role="alert" className="ui-alert-error">
            <p className="font-semibold">
              No pudimos cargar los horarios de esta fecha
            </p>
            <p className="mt-1">{errorSlots}</p>
            <button
              type="button"
              onClick={onReintentarSlots}
              className="mt-3 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{ borderColor: 'var(--status-error-border)' }}
            >
              Reintentar
            </button>
          </div>
        ) : peluquerosHabilitados.length === 0 ? (
          <div className="ui-alert-warning">
            <p className="font-semibold">
              Sin profesionales asignados para este servicio
            </p>
            <p className="mt-1">
              Por el momento no hay profesionales activos habilitados para{' '}
              <strong>{servicio.nombre}</strong>. Elegí otro servicio o
              consultanos por nuestros canales de contacto.
            </p>
          </div>
        ) : slots.length === 0 ? (
          <div
            className="rounded-2xl border p-6 text-center"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <p className="text-sm font-bold">{mensajeVacio.titulo}</p>
            <p
              className="mt-1.5 text-xs leading-relaxed sm:text-sm"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {mensajeVacio.detalle}
            </p>

            {puedeProbarCualquiera && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={onCambiarACualquiera}
                  className="ui-btn-secondary text-xs"
                >
                  Probar con «Cualquiera disponible»
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
            {slots.map((slot) => {
              const seleccionado = horaSeleccionada === slot.hora_inicio;
              return (
                <button
                  key={slot.hora_inicio}
                  type="button"
                  onClick={() => onSeleccionarSlot(slot)}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition hover:opacity-95"
                  style={
                    seleccionado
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
                  <span className="font-mono text-sm font-bold sm:text-base">
                    {slot.hora_inicio}
                  </span>
                  <span className="mt-0.5 text-[11px] opacity-80">
                    a {slot.hora_fin}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
