import {
  type DiaSemana,
  normalizarHoraMinuto,
  type PeluqueroActivoResumen,
} from '../../../shared/schemas/horarios';
import type {
  ExcepcionDisponibilidad,
  FranjaHorarioPeluqueroDisponibilidad,
  TurnoOcupadoDisponibilidad,
} from '../services/disponibilidad';
import { getSupabaseAdminClient, type SupabaseEnv } from './supabaseClient';

export interface ServicioActivoDisponibilidadRow {
  id: string;
  nombre: string;
  duracion_minutos: number;
  precio_actual: number;
}

export interface InsumosDisponibilidadNegocio {
  serviciosActivos: ServicioActivoDisponibilidadRow[];
  peluquerosActivos: PeluqueroActivoResumen[];
  peluqueroIdsDelServicio: Set<string>;
  horariosPeluqueroDia: FranjaHorarioPeluqueroDisponibilidad[];
  excepcionesFecha: ExcepcionDisponibilidad[];
  turnosConfirmadosRango: TurnoOcupadoDisponibilidad[];
}

interface ServicioRaw {
  id: string;
  nombre: string;
  duracion_minutos: number | string;
  precio_actual: number | string;
}

interface HorarioPeluqueroRaw {
  peluquero_id: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
}

interface ExcepcionRaw {
  peluquero_id: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  hora_inicio: string | null;
  hora_fin: string | null;
}

interface TurnoRaw {
  peluquero_id: string;
  fecha_hora_inicio: string;
  fecha_hora_fin: string;
}

/**
 * Obtiene en una única tanda paralela todos los insumos vigentes (`eliminado_el IS NULL`)
 * acotados a `negocioId` para calcular la disponibilidad pública de `fecha`.
 */
export async function obtenerInsumosDisponibilidadNegocio(
  env: SupabaseEnv,
  params: {
    negocioId: string;
    fecha: string;
    diaSemana: DiaSemana;
    servicioId: string;
    rangoDiaInicioUtcIso: string;
    rangoDiaFinUtcIso: string;
  },
): Promise<InsumosDisponibilidadNegocio> {
  const supabase = getSupabaseAdminClient(env);
  const {
    negocioId,
    fecha,
    diaSemana,
    servicioId,
    rangoDiaInicioUtcIso,
    rangoDiaFinUtcIso,
  } = params;

  const [
    serviciosRes,
    peluquerosRes,
    especialidadesRes,
    horariosRes,
    excepcionesRes,
    turnosRes,
  ] = await Promise.all([
    supabase
      .from('servicios')
      .select('id, nombre, duracion_minutos, precio_actual')
      .eq('negocio_id', negocioId)
      .eq('activo', true)
      .is('eliminado_el', null),
    supabase
      .from('usuarios')
      .select('id, nombre, apellido')
      .eq('negocio_id', negocioId)
      .eq('es_peluquero', true)
      .eq('activo', true)
      .is('eliminado_el', null)
      .order('rol', { ascending: true })
      .order('nombre', { ascending: true }),
    supabase
      .from('peluquero_servicios')
      .select('peluquero_id')
      .eq('negocio_id', negocioId)
      .eq('servicio_id', servicioId),
    supabase
      .from('horarios_peluquero')
      .select('peluquero_id, dia_semana, hora_inicio, hora_fin')
      .eq('negocio_id', negocioId)
      .eq('dia_semana', diaSemana)
      .is('eliminado_el', null),
    supabase
      .from('excepciones_agenda')
      .select('peluquero_id, fecha_inicio, fecha_fin, hora_inicio, hora_fin')
      .eq('negocio_id', negocioId)
      .is('eliminado_el', null)
      .lte('fecha_inicio', fecha)
      .gte('fecha_fin', fecha),
    supabase
      .from('turnos')
      .select('peluquero_id, fecha_hora_inicio, fecha_hora_fin')
      .eq('negocio_id', negocioId)
      .eq('estado', 'confirmado')
      .is('eliminado_el', null)
      .lt('fecha_hora_inicio', rangoDiaFinUtcIso)
      .gt('fecha_hora_fin', rangoDiaInicioUtcIso),
  ]);

  if (serviciosRes.error) {
    throw new Error(`Error al leer servicios activos: ${serviciosRes.error.message}`);
  }
  if (peluquerosRes.error) {
    throw new Error(`Error al leer profesionales activos: ${peluquerosRes.error.message}`);
  }
  if (especialidadesRes.error) {
    throw new Error(
      `Error al leer especialidades del servicio: ${especialidadesRes.error.message}`,
    );
  }
  if (horariosRes.error) {
    throw new Error(`Error al leer horarios del equipo: ${horariosRes.error.message}`);
  }
  if (excepcionesRes.error) {
    throw new Error(
      `Error al leer excepciones de agenda: ${excepcionesRes.error.message}`,
    );
  }
  if (turnosRes.error) {
    throw new Error(`Error al leer turnos confirmados: ${turnosRes.error.message}`);
  }

  const serviciosActivos = (
    (serviciosRes.data ?? []) as unknown as ServicioRaw[]
  ).map((s) => ({
    id: s.id,
    nombre: s.nombre,
    duracion_minutos: Number(s.duracion_minutos),
    precio_actual: Number(s.precio_actual),
  }));

  const peluquerosActivos = (peluquerosRes.data ?? []) as PeluqueroActivoResumen[];

  const peluqueroIdsDelServicio = new Set(
    ((especialidadesRes.data ?? []) as Array<{ peluquero_id: string }>).map(
      (r) => r.peluquero_id,
    ),
  );

  const horariosPeluqueroDia = (
    (horariosRes.data ?? []) as unknown as HorarioPeluqueroRaw[]
  ).map((h) => ({
    peluquero_id: h.peluquero_id,
    dia_semana: Number(h.dia_semana) as DiaSemana,
    hora_inicio: normalizarHoraMinuto(h.hora_inicio),
    hora_fin: normalizarHoraMinuto(h.hora_fin),
  }));

  const excepcionesFecha = (
    (excepcionesRes.data ?? []) as unknown as ExcepcionRaw[]
  ).map((e) => ({
    peluquero_id: e.peluquero_id ?? null,
    fecha_inicio: e.fecha_inicio,
    fecha_fin: e.fecha_fin,
    hora_inicio: e.hora_inicio ? normalizarHoraMinuto(e.hora_inicio) : null,
    hora_fin: e.hora_fin ? normalizarHoraMinuto(e.hora_fin) : null,
  }));

  const turnosConfirmadosRango = (
    (turnosRes.data ?? []) as unknown as TurnoRaw[]
  ).map((t) => ({
    peluquero_id: t.peluquero_id,
    fecha_hora_inicio: t.fecha_hora_inicio,
    fecha_hora_fin: t.fecha_hora_fin,
    estado: 'confirmado' as const,
  }));

  return {
    serviciosActivos,
    peluquerosActivos,
    peluqueroIdsDelServicio,
    horariosPeluqueroDia,
    excepcionesFecha,
    turnosConfirmadosRango,
  };
}
