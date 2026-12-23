import type {
  GuardarHorariosSemanaInput,
  HorariosNegocioAdminData,
} from '../../../shared/schemas/horarios';
import {
  listarHorariosNegocioActivos,
  reemplazarHorariosNegocioYSincronizar,
} from '../repositories/horariosRepository';
import { listarPeluquerosActivosResumenPorNegocio } from '../repositories/usuariosRepository';
import type { EnvBindings } from '../types';

export async function obtenerHorariosNegocioAdmin(
  env: EnvBindings,
  negocioId: string,
): Promise<HorariosNegocioAdminData> {
  const [franjas, peluquerosActivos] = await Promise.all([
    listarHorariosNegocioActivos(env, negocioId),
    listarPeluquerosActivosResumenPorNegocio(env, negocioId),
  ]);

  const esPeluqueroUnico = peluquerosActivos.length === 1;

  return {
    franjas,
    peluqueros_activos_count: peluquerosActivos.length,
    es_peluquero_unico: esPeluqueroUnico,
    peluquero_unico: esPeluqueroUnico ? peluquerosActivos[0]! : null,
  };
}

/**
 * Reemplaza el horario semanal del local (`horarios_negocio`).
 * Si el negocio tiene exactamente 1 único profesional activo (`es_peluquero = true`,
 * `activo = true`, `eliminado_el IS NULL`), sincroniza automáticamente su agenda
 * en `horarios_peluquero`.
 */
export async function guardarHorariosNegocioAdmin(
  env: EnvBindings,
  negocioId: string,
  input: GuardarHorariosSemanaInput,
): Promise<HorariosNegocioAdminData> {
  const peluquerosActivos = await listarPeluquerosActivosResumenPorNegocio(
    env,
    negocioId,
  );
  const esPeluqueroUnico = peluquerosActivos.length === 1;
  const peluqueroUnico = esPeluqueroUnico ? peluquerosActivos[0]! : null;

  const franjasActualizadas = await reemplazarHorariosNegocioYSincronizar(env, {
    negocioId,
    franjas: input.franjas,
    sincronizarPeluqueroUnicoId: peluqueroUnico ? peluqueroUnico.id : null,
  });

  return {
    franjas: franjasActualizadas,
    peluqueros_activos_count: peluquerosActivos.length,
    es_peluquero_unico: esPeluqueroUnico,
    peluquero_unico: peluqueroUnico,
  };
}
