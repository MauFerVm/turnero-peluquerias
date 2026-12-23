import {
  type DiaSemana,
  type FranjaHorariaItem,
} from '../../../shared/schemas/horarios';
import type { FranjaBase } from '../../../shared/schemas/horariosPeluquero';
import {
  HORARIO_SELECT_COLUMNS,
  type HorarioRowRaw,
  mapearHorarioRow,
} from './horariosRepository';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

export interface HorarioPeluqueroItem extends FranjaHorariaItem {
  peluquero_id: string;
}

interface HorarioPeluqueroRowRaw extends HorarioRowRaw {
  peluquero_id: string;
}

function ordenarFranjas<T extends FranjaHorariaItem>(items: T[]): T[] {
  return items.sort((a, b) => {
    if (a.dia_semana !== b.dia_semana) {
      return a.dia_semana - b.dia_semana;
    }
    return a.hora_inicio.localeCompare(b.hora_inicio);
  });
}

export async function listarHorariosPeluqueroActivos(
  env: SupabaseEnv,
  negocioId: string,
  peluqueroId: string,
): Promise<FranjaHorariaItem[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('horarios_peluquero')
    .select(HORARIO_SELECT_COLUMNS)
    .eq('negocio_id', negocioId)
    .eq('peluquero_id', peluqueroId)
    .is('eliminado_el', null)
    .order('dia_semana', { ascending: true })
    .order('hora_inicio', { ascending: true });

  if (error) {
    throw new Error(`Error al consultar horarios del profesional: ${error.message}`);
  }

  return ((data ?? []) as unknown as HorarioRowRaw[]).map(mapearHorarioRow);
}

/** Todas las franjas vigentes de `horarios_peluquero` del negocio (para el recorte en cascada). */
export async function listarHorariosTodosPeluquerosActivos(
  env: SupabaseEnv,
  negocioId: string,
): Promise<HorarioPeluqueroItem[]> {
  const supabase = getSupabaseAdminClient(env);

  const { data, error } = await supabase
    .from('horarios_peluquero')
    .select(`${HORARIO_SELECT_COLUMNS}, peluquero_id`)
    .eq('negocio_id', negocioId)
    .is('eliminado_el', null);

  if (error) {
    throw new Error(`Error al consultar horarios del equipo: ${error.message}`);
  }

  return ((data ?? []) as unknown as HorarioPeluqueroRowRaw[]).map((row) => ({
    ...mapearHorarioRow(row),
    peluquero_id: row.peluquero_id,
  }));
}

/**
 * Aplica un cambio sobre `horarios_peluquero` de UN profesional con el mismo patrón seguro
 * que `horarios_negocio`: 1) inserta las franjas nuevas, 2) archiva con `eliminado_el`
 * únicamente los IDs indicados. Si falla el archivado, compensa borrando lo recién insertado.
 * Se usa tanto para reemplazar el esquema completo (PUT individual) como para el recorte en cascada.
 */
export async function aplicarCambiosHorariosPeluquero(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    peluqueroId: string;
    insertar: FranjaBase[];
    archivarIds: string[];
  },
): Promise<FranjaHorariaItem[]> {
  const supabase = getSupabaseAdminClient(env);
  const { negocioId, peluqueroId, insertar, archivarIds } = params;

  let nuevas: FranjaHorariaItem[] = [];

  if (insertar.length > 0) {
    const filas = insertar.map((f) => ({
      negocio_id: negocioId,
      peluquero_id: peluqueroId,
      dia_semana: f.dia_semana as DiaSemana,
      hora_inicio: f.hora_inicio,
      hora_fin: f.hora_fin,
    }));

    const insertRes = await supabase
      .from('horarios_peluquero')
      .insert(filas)
      .select(HORARIO_SELECT_COLUMNS);

    if (insertRes.error || !insertRes.data) {
      throw new Error(
        `Error al guardar horarios del profesional: ${insertRes.error?.message ?? 'Sin respuesta'}`,
      );
    }

    nuevas = (insertRes.data as unknown as HorarioRowRaw[]).map(mapearHorarioRow);
  }

  if (archivarIds.length > 0) {
    const bajaRes = await supabase
      .from('horarios_peluquero')
      .update({ eliminado_el: new Date().toISOString() })
      .eq('negocio_id', negocioId)
      .eq('peluquero_id', peluqueroId)
      .in('id', archivarIds);

    if (bajaRes.error) {
      if (nuevas.length > 0) {
        await supabase
          .from('horarios_peluquero')
          .delete()
          .eq('negocio_id', negocioId)
          .eq('peluquero_id', peluqueroId)
          .in(
            'id',
            nuevas.map((n) => n.id),
          );
      }
      throw new Error(
        `Error al archivar horarios anteriores del profesional: ${bajaRes.error.message}`,
      );
    }
  }

  return ordenarFranjas(nuevas);
}
