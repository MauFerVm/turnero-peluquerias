import { useCallback, useMemo, useRef, useState } from 'react';
import {
  DIAS_SEMANA_ORDEN_UI,
  type DiaSemana,
  type FranjaHorariaItem,
  horaAMinutos,
} from '../../../../shared/schemas/horarios';
import {
  crearMapaVacio,
  type FranjaEditableDraft,
  type MapaHorariosEditables,
  serializarFranjasDia,
  validarConflictoDia,
} from './horariosDraft';

const SIN_COINCIDENCIAS: ReadonlySet<DiaSemana> = new Set();

export interface UseHorariosDraftOptions {
  /** Se invoca antes de cada edición manual (para limpiar avisos transitorios). */
  alEditar?: () => void;
  /** Validación adicional por día (p. ej. contención dentro del horario del local). */
  validarExtra?: (
    dia: DiaSemana,
    franjas: readonly FranjaEditableDraft[],
  ) => string | null;
}

/**
 * Estado y handlers compartidos del editor semanal con acordeón (local y profesional):
 * un único día desplegado, alta/baja de franjas, copia entre días y detección de conflictos.
 */
export function useHorariosDraft({
  alEditar,
  validarExtra,
}: UseHorariosDraftOptions = {}) {
  const [mapaDias, setMapaDias] = useState<MapaHorariosEditables>(crearMapaVacio);
  const [diaExpandido, setDiaExpandido] = useState<DiaSemana | null>(null);

  const uidSeqRef = useRef(0);
  const crearUid = useCallback(() => {
    uidSeqRef.current += 1;
    return `franja-${uidSeqRef.current}`;
  }, []);

  const hidratarDesdeItems = useCallback(
    (franjas: readonly FranjaHorariaItem[], conservarExpandido = false) => {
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

  const conflictosPorDia = useMemo(() => {
    const mapa: Partial<Record<DiaSemana, string>> = {};
    for (const dia of DIAS_SEMANA_ORDEN_UI) {
      const conflicto =
        validarConflictoDia(dia, mapaDias[dia]) ??
        validarExtra?.(dia, mapaDias[dia]) ??
        null;
      if (conflicto) mapa[dia] = conflicto;
    }
    return mapa;
  }, [mapaDias, validarExtra]);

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

  const diasAbiertosCount = DIAS_SEMANA_ORDEN_UI.filter(
    (d) => mapaDias[d].length > 0,
  ).length;

  function abrirDia(dia: DiaSemana) {
    alEditar?.();
    setMapaDias((prev) => ({
      ...prev,
      [dia]: [{ uid: crearUid(), hora_inicio: '09:00', hora_fin: '13:00' }],
    }));
    setDiaExpandido(dia);
  }

  function cerrarDia(dia: DiaSemana) {
    alEditar?.();
    setMapaDias((prev) => ({ ...prev, [dia]: [] }));
    setDiaExpandido((prev) => (prev === dia ? null : prev));
  }

  function agregarFranja(dia: DiaSemana) {
    alEditar?.();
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

  function quitarFranja(dia: DiaSemana, uid: string) {
    alEditar?.();
    setMapaDias((prev) => {
      const restantes = prev[dia].filter((f) => f.uid !== uid);
      if (restantes.length === 0) {
        setDiaExpandido((actual) => (actual === dia ? null : actual));
      }
      return { ...prev, [dia]: restantes };
    });
  }

  function cambiarHora(
    dia: DiaSemana,
    uid: string,
    campo: 'hora_inicio' | 'hora_fin',
    valor: string,
  ) {
    alEditar?.();
    setMapaDias((prev) => ({
      ...prev,
      [dia]: prev[dia].map((f) => (f.uid === uid ? { ...f, [campo]: valor } : f)),
    }));
  }

  function copiarADia(diaOrigen: DiaSemana, diaDestino: DiaSemana) {
    const origen = mapaDias[diaOrigen];
    if (origen.length === 0 || diaOrigen === diaDestino) return;

    alEditar?.();
    setMapaDias((prev) => ({
      ...prev,
      [diaDestino]: origen.map((f) => ({
        uid: crearUid(),
        hora_inicio: f.hora_inicio,
        hora_fin: f.hora_fin,
      })),
    }));
  }

  return {
    mapaDias,
    diaExpandido,
    setDiaExpandido,
    hidratarDesdeItems,
    conflictosPorDia,
    primerConflicto,
    coincidenciasExpandido,
    diasAbiertosCount,
    sinCoincidencias: SIN_COINCIDENCIAS,
    abrirDia,
    cerrarDia,
    agregarFranja,
    quitarFranja,
    cambiarHora,
    copiarADia,
  };
}
