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
import { aplicarRecorteEnCascada } from './horariosPeluqueroService';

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
    peluqueros_activos: peluquerosActivos,
    recorte_cascada: null,
  };
}

/**
 * Reemplaza el horario semanal del local (`horarios_negocio`).
 * - 1 único profesional activo: sincroniza 1:1 su agenda en `horarios_peluquero` (Paso 4.1).
 * - 2 o más profesionales: aplica el recorte en cascada sobre `horarios_peluquero` (Paso 4.2)
 *   y devuelve el resumen de ajustes. Si ningún horario individual excede al local, no hay cambios.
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

  let recorteCascada = null;
  if (!esPeluqueroUnico) {
    try {
      recorteCascada = await aplicarRecorteEnCascada(
        env,
        negocioId,
        franjasActualizadas,
      );
    } catch (err) {
      const detalle = err instanceof Error ? err.message : 'Error desconocido.';
      throw new Error(
        `Los horarios del local se guardaron, pero no se pudo completar el recorte automático del equipo (${detalle}). Volvé a guardar para reintentar.`,
      );
    }
  }

  return {
    franjas: franjasActualizadas,
    peluqueros_activos_count: peluquerosActivos.length,
    es_peluquero_unico: esPeluqueroUnico,
    peluquero_unico: peluqueroUnico,
    peluqueros_activos: peluquerosActivos,
    recorte_cascada:
      recorteCascada && recorteCascada.peluqueros_afectados.length > 0
        ? recorteCascada
        : null,
  };
}
