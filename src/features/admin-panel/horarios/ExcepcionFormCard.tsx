import { type FormEvent, useEffect, useState } from 'react';
import {
  type CrearExcepcionAgendaInput,
  crearExcepcionAgendaSchema,
} from '../../../../shared/schemas/excepciones';
import type { PeluqueroActivoResumen } from '../../../../shared/schemas/horarios';
import { TimePopover24h } from './TimePopover24h';

export interface ExcepcionFormCardProps {
  hoyCordoba: string;
  peluquerosActivos: readonly PeluqueroActivoResumen[];
  /** Si se define (rol `peluquero`), oculta el selector de alcance y fija la excepción a este ID. */
  peluqueroFijoId?: string | null;
  enviando: boolean;
  onErrorValidacion: (mensaje: string) => void;
  onLimpiarAvisos: () => void;
  /** Devuelve `true` si la excepción quedó guardada (para limpiar el formulario). */
  onRegistrarExcepcion: (input: CrearExcepcionAgendaInput) => Promise<boolean>;
}

export function ExcepcionFormCard({
  hoyCordoba,
  peluquerosActivos,
  peluqueroFijoId = null,
  enviando,
  onErrorValidacion,
  onLimpiarAvisos,
  onRegistrarExcepcion,
}: ExcepcionFormCardProps) {
  const mostrarSelectorAlcance = !peluqueroFijoId && peluquerosActivos.length > 1;

  const [peluqueroId, setPeluqueroId] = useState<string>('');
  const [fechaInicio, setFechaInicio] = useState<string>(hoyCordoba);
  const [fechaFin, setFechaFin] = useState<string>(hoyCordoba);
  const [esDiaCompleto, setEsDiaCompleto] = useState<boolean>(true);
  const [horaInicio, setHoraInicio] = useState<string>('16:00');
  const [horaFin, setHoraFin] = useState<string>('20:00');
  const [motivo, setMotivo] = useState<string>('');

  useEffect(() => {
    if (!mostrarSelectorAlcance && peluqueroId !== '') {
      setPeluqueroId('');
    }
  }, [mostrarSelectorAlcance, peluqueroId]);

  function handleCambiarFechaInicio(nuevaFecha: string) {
    onLimpiarAvisos();
    setFechaInicio(nuevaFecha);
    if (nuevaFecha && (!fechaFin || fechaFin < nuevaFecha)) {
      setFechaFin(nuevaFecha);
    }
  }

  function handleCambiarFechaFin(nuevaFecha: string) {
    onLimpiarAvisos();
    setFechaFin(nuevaFecha);
  }

  function handleToggleModoHorario(diaCompleto: boolean) {
    onLimpiarAvisos();
    setEsDiaCompleto(diaCompleto);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onLimpiarAvisos();

    const borrador = {
      peluquero_id: peluqueroFijoId
        ? peluqueroFijoId
        : mostrarSelectorAlcance && peluqueroId
          ? peluqueroId
          : null,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      hora_inicio: esDiaCompleto ? null : horaInicio,
      hora_fin: esDiaCompleto ? null : horaFin,
      motivo,
      confirmar_cancelacion_turnos: false,
    };

    const validacion = crearExcepcionAgendaSchema.safeParse(borrador);
    if (!validacion.success) {
      onErrorValidacion(
        validacion.error.issues[0]?.message ??
          'Revisá las fechas y el horario ingresados para la excepción.',
      );
      return;
    }

    const creada = await onRegistrarExcepcion(validacion.data);
    if (creada) {
      setMotivo('');
      setEsDiaCompleto(true);
      setFechaInicio(hoyCordoba);
      setFechaFin(hoyCordoba);
    }
  }

  return (
    <section className="ui-card p-4 shadow-sm sm:p-5">
      <div className="border-b pb-3.5" style={{ borderColor: 'var(--color-brand-border)' }}>
        <h3 className="text-base font-bold tracking-tight">
          Registrar nueva excepción o cierre
        </h3>
        <p className="mt-1 text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
          {peluqueroFijoId
            ? 'Registrá vacaciones, ausencias de día completo o recortes horarios puntuales sobre tu propia agenda.'
            : mostrarSelectorAlcance
              ? 'Bloqueá un feriado o cierre de todo el salón, o registrá vacaciones y recortes horarios de un profesional puntual.'
              : 'Registrá feriados, vacaciones, cierres de día completo o recortes parciales sobre la agenda del local.'}
        </p>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4" noValidate>
        {mostrarSelectorAlcance && (
          <div>
            <label htmlFor="exc-alcance" className="ui-label">
              Alcance del bloqueo
            </label>
            <select
              id="exc-alcance"
              value={peluqueroId}
              disabled={enviando}
              onChange={(e) => {
                onLimpiarAvisos();
                setPeluqueroId(e.target.value);
              }}
              className="ui-input mt-1"
            >
              <option value="">Todo el local (cierre general)</option>
              {peluquerosActivos.map((p) => (
                <option key={p.id} value={p.id}>
                  Profesional: {p.nombre} {p.apellido}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="exc-fecha-inicio" className="ui-label">
              Fecha desde
            </label>
            <input
              id="exc-fecha-inicio"
              type="date"
              min={hoyCordoba}
              value={fechaInicio}
              disabled={enviando}
              onChange={(e) => handleCambiarFechaInicio(e.target.value)}
              className="ui-input mt-1"
            />
          </div>

          <div>
            <label htmlFor="exc-fecha-fin" className="ui-label">
              Fecha hasta
            </label>
            <input
              id="exc-fecha-fin"
              type="date"
              min={fechaInicio || hoyCordoba}
              value={fechaFin}
              disabled={enviando}
              onChange={(e) => handleCambiarFechaFin(e.target.value)}
              className="ui-input mt-1"
            />
          </div>
        </div>

        <div>
          <span className="ui-label">Tipo de bloqueo</span>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={enviando}
              aria-pressed={esDiaCompleto}
              onClick={() => handleToggleModoHorario(true)}
              className="cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
              style={
                esDiaCompleto
                  ? {
                      backgroundColor: 'var(--color-brand-primary)',
                      borderColor: 'var(--color-brand-primary)',
                      color: 'var(--color-brand-primary-fg)',
                    }
                  : {
                      backgroundColor: 'var(--color-brand-bg)',
                      borderColor: 'var(--color-brand-border)',
                      color: 'var(--color-brand-text)',
                    }
              }
            >
              Día completo
            </button>

            <button
              type="button"
              disabled={enviando}
              aria-pressed={!esDiaCompleto}
              onClick={() => handleToggleModoHorario(false)}
              className="cursor-pointer rounded-xl border px-3 py-2 text-xs font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
              style={
                !esDiaCompleto
                  ? {
                      backgroundColor: 'var(--color-brand-primary)',
                      borderColor: 'var(--color-brand-primary)',
                      color: 'var(--color-brand-primary-fg)',
                    }
                  : {
                      backgroundColor: 'var(--color-brand-bg)',
                      borderColor: 'var(--color-brand-border)',
                      color: 'var(--color-brand-text)',
                    }
              }
            >
              Rango horario parcial
            </button>
          </div>
        </div>

        {!esDiaCompleto && (
          <div className="grid grid-cols-2 gap-3.5 sm:max-w-sm">
            <div>
              <label htmlFor="exc-hora-inicio" className="ui-label">
                Desde (24 hs)
              </label>
              <TimePopover24h
                id="exc-hora-inicio"
                value={horaInicio}
                disabled={enviando}
                alignMobile="left"
                onChange={(val) => {
                  onLimpiarAvisos();
                  setHoraInicio(val);
                }}
              />
            </div>

            <div>
              <label htmlFor="exc-hora-fin" className="ui-label">
                Hasta (24 hs)
              </label>
              <TimePopover24h
                id="exc-hora-fin"
                value={horaFin}
                disabled={enviando}
                alignMobile="right"
                onChange={(val) => {
                  onLimpiarAvisos();
                  setHoraFin(val);
                }}
              />
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="exc-motivo" className="ui-label">
              Motivo (opcional)
            </label>
            <span
              className="text-[11px]"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {motivo.length}/150
            </span>
          </div>
          <input
            id="exc-motivo"
            type="text"
            maxLength={150}
            value={motivo}
            disabled={enviando}
            placeholder="Ej. Feriado nacional, vacaciones, salida médica..."
            onChange={(e) => {
              onLimpiarAvisos();
              setMotivo(e.target.value);
            }}
            className="ui-input mt-1"
          />
        </div>

        <div className="flex justify-end pt-1">
          <button type="submit" disabled={enviando} className="ui-btn-primary">
            {enviando ? 'Verificando agenda...' : 'Registrar excepción'}
          </button>
        </div>
      </form>
    </section>
  );
}
