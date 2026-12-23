import type {
  AjusteRecortePeluquero,
  FranjaHorariaItem,
  GuardarHorariosSemanaInput,
  HorariosPeluqueroAdminData,
  PeluqueroActivoResumen,
  ResumenRecorteCascada,
} from '../../../shared/schemas/horarios';
import {
  calcularRecorteEnCascada,
  validarContencionEnHorarioLocal,
} from '../../../shared/schemas/horariosPeluquero';
import { listarHorariosNegocioActivos } from '../repositories/horariosRepository';
import {
  aplicarCambiosHorariosPeluquero,
  listarHorariosPeluqueroActivos,
  listarHorariosTodosPeluquerosActivos,
} from '../repositories/horariosPeluqueroRepository';
import {
  buscarMiembroEquipoPorId,
  listarMiembrosEquipoPorNegocio,
} from '../repositories/usuariosRepository';
import type { EnvBindings } from '../types';

export class PeluqueroNoEncontradoError extends Error {
  constructor() {
    super('El profesional indicado no existe o no atiende turnos en este local.');
    this.name = 'PeluqueroNoEncontradoError';
  }
}

export class HorarioFueraDelLocalError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'HorarioFueraDelLocalError';
  }
}

/** Valida pertenencia al negocio (tenant del JWT) y que el usuario atienda turnos. */
async function resolverPeluqueroDelNegocio(
  env: EnvBindings,
  negocioId: string,
  peluqueroId: string,
): Promise<PeluqueroActivoResumen> {
  const miembro = await buscarMiembroEquipoPorId(env, negocioId, peluqueroId);
  if (!miembro || !miembro.es_peluquero) {
    throw new PeluqueroNoEncontradoError();
  }
  return { id: miembro.id, nombre: miembro.nombre, apellido: miembro.apellido };
}

export async function obtenerHorariosPeluqueroAdmin(
  env: EnvBindings,
  negocioId: string,
  peluqueroId: string,
): Promise<HorariosPeluqueroAdminData> {
  const peluquero = await resolverPeluqueroDelNegocio(env, negocioId, peluqueroId);
  const [franjas, franjasLocal] = await Promise.all([
    listarHorariosPeluqueroActivos(env, negocioId, peluquero.id),
    listarHorariosNegocioActivos(env, negocioId),
  ]);

  return { peluquero, franjas, franjas_local: franjasLocal };
}

/**
 * Reemplaza el esquema semanal de UN profesional (`horarios_peluquero`) exigiendo que cada
 * franja quede estrictamente contenida dentro del horario vigente del local (`horarios_negocio`).
 */
export async function guardarHorariosPeluqueroAdmin(
  env: EnvBindings,
  negocioId: string,
  peluqueroId: string,
  input: GuardarHorariosSemanaInput,
): Promise<HorariosPeluqueroAdminData> {
  const peluquero = await resolverPeluqueroDelNegocio(env, negocioId, peluqueroId);
  const [franjasLocal, previas] = await Promise.all([
    listarHorariosNegocioActivos(env, negocioId),
    listarHorariosPeluqueroActivos(env, negocioId, peluquero.id),
  ]);

  const errorContencion = validarContencionEnHorarioLocal(input.franjas, franjasLocal);
  if (errorContencion) {
    throw new HorarioFueraDelLocalError(errorContencion);
  }

  const franjas = await aplicarCambiosHorariosPeluquero(env, {
    negocioId,
    peluqueroId: peluquero.id,
    insertar: input.franjas,
    archivarIds: previas.map((f) => f.id),
  });

  return { peluquero, franjas, franjas_local: franjasLocal };
}

/**
 * Recorte en cascada: tras guardar el nuevo horario del local, ajusta `horarios_peluquero`
 * de todo el equipo a la intersección con `horarios_negocio` (por día). Las franjas que
 * quedan vacías o cuyo día el local ya no abre se archivan con soft delete.
 */
export async function aplicarRecorteEnCascada(
  env: EnvBindings,
  negocioId: string,
  franjasNegocio: FranjaHorariaItem[],
): Promise<ResumenRecorteCascada> {
  const todas = await listarHorariosTodosPeluquerosActivos(env, negocioId);
  const porPeluquero = new Map<string, typeof todas>();
  for (const fila of todas) {
    const lista = porPeluquero.get(fila.peluquero_id) ?? [];
    lista.push(fila);
    porPeluquero.set(fila.peluquero_id, lista);
  }

  const resumen: ResumenRecorteCascada = {
    peluqueros_afectados: [],
    total_recortadas: 0,
    total_eliminadas: 0,
  };

  let nombres: Map<string, { nombre: string; apellido: string }> | null = null;

  for (const [peluqueroId, filas] of porPeluquero.entries()) {
    const plan = calcularRecorteEnCascada(filas, franjasNegocio);
    if (plan.archivar_ids.length === 0) {
      continue;
    }

    await aplicarCambiosHorariosPeluquero(env, {
      negocioId,
      peluqueroId,
      insertar: plan.insertar,
      archivarIds: plan.archivar_ids,
    });

    if (!nombres) {
      const miembros = await listarMiembrosEquipoPorNegocio(env, negocioId);
      nombres = new Map(
        miembros.map((m) => [m.id, { nombre: m.nombre, apellido: m.apellido }]),
      );
    }
    const persona = nombres.get(peluqueroId);
    const ajuste: AjusteRecortePeluquero = {
      peluquero_id: peluqueroId,
      nombre: persona?.nombre ?? 'Profesional',
      apellido: persona?.apellido ?? '',
      franjas_recortadas: plan.franjas_recortadas,
      franjas_eliminadas: plan.franjas_eliminadas,
      dias_afectados: plan.dias_afectados,
    };
    resumen.peluqueros_afectados.push(ajuste);
    resumen.total_recortadas += plan.franjas_recortadas;
    resumen.total_eliminadas += plan.franjas_eliminadas;
  }

  return resumen;
}
