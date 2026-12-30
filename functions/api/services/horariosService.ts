import type {
  GuardarHorariosSemanaInput,
  HorariosNegocioAdminData,
} from '../../../shared/schemas/horarios';
import {
  listarHorariosNegocioActivos,
  reemplazarHorariosNegocioYSincronizar,
} from '../repositories/horariosRepository';
import { listarPeluquerosActivosResumenPorNegocio } from '../repositories/usuariosRepository';
import type { AuthContext, EnvBindings } from '../types';
import {
  aplicarRecorteEnCascada,
  HorarioPermisoDenegadoError,
} from './horariosPeluqueroService';

export interface HorariosNegocioServiceDeps {
  listarHorariosNegocioActivos: typeof listarHorariosNegocioActivos;
  listarPeluquerosActivosResumenPorNegocio: typeof listarPeluquerosActivosResumenPorNegocio;
  reemplazarHorariosNegocioYSincronizar: typeof reemplazarHorariosNegocioYSincronizar;
  aplicarRecorteEnCascada: typeof aplicarRecorteEnCascada;
}

const DEFAULT_DEPS: HorariosNegocioServiceDeps = {
  listarHorariosNegocioActivos,
  listarPeluquerosActivosResumenPorNegocio,
  reemplazarHorariosNegocioYSincronizar,
  aplicarRecorteEnCascada,
};

/**
 * Consulta el horario de apertura del local (`horarios_negocio`).
 * - `admin`: recibe las franjas y el listado de profesionales activos del local.
 * - `peluquero`: recibe las franjas en modo referencia de solo lectura sin exponer a otros compañeros.
 */
export async function obtenerHorariosNegocioAdmin(
  env: EnvBindings,
  auth: AuthContext,
  depsOverride: Partial<HorariosNegocioServiceDeps> = {},
): Promise<HorariosNegocioAdminData> {
  const deps: HorariosNegocioServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };

  if (auth.rol !== 'admin') {
    const franjas = await deps.listarHorariosNegocioActivos(env, auth.negocioId);
    const propio = auth.esPeluquero
      ? [
          {
            id: auth.usuarioId,
            nombre: auth.usuario.nombre,
            apellido: auth.usuario.apellido,
          },
        ]
      : [];

    return {
      franjas,
      peluqueros_activos_count: propio.length,
      es_peluquero_unico: false,
      peluquero_unico: null,
      peluqueros_activos: propio,
      recorte_cascada: null,
    };
  }

  const [franjas, peluquerosActivos] = await Promise.all([
    deps.listarHorariosNegocioActivos(env, auth.negocioId),
    deps.listarPeluquerosActivosResumenPorNegocio(env, auth.negocioId),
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
 * Reemplaza el horario semanal del local (`horarios_negocio`). Exclusivo de `admin`.
 */
export async function guardarHorariosNegocioAdmin(
  env: EnvBindings,
  auth: AuthContext,
  input: GuardarHorariosSemanaInput,
  depsOverride: Partial<HorariosNegocioServiceDeps> = {},
): Promise<HorariosNegocioAdminData> {
  if (auth.rol !== 'admin') {
    throw new HorarioPermisoDenegadoError(
      'Solo el administrador puede modificar el horario general del local.',
    );
  }

  const deps: HorariosNegocioServiceDeps = { ...DEFAULT_DEPS, ...depsOverride };
  const peluquerosActivos = await deps.listarPeluquerosActivosResumenPorNegocio(
    env,
    auth.negocioId,
  );
  const esPeluqueroUnico = peluquerosActivos.length === 1;
  const peluqueroUnico = esPeluqueroUnico ? peluquerosActivos[0]! : null;

  const franjasActualizadas = await deps.reemplazarHorariosNegocioYSincronizar(
    env,
    {
      negocioId: auth.negocioId,
      franjas: input.franjas,
      sincronizarPeluqueroUnicoId: peluqueroUnico ? peluqueroUnico.id : null,
    },
  );

  let recorteCascada = null;
  if (!esPeluqueroUnico) {
    try {
      recorteCascada = await deps.aplicarRecorteEnCascada(
        env,
        auth.negocioId,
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
