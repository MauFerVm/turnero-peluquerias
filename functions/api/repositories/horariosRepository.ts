import {
  type DiaSemana,
  type FranjaHorariaInput,
  type FranjaHorariaItem,
  normalizarHoraMinuto,
} from '../../../shared/schemas/horarios';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

export interface HorarioRowRaw {
  id: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
}

export const HORARIO_SELECT_COLUMNS = 'id, dia_semana, hora_inicio, hora_fin';

export function mapearHorarioRow(row: HorarioRowRaw): FranjaHorariaItem {
  return {
    id: row.id,
    dia_semana: Number(row.dia_semana) as DiaSemana,
    hora_inicio: normalizarHoraMinuto(row.hora_inicio),
    hora_fin: normalizarHoraMinuto(row.hora_fin),
  };
}

export async function listarHorariosNegocioActivos(
  env: SupabaseEnv,
  negocioId: string,
): Promise<FranjaHorariaItem[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('horarios_negocio')
    .select(HORARIO_SELECT_COLUMNS)
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null)
    .order('dia_semana', { ascending: true })
    .order('hora_inicio', { ascending: true });

  if (error) {
    throw new Error(`Error al consultar horarios del local: ${error.message}`);
  }

  return ((data ?? []) as unknown as HorarioRowRaw[]).map(mapearHorarioRow);
}

/**
 * Reemplaza el esquema semanal de `horarios_negocio` (y opcionalmente sincroniza
 * `horarios_peluquero` cuando hay 1 único peluquero activo) usando el patrón seguro:
 * 1) Lee los IDs activos previos (`eliminado_el IS NULL`).
 * 2) Inserta primero los nuevos lotes capturando sus IDs (con compensación si falla algún paso).
 * 3) Marca `eliminado_el` únicamente sobre los IDs previos reemplazados.
 * Así jamás queda el local sin horarios ante un fallo intermedio y se respeta el soft delete.
 */
export async function reemplazarHorariosNegocioYSincronizar(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    franjas: FranjaHorariaInput[];
    sincronizarPeluqueroUnicoId: string | null;
  },
): Promise<FranjaHorariaItem[]> {
  const supabase = getSupabaseAdminClient(env);
  const { negocioId, franjas, sincronizarPeluqueroUnicoId } = params;

  // 1. Obtener IDs previos activos para darlos de baja recién después de insertar los nuevos
  const prevNegocioRes = await supabase
    .from('horarios_negocio')
    .select('id')
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null);

  if (prevNegocioRes.error) {
    throw new Error(
      `Error al leer horarios actuales del local: ${prevNegocioRes.error.message}`,
    );
  }
  const prevNegocioIds = ((prevNegocioRes.data ?? []) as Array<{ id: string }>).map(
    (r) => r.id,
  );

  let prevPeluqueroIds: string[] = [];
  if (sincronizarPeluqueroUnicoId) {
    const prevPelRes = await supabase
      .from('horarios_peluquero')
      .select('id')
      .eq('negocio_id', negocioId)
      .eq('peluquero_id', sincronizarPeluqueroUnicoId)
      .is('eliminado_el', null);

    if (prevPelRes.error) {
      throw new Error(
        `Error al leer horarios actuales del peluquero: ${prevPelRes.error.message}`,
      );
    }
    prevPeluqueroIds = ((prevPelRes.data ?? []) as Array<{ id: string }>).map(
      (r) => r.id,
    );
  }

  // 2. Insertar nuevas franjas de negocio y (si aplica) del único peluquero activo
  let nuevasFranjasNegocio: FranjaHorariaItem[] = [];
  let nuevosNegocioIds: string[] = [];
  let nuevosPeluqueroIds: string[] = [];

  if (franjas.length > 0) {
    const filasNegocio = franjas.map((f) => ({
      negocio_id: negocioId,
      dia_semana: f.dia_semana,
      hora_inicio: f.hora_inicio,
      hora_fin: f.hora_fin,
    }));

    const insertNegRes = await supabase
      .from('horarios_negocio')
      .insert(filasNegocio)
      .select(HORARIO_SELECT_COLUMNS);

    if (insertNegRes.error || !insertNegRes.data) {
      throw new Error(
        `Error al guardar nuevos horarios del local: ${insertNegRes.error?.message ?? 'Sin respuesta'}`,
      );
    }

    const insertadosRaw = insertNegRes.data as unknown as HorarioRowRaw[];
    nuevasFranjasNegocio = insertadosRaw.map(mapearHorarioRow);
    nuevosNegocioIds = nuevasFranjasNegocio.map((r) => r.id);

    if (sincronizarPeluqueroUnicoId) {
      const filasPeluquero = franjas.map((f) => ({
        negocio_id: negocioId,
        peluquero_id: sincronizarPeluqueroUnicoId,
        dia_semana: f.dia_semana,
        hora_inicio: f.hora_inicio,
        hora_fin: f.hora_fin,
      }));

      const insertPelRes = await supabase
        .from('horarios_peluquero')
        .insert(filasPeluquero)
        .select('id');

      if (insertPelRes.error || !insertPelRes.data) {
        // Compensación: revertir inserción en horarios_negocio para mantener consistencia
        await supabase
          .from('horarios_negocio')
          .delete()
          .eq('negocio_id', negocioId)
          .in('id', nuevosNegocioIds);

        throw new Error(
          `Error al sincronizar horarios del peluquero: ${insertPelRes.error?.message ?? 'Sin respuesta'}`,
        );
      }

      nuevosPeluqueroIds = (
        insertPelRes.data as unknown as Array<{ id: string }>
      ).map((r) => r.id);
    }
  }

  // 3. Soft delete (`eliminado_el`) únicamente sobre las filas previas reemplazadas
  const ahoraIso = new Date().toISOString();

  if (prevNegocioIds.length > 0) {
    const bajaNegRes = await supabase
      .from('horarios_negocio')
      .update({ eliminado_el: ahoraIso })
      .eq('negocio_id', negocioId)
      .in('id', prevNegocioIds);

    if (bajaNegRes.error) {
      if (nuevosNegocioIds.length > 0) {
        await supabase
          .from('horarios_negocio')
          .delete()
          .eq('negocio_id', negocioId)
          .in('id', nuevosNegocioIds);
      }
      if (nuevosPeluqueroIds.length > 0 && sincronizarPeluqueroUnicoId) {
        await supabase
          .from('horarios_peluquero')
          .delete()
          .eq('negocio_id', negocioId)
          .in('id', nuevosPeluqueroIds);
      }
      throw new Error(
        `Error al archivar horarios anteriores del local: ${bajaNegRes.error.message}`,
      );
    }
  }

  if (sincronizarPeluqueroUnicoId && prevPeluqueroIds.length > 0) {
    const bajaPelRes = await supabase
      .from('horarios_peluquero')
      .update({ eliminado_el: ahoraIso })
      .eq('negocio_id', negocioId)
      .eq('peluquero_id', sincronizarPeluqueroUnicoId)
      .in('id', prevPeluqueroIds);

    if (bajaPelRes.error) {
      throw new Error(
        `Error al archivar horarios anteriores del peluquero: ${bajaPelRes.error.message}`,
      );
    }
  }

  return nuevasFranjasNegocio.sort((a, b) => {
    if (a.dia_semana !== b.dia_semana) {
      return a.dia_semana - b.dia_semana;
    }
    return a.hora_inicio.localeCompare(b.hora_inicio);
  });
}
