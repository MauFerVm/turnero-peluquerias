import {
  type DiaSemana,
  horaAMinutos,
  NOMBRES_DIA_SEMANA,
  type ResumenRecorteCascada,
} from '../../../../shared/schemas/horarios';

export interface FranjaEditableDraft {
  uid: string;
  hora_inicio: string;
  hora_fin: string;
}

export type MapaHorariosEditables = Record<DiaSemana, FranjaEditableDraft[]>;

export function crearMapaVacio(): MapaHorariosEditables {
  return { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
}

export function serializarFranjasDia(
  franjas: ReadonlyArray<{ hora_inicio: string; hora_fin: string }>,
): string {
  return franjas.map((f) => `${f.hora_inicio}-${f.hora_fin}`).join(',');
}

export function resumirFranjasDia(
  franjas: ReadonlyArray<{ hora_inicio: string; hora_fin: string }>,
): string {
  if (franjas.length === 0) {
    return 'Cerrado';
  }
  return franjas.map((f) => `${f.hora_inicio}–${f.hora_fin}`).join(' · ');
}

/** Rango inválido (fin <= inicio) o solapamiento entre franjas del mismo día. */
export function validarConflictoDia(
  dia: DiaSemana,
  franjas: readonly FranjaEditableDraft[],
): string | null {
  for (const f of franjas) {
    if (horaAMinutos(f.hora_fin) <= horaAMinutos(f.hora_inicio)) {
      return `En ${NOMBRES_DIA_SEMANA[dia]}, la hora de cierre (${f.hora_fin}) debe ser posterior a la de apertura (${f.hora_inicio}).`;
    }
  }
  const ordenadas = [...franjas].sort(
    (a, b) => horaAMinutos(a.hora_inicio) - horaAMinutos(b.hora_inicio),
  );
  for (let i = 1; i < ordenadas.length; i += 1) {
    const previa = ordenadas[i - 1]!;
    const actual = ordenadas[i]!;
    if (horaAMinutos(actual.hora_inicio) < horaAMinutos(previa.hora_fin)) {
      return `Las franjas del ${NOMBRES_DIA_SEMANA[dia]} se solapan entre sí (${previa.hora_inicio}–${previa.hora_fin} y ${actual.hora_inicio}–${actual.hora_fin}).`;
    }
  }
  return null;
}

export function esFranjaConConflicto(
  franja: FranjaEditableDraft,
  todasDelDia: readonly FranjaEditableDraft[],
): boolean {
  const inicio = horaAMinutos(franja.hora_inicio);
  const fin = horaAMinutos(franja.hora_fin);
  if (fin <= inicio) {
    return true;
  }
  return todasDelDia.some((otra) => {
    if (otra.uid === franja.uid) {
      return false;
    }
    const otraInicio = horaAMinutos(otra.hora_inicio);
    const otraFin = horaAMinutos(otra.hora_fin);
    if (otraFin <= otraInicio) {
      return false;
    }
    return inicio < otraFin && otraInicio < fin;
  });
}

/** Mensaje para StatusNotice cuando el recorte en cascada ajustó horarios del equipo. */
export function describirRecorteCascada(
  resumen: ResumenRecorteCascada | null | undefined,
): string | null {
  if (!resumen || resumen.peluqueros_afectados.length === 0) {
    return null;
  }

  const detalle = resumen.peluqueros_afectados
    .map((a) => {
      const partes: string[] = [];
      if (a.franjas_recortadas > 0) {
        partes.push(
          `${a.franjas_recortadas} ${a.franjas_recortadas === 1 ? 'franja recortada' : 'franjas recortadas'}`,
        );
      }
      if (a.franjas_eliminadas > 0) {
        partes.push(
          `${a.franjas_eliminadas} ${a.franjas_eliminadas === 1 ? 'franja archivada' : 'franjas archivadas'}`,
        );
      }
      return `${`${a.nombre} ${a.apellido}`.trim()} (${partes.join(' y ')})`;
    })
    .join('; ');

  return `Al achicar el horario del local se ajustaron automáticamente los horarios individuales del equipo: ${detalle}. Revisalos en la pestaña de cada profesional.`;
}
