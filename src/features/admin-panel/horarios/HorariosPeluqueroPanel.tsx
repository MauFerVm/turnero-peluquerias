import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  DIAS_SEMANA_ORDEN_UI,
  type DiaSemana,
  type HorariosPeluqueroAdminData,
  type PeluqueroActivoResumen,
} from '../../../../shared/schemas/horarios';
import {
  agruparPorDia,
  describirRangoLocalDia,
  guardarHorariosPeluqueroSchema,
  validarContencionDia,
} from '../../../../shared/schemas/horariosPeluquero';
import { StatusNotice } from '../../../components/StatusNotice';
import { DiaHorarioRow } from './DiaHorarioRow';
import { type FranjaEditableDraft, serializarFranjasDia } from './horariosDraft';
import {
  guardarHorariosPeluqueroApi,
  obtenerHorariosPeluqueroApi,
} from './horariosApi';
import { useHorariosDraft } from './useHorariosDraft';

export interface HorariosPeluqueroPanelProps {
  peluquero: PeluqueroActivoResumen;
  /** Cuando es `true` (vista de rol `peluquero`), muestra textos orientados a la agenda personal. */
  modoPersonalPeluquero?: boolean;
}

/**
 * Vista de horarios individuales (`horarios_peluquero`) de un profesional.
 * Cada día queda acotado al horario del local (contención estricta).
 */
export function HorariosPeluqueroPanel({
  peluquero,
  modoPersonalPeluquero = false,
}: HorariosPeluqueroPanelProps) {
  const [datos, setDatos] = useState<HorariosPeluqueroAdminData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [mensajeInfo, setMensajeInfo] = useState<string | null>(null);
  const [avisoTriggerSeq, setAvisoTriggerSeq] = useState(0);

  const franjasLocal = useMemo(() => datos?.franjas_local ?? [], [datos]);
  const localPorDia = useMemo(() => agruparPorDia(franjasLocal), [franjasLocal]);

  const validarContencion = useCallback(
    (dia: DiaSemana, franjas: readonly FranjaEditableDraft[]) =>
      validarContencionDia(dia, franjas, franjasLocal),
    [franjasLocal],
  );

  const draft = useHorariosDraft({
    alEditar: () => {
      if (errorEnvio) setErrorEnvio(null);
      if (mensajeExito) setMensajeExito(null);
      if (mensajeInfo) setMensajeInfo(null);
    },
    validarExtra: validarContencion,
  });
  const { hidratarDesdeItems } = draft;

  const cargar = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setCargando(true);
        setErrorCarga(null);
        const data = await obtenerHorariosPeluqueroApi(peluquero.id, signal);
        setDatos(data);
        hidratarDesdeItems(data.franjas);
      } catch (err) {
        if (signal?.aborted) return;
        setErrorCarga(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los horarios del profesional.',
        );
      } finally {
        if (!signal?.aborted) setCargando(false);
      }
    },
    [peluquero.id, hidratarDesdeItems],
  );

  useEffect(() => {
    const controller = new AbortController();
    void cargar(controller.signal);
    return () => controller.abort();
  }, [cargar]);

  const hayCambiosSinGuardar = useMemo(() => {
    if (!datos) return false;
    const guardadoPorDia = agruparPorDia(datos.franjas);
    return DIAS_SEMANA_ORDEN_UI.some(
      (d) =>
        serializarFranjasDia(draft.mapaDias[d]) !==
        serializarFranjasDia(guardadoPorDia[d]),
    );
  }, [datos, draft.mapaDias]);

  function handleCopiarDelLocal() {
    if (!datos) return;
    setErrorEnvio(null);
    setMensajeExito(null);
    hidratarDesdeItems(datos.franjas_local);
    setMensajeInfo(
      'Se copió el horario del local. Presioná "Guardar horarios" para confirmar.',
    );
    setAvisoTriggerSeq((seq) => seq + 1);
  }

  function handleDescartar() {
    if (!datos) return;
    hidratarDesdeItems(datos.franjas, true);
    setErrorEnvio(null);
    setMensajeExito(null);
    setMensajeInfo(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorEnvio(null);
    setMensajeExito(null);
    setMensajeInfo(null);
    setAvisoTriggerSeq((seq) => seq + 1);

    if (draft.primerConflicto) {
      draft.setDiaExpandido(draft.primerConflicto.dia);
      return;
    }

    const franjasPlanas = DIAS_SEMANA_ORDEN_UI.flatMap((dia) =>
      draft.mapaDias[dia].map((f) => ({
        dia_semana: dia,
        hora_inicio: f.hora_inicio,
        hora_fin: f.hora_fin,
      })),
    );

    const validacion = guardarHorariosPeluqueroSchema.safeParse({ franjas: franjasPlanas });
    if (!validacion.success) {
      setErrorEnvio(
        validacion.error.issues[0]?.message ??
          'Revisá que los horarios no estén vacíos ni solapados.',
      );
      return;
    }

    setGuardando(true);
    const resultado = await guardarHorariosPeluqueroApi(peluquero.id, validacion.data);
    setGuardando(false);

    if (!resultado.ok) {
      setErrorEnvio(resultado.error);
      setAvisoTriggerSeq((seq) => seq + 1);
      return;
    }

    setDatos(resultado.data);
    hidratarDesdeItems(resultado.data.franjas, true);
    setMensajeExito(
      modoPersonalPeluquero
        ? 'Tus horarios de atención se guardaron correctamente.'
        : `Horarios de ${[peluquero.nombre, peluquero.apellido].join(' ').trim()} guardados correctamente.`,
    );
    setAvisoTriggerSeq((seq) => seq + 1);
  }

  if (cargando) {
    return (
      <div className="ui-card p-8 text-center">
        <p className="text-sm font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
          Cargando horarios del profesional...
        </p>
      </div>
    );
  }

  if (errorCarga || !datos) {
    return (
      <div role="alert" className="ui-alert-error">
        <p className="font-semibold">No se pudieron cargar los horarios del profesional</p>
        <p className="mt-1">{errorCarga ?? 'Sin respuesta del servidor.'}</p>
        <button
          type="button"
          onClick={() => void cargar()}
          className="mt-3 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
          style={{ borderColor: 'var(--status-error-border)' }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  const mensajeError = errorEnvio ?? draft.primerConflicto?.mensaje ?? null;
  const localSinHorarios = datos.franjas_local.length === 0;

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
      <div>
        <div className="ui-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold tracking-tight">
                {modoPersonalPeluquero
                  ? 'Mis horarios de atención'
                  : `Horarios de ${datos.peluquero.nombre} ${datos.peluquero.apellido}`}
              </h2>
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--color-brand-accent)',
                  color: 'var(--color-brand-accent-fg)',
                }}
              >
                {draft.diasAbiertosCount}{' '}
                {draft.diasAbiertosCount === 1 ? 'día abierto' : 'días abiertos'}
              </span>
            </div>
            <p className="mt-1 text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
              Cada franja debe quedar dentro del horario del local (se indica debajo de cada día).
            </p>
          </div>

          <button
            type="button"
            disabled={guardando || localSinHorarios}
            onClick={handleCopiarDelLocal}
            className="ui-btn-secondary shrink-0 text-xs sm:text-sm"
          >
            Copiar horario del local
          </button>
        </div>

        <StatusNotice
          variant={mensajeError ? 'error' : mensajeInfo ? 'info' : 'success'}
          message={mensajeError ?? mensajeInfo ?? mensajeExito}
          triggerKey={avisoTriggerSeq}
          className="mt-4"
          onClose={() => {
            if (errorEnvio) setErrorEnvio(null);
            if (mensajeExito) setMensajeExito(null);
            if (mensajeInfo) setMensajeInfo(null);
          }}
        />
      </div>

      {localSinHorarios && (
        <div role="status" className="ui-alert-warning">
          {modoPersonalPeluquero
            ? 'El local todavía no tiene horarios de apertura configurados. Pedile al administrador que defina primero el horario del salón.'
            : 'El local todavía no tiene horarios cargados. Definilos primero en la pestaña «Horario del local» para poder asignar horarios al profesional.'}
        </div>
      )}

      <div className="space-y-2.5">
        {DIAS_SEMANA_ORDEN_UI.map((dia) => (
          <DiaHorarioRow
            key={dia}
            dia={dia}
            franjas={draft.mapaDias[dia]}
            expandido={draft.diaExpandido === dia}
            tieneConflicto={Boolean(draft.conflictosPorDia[dia])}
            diasCoincidentes={
              draft.diaExpandido === dia ? draft.coincidenciasExpandido : draft.sinCoincidencias
            }
            rangoLocalTexto={describirRangoLocalDia(dia, franjasLocal)}
            localCerrado={localPorDia[dia].length === 0}
            disabled={guardando}
            onExpandir={draft.setDiaExpandido}
            onContraer={() => draft.setDiaExpandido(null)}
            onAbrirDia={draft.abrirDia}
            onCerrarDia={draft.cerrarDia}
            onAgregarFranja={draft.agregarFranja}
            onQuitarFranja={draft.quitarFranja}
            onCambiarHora={draft.cambiarHora}
            onCopiarADia={draft.copiarADia}
          />
        ))}
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          disabled={guardando || !hayCambiosSinGuardar}
          onClick={handleDescartar}
          className="ui-btn-secondary"
        >
          Descartar cambios
        </button>
        <button type="submit" disabled={guardando} className="ui-btn-primary">
          {guardando ? 'Guardando...' : 'Guardar horarios'}
        </button>
      </div>
    </form>
  );
}
