import { useMemo } from 'react';
import type {
  MotivoSinDisponibilidad,
  SlotPublicoDisponible,
} from '../../../shared/schemas/disponibilidad';
import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import type {
  HorarioPublicoNegocioItem,
  ServicioPublicoItem,
} from '../../../shared/schemas/negocio';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../lib/moneda';
import type { PreferenciaProfesional } from './reservaPublicaApi';
import { SelectorFechaHorario } from './SelectorFechaHorario';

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
  const profesionalElegido = useMemo(
    () =>
      preferenciaProfesional === 'cualquiera'
        ? null
        : (peluquerosHabilitados.find((p) => p.id === preferenciaProfesional) ?? null),
    [peluquerosHabilitados, preferenciaProfesional],
  );

  const etiquetaProfesional = profesionalElegido
    ? `${profesionalElegido.nombre} ${profesionalElegido.apellido}`.trim()
    : 'Cualquiera disponible';

  const unicoProfesionalDelServicioEnEquipoMultiple =
    totalPeluquerosActivos >= 2 && peluquerosHabilitados.length === 1
      ? peluquerosHabilitados[0]!
      : null;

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

      <SelectorFechaHorario
        idInputFecha="reserva-fecha-input"
        servicioNombre={servicio.nombre}
        preferenciaProfesional={preferenciaProfesional}
        peluquerosHabilitados={peluquerosHabilitados}
        horariosNegocio={horariosNegocio}
        hoyCordoba={hoyCordoba}
        fechaSeleccionada={fechaSeleccionada}
        horaSeleccionada={horaSeleccionada}
        slots={slots}
        motivoSinDisponibilidad={motivoSinDisponibilidad}
        cargandoSlots={cargandoSlots}
        errorSlots={errorSlots}
        onCambiarFecha={onCambiarFecha}
        onSeleccionarSlot={onSeleccionarSlot}
        onCambiarACualquiera={onCambiarACualquiera}
        onReintentarSlots={onReintentarSlots}
      />
    </section>
  );
}
