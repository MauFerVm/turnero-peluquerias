import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DIAS_SEMANA_ORDEN_UI,
  type DiaSemana,
  type FranjaHorariaItem,
  guardarHorariosSemanaSchema,
  type HorariosNegocioAdminData,
  horaAMinutos,
} from '../../../shared/schemas/horarios';
import { StatusNotice } from '../../components/StatusNotice';
import {
  DiaHorarioRow,
  type FranjaEditableDraft,
  serializarFranjasDia,
  validarConflictoDia,
} from './horarios/DiaHorarioRow';
import { guardarHorariosNegocioApi, obtenerHorariosNegocioApi } from './horarios/horariosApi';

type MapaHorariosEditables = Record<DiaSemana, FranjaEditableDraft[]>;

const SIN_COINCIDENCIAS: ReadonlySet<DiaSemana> = new Set();

function crearMapaVacio(): MapaHorariosEditables {
  return { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
}

export function HorariosSection() {
  const [datosServidor, setDatosServidor] = useState<HorariosNegocioAdminData | null>(null);
  const [mapaDias, setMapaDias] = useState<MapaHorariosEditables>(crearMapaVacio);
  const [diaExpandido, setDiaExpandido] = useState<DiaSemana | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [avisoTriggerSeq, setAvisoTriggerSeq] = useState(0);

  const uidSeqRef = useRef(0);
  const crearUid = useCallback(() => {
    uidSeqRef.current += 1;
    return `franja-${uidSeqRef.current}`;
  }, []);

  const hidratarDesdeItems = useCallback(
    (franjas: FranjaHorariaItem[], conservarExpandido = false) => {
      const nuevo = crearMapaVacio();
      for (const item of franjas) {
        nuevo[item.dia_semana].push({
          uid: crearUid(),
          hora_inicio: item.hora_inicio,
          hora_fin: item.hora_fin,
        });
      }
      setMapaDias(nuevo);
      setDiaExpandido((prev) => {
        if (conservarExpandido && prev !== null && nuevo[prev].length > 0) {
          return prev;
        }
        return DIAS_SEMANA_ORDEN_UI.find((d) => nuevo[d].length > 0) ?? null;
      });
    },
    [crearUid],
  );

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

  const conflictosPorDia = useMemo(() => {
    const mapa: Partial<Record<DiaSemana, string>> = {};
    for (const dia of DIAS_SEMANA_ORDEN_UI) {
      const conflicto = validarConflictoDia(dia, mapaDias[dia]);
      if (conflicto) mapa[dia] = conflicto;
    }
    return mapa;
  }, [mapaDias]);

  const primerConflicto = useMemo(() => {
    for (const dia of DIAS_SEMANA_ORDEN_UI) {
      const mensaje = conflictosPorDia[dia];
      if (mensaje) return { dia, mensaje };
    }
    return null;
  }, [conflictosPorDia]);

  const coincidenciasExpandido = useMemo<ReadonlySet<DiaSemana>>(() => {
    if (diaExpandido === null || mapaDias[diaExpandido].length === 0) {
      return SIN_COINCIDENCIAS;
    }
    const firmaBase = serializarFranjasDia(mapaDias[diaExpandido]);
    const coincidentes = new Set<DiaSemana>();
    for (const dia of DIAS_SEMANA_ORDEN_UI) {
      if (dia !== diaExpandido && serializarFranjasDia(mapaDias[dia]) === firmaBase) {
        coincidentes.add(dia);
      }
    }
    return coincidentes;
  }, [diaExpandido, mapaDias]);

  const hayCambiosSinGuardar = useMemo(() => {
    if (!datosServidor) return false;
    const porDiaSrv: Record<DiaSemana, FranjaHorariaItem[]> = {
      0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [],
    };
    for (const item of datosServidor.franjas) {
      porDiaSrv[item.dia_semana].push(item);
    }
    return DIAS_SEMANA_ORDEN_UI.some(
      (d) => serializarFranjasDia(mapaDias[d]) !== serializarFranjasDia(porDiaSrv[d]),
    );
  }, [datosServidor, mapaDias]);

  function limpiarAvisosTransitorios() {
    if (errorEnvio) setErrorEnvio(null);
    if (mensajeExito) setMensajeExito(null);
  }

  function handleAbrirDia(dia: DiaSemana) {
    limpiarAvisosTransitorios();
    setMapaDias((prev) => ({
      ...prev,
      [dia]: [{ uid: crearUid(), hora_inicio: '09:00', hora_fin: '13:00' }],
    }));
    setDiaExpandido(dia);
  }

  function handleCerrarDia(dia: DiaSemana) {
    limpiarAvisosTransitorios();
    setMapaDias((prev) => ({ ...prev, [dia]: [] }));
    setDiaExpandido((prev) => (prev === dia ? null : prev));
  }

  function handleAgregarFranja(dia: DiaSemana) {
    limpiarAvisosTransitorios();
    setMapaDias((prev) => {
      const actuales = prev[dia];
      const ultima = actuales[actuales.length - 1];
      const esNoche = ultima && horaAMinutos(ultima.hora_fin) >= 16 * 60;
      return {
        ...prev,
        [dia]: [
          ...actuales,
          {
            uid: crearUid(),
            hora_inicio: esNoche ? '20:30' : '16:00',
            hora_fin: esNoche ? '22:00' : '20:00',
          },
        ],
      };
    });
  }

  function handleQuitarFranja(dia: DiaSemana, uid: string) {
    limpiarAvisosTransitorios();
    setMapaDias((prev) => {
      const restantes = prev[dia].filter((f) => f.uid !== uid);
      if (restantes.length === 0) {
        setDiaExpandido((actual) => (actual === dia ? null : actual));
      }
      return { ...prev, [dia]: restantes };
    });
  }

  function handleCambiarHora(
    dia: DiaSemana,
    uid: string,
    campo: 'hora_inicio' | 'hora_fin',
    valor: string,
  ) {
    limpiarAvisosTransitorios();
    setMapaDias((prev) => ({
      ...prev,
      [dia]: prev[dia].map((f) => (f.uid === uid ? { ...f, [campo]: valor } : f)),
    }));
  }

  function handleCopiarADia(diaOrigen: DiaSemana, diaDestino: DiaSemana) {
    const origen = mapaDias[diaOrigen];
    if (origen.length === 0 || diaOrigen === diaDestino) return;

    limpiarAvisosTransitorios();
    setMapaDias((prev) => ({
      ...prev,
      [diaDestino]: origen.map((f) => ({
        uid: crearUid(),
        hora_inicio: f.hora_inicio,
        hora_fin: f.hora_fin,
      })),
    }));
  }

  function handleDescartarCambios() {
    if (!datosServidor) return;
    hidratarDesdeItems(datosServidor.franjas, true);
    setErrorEnvio(null);
    setMensajeExito(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorEnvio(null);
    setMensajeExito(null);
    setAvisoTriggerSeq((seq) => seq + 1);

    if (primerConflicto) {
      setDiaExpandido(primerConflicto.dia);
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

  const diasAbiertosCount = DIAS_SEMANA_ORDEN_UI.filter((d) => mapaDias[d].length > 0).length;
  const mensajeErrorActivo = errorEnvio ?? primerConflicto?.mensaje ?? null;

  return (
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
              {diasAbiertosCount}{' '}
              {diasAbiertosCount === 1 ? 'día abierto' : 'días abiertos'}
            </span>
          </div>

          <p className="mt-1 text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
            {datosServidor.es_peluquero_unico && datosServidor.peluquero_unico
              ? `Se aplican al local y se sincronizan automáticamente con la agenda de ${datosServidor.peluquero_unico.nombre} ${datosServidor.peluquero_unico.apellido}.`
              : `Define el marco general de apertura del salón (${datosServidor.peluqueros_activos_count} profesionales activos).`}
          </p>
        </div>

        <StatusNotice
          variant={mensajeErrorActivo ? 'error' : 'success'}
          message={mensajeErrorActivo ?? mensajeExito}
          triggerKey={avisoTriggerSeq}
          className="mt-4"
          onClose={() => {
            if (errorEnvio) setErrorEnvio(null);
            if (mensajeExito) setMensajeExito(null);
          }}
        />
      </div>

      <div className="space-y-2.5">
        {DIAS_SEMANA_ORDEN_UI.map((dia) => (
          <DiaHorarioRow
            key={dia}
            dia={dia}
            franjas={mapaDias[dia]}
            expandido={diaExpandido === dia}
            tieneConflicto={Boolean(conflictosPorDia[dia])}
            diasCoincidentes={
              diaExpandido === dia ? coincidenciasExpandido : SIN_COINCIDENCIAS
            }
            disabled={guardando}
            onExpandir={setDiaExpandido}
            onContraer={() => setDiaExpandido(null)}
            onAbrirDia={handleAbrirDia}
            onCerrarDia={handleCerrarDia}
            onAgregarFranja={handleAgregarFranja}
            onQuitarFranja={handleQuitarFranja}
            onCambiarHora={handleCambiarHora}
            onCopiarADia={handleCopiarADia}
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
  );
}
