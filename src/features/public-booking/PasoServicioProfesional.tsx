import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import type { ServicioPublicoItem } from '../../../shared/schemas/negocio';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../lib/moneda';
import type { PreferenciaProfesional } from './reservaPublicaApi';

export interface PasoServicioProps {
  servicios: readonly ServicioPublicoItem[];
  servicioSeleccionadoId: string | null;
  servicioCargandoId: string | null;
  onSeleccionarServicio: (servicio: ServicioPublicoItem) => void;
  onVolverInicio: () => void;
}

export function PasoServicio({
  servicios,
  servicioSeleccionadoId,
  servicioCargandoId,
  onSeleccionarServicio,
  onVolverInicio,
}: PasoServicioProps) {
  if (servicios.length === 0) {
    return (
      <section className="ui-card p-6 text-center shadow-sm sm:p-8">
        <h2 className="text-lg font-bold tracking-tight">
          No hay servicios disponibles para reserva online
        </h2>
        <p
          className="mt-2 text-sm leading-relaxed"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Por el momento el local no tiene servicios habilitados en el turnero
          web. Podés volver a la página principal para consultar nuestros
          canales de contacto.
        </p>
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={onVolverInicio}
            className="ui-btn-secondary"
          >
            ← Volver al inicio
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="ui-card p-5 shadow-sm sm:p-6">
      <div
        className="border-b pb-3.5"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <h2 className="text-base font-bold tracking-tight sm:text-lg">
          Elegí el servicio
        </h2>
        <p
          className="mt-0.5 text-xs sm:text-sm"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Seleccioná qué atención querés reservar para ver los profesionales y
          horarios disponibles.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {servicios.map((servicio) => {
          const estaCargando = servicioCargandoId === servicio.id;
          const estaSeleccionado = servicioSeleccionadoId === servicio.id;
          const bloqueado = servicioCargandoId !== null;

          return (
            <button
              key={servicio.id}
              type="button"
              disabled={bloqueado}
              onClick={() => onSeleccionarServicio(servicio)}
              className="flex cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition hover:opacity-95 disabled:cursor-wait disabled:opacity-70"
              style={
                estaSeleccionado || estaCargando
                  ? {
                      backgroundColor:
                        'color-mix(in srgb, var(--color-brand-accent) 10%, var(--color-brand-surface))',
                      borderColor: 'var(--color-brand-accent)',
                    }
                  : {
                      backgroundColor: 'var(--color-brand-bg)',
                      borderColor: 'var(--color-brand-border)',
                    }
              }
            >
              <div className="w-full space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-sm font-bold leading-snug sm:text-base">
                    {servicio.nombre}
                  </span>
                  <span
                    className="shrink-0 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold sm:text-sm"
                    style={{
                      backgroundColor: 'var(--color-brand-surface)',
                      borderColor: 'var(--color-brand-border)',
                      color: 'var(--color-brand-text)',
                    }}
                  >
                    {formatearMonedaARS(servicio.precio_actual)}
                  </span>
                </div>

                {servicio.descripcion?.trim() && (
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: 'var(--color-brand-text-muted)' }}
                  >
                    {servicio.descripcion.trim()}
                  </p>
                )}
              </div>

              <div className="flex w-full items-center justify-between gap-2 pt-1 text-xs font-semibold">
                <span style={{ color: 'var(--color-brand-text-muted)' }}>
                  Duración: {formatearDuracionMinutos(servicio.duracion_minutos)}
                </span>
                <span style={{ color: 'var(--color-brand-accent)' }}>
                  {estaCargando ? 'Consultando...' : 'Elegir →'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export interface PasoProfesionalProps {
  servicio: ServicioPublicoItem;
  peluqueros: readonly PeluqueroActivoResumen[];
  seleccionActual: PreferenciaProfesional;
  onSeleccionarProfesional: (preferencia: PreferenciaProfesional) => void;
  onVolverPasoAnterior: () => void;
}

function obtenerIniciales(nombre: string, apellido: string): string {
  const n = nombre.trim().charAt(0).toUpperCase();
  const a = apellido.trim().charAt(0).toUpperCase();
  return `${n}${a}` || 'P';
}

export function PasoProfesional({
  servicio,
  peluqueros,
  seleccionActual,
  onSeleccionarProfesional,
  onVolverPasoAnterior,
}: PasoProfesionalProps) {
  const esCualquiera = seleccionActual === 'cualquiera';

  return (
    <section className="ui-card space-y-4 p-5 shadow-sm sm:p-6">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b pb-3.5"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div>
          <h2 className="text-base font-bold tracking-tight sm:text-lg">
            Elegí con quién atenderte
          </h2>
          <p
            className="mt-0.5 text-xs sm:text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Servicio seleccionado: <strong>{servicio.nombre}</strong> (
            {formatearDuracionMinutos(servicio.duracion_minutos)} ·{' '}
            {formatearMonedaARS(servicio.precio_actual)})
          </p>
        </div>

        <button
          type="button"
          onClick={onVolverPasoAnterior}
          className="ui-btn-secondary py-1.5 text-xs"
        >
          ← Cambiar servicio
        </button>
      </div>

      {/* Opción destacada: Cualquiera disponible */}
      <button
        type="button"
        onClick={() => onSeleccionarProfesional('cualquiera')}
        className="flex w-full cursor-pointer flex-col gap-2 rounded-2xl border p-4 text-left transition hover:opacity-95 sm:p-5"
        style={{
          backgroundColor: esCualquiera
            ? 'color-mix(in srgb, var(--color-brand-accent) 14%, var(--color-brand-surface))'
            : 'var(--color-brand-bg)',
          borderColor: 'var(--color-brand-accent)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold"
              style={{
                backgroundColor: 'var(--color-brand-accent)',
                color: 'var(--color-brand-accent-fg)',
              }}
            >
              ★
            </span>
            <div>
              <p className="text-sm font-bold sm:text-base">
                Cualquiera disponible
              </p>
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--color-brand-accent)',
                  color: 'var(--color-brand-accent-fg)',
                }}
              >
                Mayor disponibilidad de horarios
              </span>
            </div>
          </div>
          <span
            className="text-xs font-bold"
            style={{ color: 'var(--color-brand-accent)' }}
          >
            Continuar →
          </span>
        </div>

        <p
          className="text-xs leading-relaxed sm:text-sm"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Te mostramos todos los horarios libres del equipo y asignamos
          automáticamente al profesional disponible en el turno que elijas.
        </p>
      </button>

      {/* Lista de peluqueros habilitados para el servicio */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {peluqueros.map((peluquero) => {
          const seleccionado = seleccionActual === peluquero.id;
          return (
            <button
              key={peluquero.id}
              type="button"
              onClick={() => onSeleccionarProfesional(peluquero.id)}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition hover:opacity-95"
              style={
                seleccionado
                  ? {
                      backgroundColor:
                        'color-mix(in srgb, var(--color-brand-accent) 10%, var(--color-brand-surface))',
                      borderColor: 'var(--color-brand-accent)',
                    }
                  : {
                      backgroundColor: 'var(--color-brand-bg)',
                      borderColor: 'var(--color-brand-border)',
                    }
              }
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--color-brand-surface)',
                    borderColor: 'var(--color-brand-border)',
                    color: 'var(--color-brand-text)',
                  }}
                >
                  {obtenerIniciales(peluquero.nombre, peluquero.apellido)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold sm:text-base">
                    {peluquero.nombre} {peluquero.apellido}
                  </p>
                  <p
                    className="text-xs"
                    style={{ color: 'var(--color-brand-text-muted)' }}
                  >
                    Ver agenda individual
                  </p>
                </div>
              </div>

              <span
                className="shrink-0 text-xs font-semibold"
                style={{ color: 'var(--color-brand-accent)' }}
              >
                Elegir →
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
