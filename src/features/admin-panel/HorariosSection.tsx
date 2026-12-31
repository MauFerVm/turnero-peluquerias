import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import type { UsuarioAutenticadoPublico } from '../../../shared/schemas/auth';
import {
  DIAS_SEMANA_ORDEN_UI,
  type DiaSemana,
  guardarHorariosSemanaSchema,
  type HorariosNegocioAdminData,
} from '../../../shared/schemas/horarios';
import { agruparPorDia } from '../../../shared/schemas/horariosPeluquero';
import { StatusNotice } from '../../components/StatusNotice';
import { DiaHorarioRow } from './horarios/DiaHorarioRow';
import { describirRecorteCascada, serializarFranjasDia } from './horarios/horariosDraft';
import { guardarHorariosNegocioApi, obtenerHorariosNegocioApi } from './horarios/horariosApi';
import { HorariosPeluqueroPanel } from './horarios/HorariosPeluqueroPanel';
import { HorariosTabs, PESTANA_LOCAL, type PestanaHorarios } from './horarios/HorariosTabs';
import { useHorariosDraft } from './horarios/useHorariosDraft';

export interface HorariosSectionProps {
  usuarioActual?: UsuarioAutenticadoPublico;
}

export function HorariosSection({ usuarioActual }: HorariosSectionProps = {}) {
  if (usuarioActual?.rol === 'peluquero') {
    return (
      <HorariosPeluqueroPanel
        peluquero={{
          id: usuarioActual.id,
          nombre: usuarioActual.nombre,
          apellido: usuarioActual.apellido,
        }}
        modoPersonalPeluquero
      />
    );
  }

  return <HorariosAdminSection />;
}

function HorariosAdminSection() {
  const [datosServidor, setDatosServidor] = useState<HorariosNegocioAdminData | null>(null);
  const [pestana, setPestana] = useState<PestanaHorarios>(PESTANA_LOCAL);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [avisoRecorte, setAvisoRecorte] = useState<string | null>(null);
  const [avisoTriggerSeq, setAvisoTriggerSeq] = useState(0);

  const draft = useHorariosDraft({
    alEditar: () => {
      if (errorEnvio) setErrorEnvio(null);
      if (mensajeExito) setMensajeExito(null);
      if (avisoRecorte) setAvisoRecorte(null);
    },
  });
  const { hidratarDesdeItems, mapaDias } = draft;

  const cargarHorarios = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setCargando(true);
        setErrorCarga(null);
        const data = await obtenerHorariosNegocioApi(signal);
        setDatosServidor(data);
        hidratarDesdeItems(data.franjas);
      } catch (err) {
        if (signal?.aborted) return;
        setErrorCarga(
          err instanceof Error ? err.message : 'No se pudieron cargar los horarios.',
        );
      } finally {
        if (!signal?.aborted) setCargando(false);
      }
    },
    [hidratarDesdeItems],
  );

  useEffect(() => {
    const controller = new AbortController();
    void cargarHorarios(controller.signal);
    return () => controller.abort();
  }, [cargarHorarios]);

  const hayCambiosSinGuardar = useMemo(() => {
    if (!datosServidor) return false;
    const guardadoPorDia = agruparPorDia(datosServidor.franjas);
    return DIAS_SEMANA_ORDEN_UI.some(
      (d) =>
        serializarFranjasDia(mapaDias[d]) !== serializarFranjasDia(guardadoPorDia[d]),
    );
  }, [datosServidor, mapaDias]);

  function handleSeleccionarPestana(nuevaPestana: PestanaHorarios) {
    setErrorEnvio(null);
    setMensajeExito(null);
    setAvisoRecorte(null);
    setPestana(nuevaPestana);
  }

  function handleDescartarCambios() {
    if (!datosServidor) return;
    hidratarDesdeItems(datosServidor.franjas, true);
    setErrorEnvio(null);
    setMensajeExito(null);
    setAvisoRecorte(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorEnvio(null);
    setMensajeExito(null);
    setAvisoRecorte(null);
    setAvisoTriggerSeq((seq) => seq + 1);

    if (draft.primerConflicto) {
      draft.setDiaExpandido(draft.primerConflicto.dia);
      return;
    }

    const franjasPlanas = DIAS_SEMANA_ORDEN_UI.flatMap((dia) =>
      mapaDias[dia].map((f) => ({
        dia_semana: dia,
        hora_inicio: f.hora_inicio,
        hora_fin: f.hora_fin,
      })),
    );

    const validacion = guardarHorariosSemanaSchema.safeParse({ franjas: franjasPlanas });
    if (!validacion.success) {
      setErrorEnvio(
        validacion.error.issues[0]?.message ??
          'Revisá que los horarios no estén vacíos ni solapados.',
      );
      return;
    }

    setGuardando(true);
    const resultado = await guardarHorariosNegocioApi(validacion.data);
    setGuardando(false);

    if (!resultado.ok) {
      setErrorEnvio(resultado.error);
      setAvisoTriggerSeq((seq) => seq + 1);
      return;
    }

    setDatosServidor(resultado.data);
    hidratarDesdeItems(resultado.data.franjas, true);
    setMensajeExito(
      resultado.data.es_peluquero_unico
        ? 'Horarios de atención guardados y sincronizados automáticamente con la agenda del profesional.'
        : 'Horarios generales del local guardados correctamente.',
    );
    setAvisoRecorte(describirRecorteCascada(resultado.data.recorte_cascada));
    setAvisoTriggerSeq((seq) => seq + 1);
  }

  if (cargando) {
    return (
      <div className="ui-card p-8 text-center">
        <p className="text-sm font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
          Cargando esquema semanal de horarios...
        </p>
      </div>
    );
  }

  if (errorCarga || !datosServidor) {
    return (
      <div role="alert" className="ui-alert-error">
        <p className="font-semibold">No se pudieron cargar los horarios</p>
        <p className="mt-1">{errorCarga ?? 'Sin respuesta del servidor.'}</p>
        <button
          type="button"
          onClick={() => void cargarHorarios()}
          className="mt-3 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
          style={{ borderColor: 'var(--status-error-border)' }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  const mostrarPestanas = datosServidor.peluqueros_activos_count >= 2;
  const peluqueroSeleccionado = mostrarPestanas
    ? datosServidor.peluqueros_activos.find((p) => p.id === pestana)
    : undefined;

  const mensajeErrorActivo = errorEnvio ?? draft.primerConflicto?.mensaje ?? null;
  const mensajeCombinado =
    avisoRecorte && mensajeExito ? `${mensajeExito} ${avisoRecorte}` : (avisoRecorte ?? mensajeExito);
  const varianteAviso = mensajeErrorActivo ? 'error' : avisoRecorte ? 'warning' : 'success';

  return (
    <div className="space-y-4">
      {mostrarPestanas && (
        <HorariosTabs
          peluqueros={datosServidor.peluqueros_activos}
          activa={peluqueroSeleccionado ? peluqueroSeleccionado.id : PESTANA_LOCAL}
          onSeleccionar={handleSeleccionarPestana}
        />
      )}

      {peluqueroSeleccionado ? (
        <HorariosPeluqueroPanel key={peluqueroSeleccionado.id} peluquero={peluqueroSeleccionado} />
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          <div>
            <div className="ui-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold tracking-tight">
                  {datosServidor.es_peluquero_unico
                    ? 'Horarios de atención'
                    : 'Horarios de apertura del local'}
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
                {datosServidor.es_peluquero_unico && datosServidor.peluquero_unico
                  ? `Se aplican al local y se sincronizan automáticamente con la agenda de ${datosServidor.peluquero_unico.nombre} ${datosServidor.peluquero_unico.apellido}.`
                  : `Define el marco general de apertura del salón (${datosServidor.peluqueros_activos_count} profesionales activos). Si lo achicás, los horarios individuales del equipo se recortan automáticamente.`}
              </p>
            </div>

            <StatusNotice
              variant={varianteAviso}
              message={mensajeErrorActivo ?? mensajeCombinado}
              triggerKey={avisoTriggerSeq}
              className="mt-4"
              onClose={() => {
                if (errorEnvio) setErrorEnvio(null);
                if (mensajeExito) setMensajeExito(null);
                if (avisoRecorte) setAvisoRecorte(null);
              }}
            />
          </div>

          <div className="space-y-2.5">
            {DIAS_SEMANA_ORDEN_UI.map((dia: DiaSemana) => (
              <DiaHorarioRow
                key={dia}
                dia={dia}
                franjas={mapaDias[dia]}
                expandido={draft.diaExpandido === dia}
                tieneConflicto={Boolean(draft.conflictosPorDia[dia])}
                diasCoincidentes={
                  draft.diaExpandido === dia ? draft.coincidenciasExpandido : draft.sinCoincidencias
                }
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
              onClick={handleDescartarCambios}
              className="ui-btn-secondary"
            >
              Descartar cambios
            </button>
            <button type="submit" disabled={guardando} className="ui-btn-primary">
              {guardando ? 'Guardando...' : 'Guardar horarios'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
