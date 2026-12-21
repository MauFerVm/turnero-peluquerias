import type {
  ActualizarMiembroEquipoInput,
  AsignarServiciosMiembroInput,
  CrearPeluqueroInput,
  MiembroEquipoItem,
} from '../../../shared/schemas/equipo';
import type { ServicioItem } from '../../../shared/schemas/servicios';
import {
  listarEspecialidadesDePeluquero,
  listarEspecialidadesPorNegocio,
  listarServiciosPorNegocio,
  obtenerIdsServiciosExistentesDelNegocio,
  reemplazarServiciosDePeluquero,
} from '../repositories/serviciosRepository';
import {
  actualizarMiembroEquipoPorId,
  buscarMiembroEquipoPorId,
  CorreoUsuarioDuplicadoError,
  eliminarPeluqueroSoftDelete,
  existeCorreoActivoEnUsuarios,
  insertarPeluqueroNegocio,
  listarMiembrosEquipoPorNegocio,
  type MiembroEquipoRow,
} from '../repositories/usuariosRepository';
import type { AuthContext, EnvBindings } from '../types';
import { hashPassword } from '../utils/password';

export type EquipoMutationResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 400 | 403 | 404 | 409; error: string };

export interface EquipoYCatalogoData {
  miembros: MiembroEquipoItem[];
  servicios_catalogo: ServicioItem[];
}

function armarMiembroItem(
  row: MiembroEquipoRow,
  servicioIds: string[],
): MiembroEquipoItem {
  return {
    id: row.id,
    nombre: row.nombre,
    apellido: row.apellido,
    correo: row.correo.trim().toLowerCase(),
    rol: row.rol,
    es_peluquero: row.es_peluquero,
    activo: row.activo,
    servicio_ids: row.es_peluquero ? servicioIds : [],
    creado_el: row.creado_el,
    actualizado_el: row.actualizado_el,
  };
}

export async function obtenerEquipoYCatalogoNegocio(
  env: EnvBindings,
  negocioId: string,
): Promise<EquipoYCatalogoData> {
  const [miembrosBase, serviciosCatalogo, especialidades] = await Promise.all([
    listarMiembrosEquipoPorNegocio(env, negocioId),
    listarServiciosPorNegocio(env, negocioId),
    listarEspecialidadesPorNegocio(env, negocioId),
  ]);

  const serviciosVigentesIds = new Set(serviciosCatalogo.map((s) => s.id));
  const especialidadesPorPeluquero = new Map<string, string[]>();

  for (const rel of especialidades) {
    if (!serviciosVigentesIds.has(rel.servicio_id)) {
      continue;
    }
    const lista = especialidadesPorPeluquero.get(rel.peluquero_id) ?? [];
    lista.push(rel.servicio_id);
    especialidadesPorPeluquero.set(rel.peluquero_id, lista);
  }

  const miembros = miembrosBase.map((row) =>
    armarMiembroItem(row, especialidadesPorPeluquero.get(row.id) ?? []),
  );

  return {
    miembros,
    servicios_catalogo: serviciosCatalogo,
  };
}

export async function crearPeluqueroEquipoNegocio(
  env: EnvBindings,
  negocioId: string,
  input: CrearPeluqueroInput,
): Promise<EquipoMutationResult<MiembroEquipoItem>> {
  const correoEnUso = await existeCorreoActivoEnUsuarios(env, input.correo);
  if (correoEnUso) {
    return {
      ok: false,
      status: 409,
      error: 'Ya existe un usuario activo registrado con ese correo electrónico.',
    };
  }

  if (input.servicio_ids.length > 0) {
    const validosSet = await obtenerIdsServiciosExistentesDelNegocio(
      env,
      negocioId,
      input.servicio_ids,
    );
    if (validosSet.size !== input.servicio_ids.length) {
      return {
        ok: false,
        status: 400,
        error:
          'Uno o más servicios seleccionados no pertenecen al catálogo activo de este local.',
      };
    }
  }

  const contrasenaHash = await hashPassword(input.contrasena);

  try {
    const creado = await insertarPeluqueroNegocio(env, {
      negocioId,
      nombre: input.nombre,
      apellido: input.apellido,
      correo: input.correo,
      contrasenaHash,
      activo: input.activo,
    });

    if (input.servicio_ids.length > 0) {
      await reemplazarServiciosDePeluquero(
        env,
        negocioId,
        creado.id,
        input.servicio_ids,
      );
    }

    return {
      ok: true,
      data: armarMiembroItem(creado, input.servicio_ids),
    };
  } catch (err) {
    if (err instanceof CorreoUsuarioDuplicadoError) {
      return {
        ok: false,
        status: 409,
        error: err.message,
      };
    }
    throw err;
  }
}

export async function editarMiembroEquipoNegocio(
  env: EnvBindings,
  auth: AuthContext,
  miembroId: string,
  patch: ActualizarMiembroEquipoInput,
): Promise<EquipoMutationResult<MiembroEquipoItem>> {
  const miembroActual = await buscarMiembroEquipoPorId(
    env,
    auth.negocioId,
    miembroId,
  );

  if (!miembroActual) {
    return {
      ok: false,
      status: 404,
      error: 'El integrante solicitado no existe o ya fue eliminado.',
    };
  }

  // Protección innegociable: el admin logueado no puede desactivarse a sí mismo (ni a un rol admin)
  if (
    patch.activo === false &&
    (miembroActual.id === auth.usuarioId || miembroActual.rol === 'admin')
  ) {
    return {
      ok: false,
      status: 403,
      error: 'No podés desactivar tu propio usuario administrador.',
    };
  }

  // Un usuario con rol 'peluquero' siempre debe tener es_peluquero = true (restricción CHECK de BD)
  if (miembroActual.rol === 'peluquero' && patch.es_peluquero === false) {
    return {
      ok: false,
      status: 400,
      error:
        'Un integrante con rol peluquero debe mantener habilitada la atención de turnos.',
    };
  }

  if (
    patch.correo !== undefined &&
    patch.correo !== miembroActual.correo.trim().toLowerCase()
  ) {
    const correoEnUso = await existeCorreoActivoEnUsuarios(
      env,
      patch.correo,
      miembroActual.id,
    );
    if (correoEnUso) {
      return {
        ok: false,
        status: 409,
        error: 'Ya existe otro usuario activo con ese correo electrónico.',
      };
    }
  }

  const contrasenaHash =
    patch.contrasena !== undefined
      ? await hashPassword(patch.contrasena)
      : undefined;

  try {
    const actualizado = await actualizarMiembroEquipoPorId(
      env,
      auth.negocioId,
      miembroActual.id,
      {
        nombre: patch.nombre,
        apellido: patch.apellido,
        correo: patch.correo,
        contrasena_hash: contrasenaHash,
        activo: patch.activo,
        es_peluquero: patch.es_peluquero,
      },
    );

    if (!actualizado) {
      return {
        ok: false,
        status: 404,
        error: 'El integrante solicitado no existe o ya fue eliminado.',
      };
    }

    if (!actualizado.es_peluquero) {
      await reemplazarServiciosDePeluquero(
        env,
        auth.negocioId,
        actualizado.id,
        [],
      );
      return {
        ok: true,
        data: armarMiembroItem(actualizado, []),
      };
    }

    const [asignadosRaw, catalogo] = await Promise.all([
      listarEspecialidadesDePeluquero(env, auth.negocioId, actualizado.id),
      listarServiciosPorNegocio(env, auth.negocioId),
    ]);
    const vigentesSet = new Set(catalogo.map((s) => s.id));
    const asignadosVigentes = asignadosRaw.filter((id) => vigentesSet.has(id));

    return {
      ok: true,
      data: armarMiembroItem(actualizado, asignadosVigentes),
    };
  } catch (err) {
    if (err instanceof CorreoUsuarioDuplicadoError) {
      return {
        ok: false,
        status: 409,
        error: err.message,
      };
    }
    throw err;
  }
}

/**
 * Reemplaza las especialidades (`peluquero_servicios`) de cualquier integrante
 * con `es_peluquero = true` del negocio, incluyendo al `admin` mixto.
 */
export async function asignarServiciosMiembroNegocio(
  env: EnvBindings,
  negocioId: string,
  miembroId: string,
  input: AsignarServiciosMiembroInput,
): Promise<EquipoMutationResult<MiembroEquipoItem>> {
  const miembro = await buscarMiembroEquipoPorId(env, negocioId, miembroId);
  if (!miembro) {
    return {
      ok: false,
      status: 404,
      error: 'El integrante solicitado no existe o ya fue eliminado.',
    };
  }

  if (!miembro.es_peluquero) {
    return {
      ok: false,
      status: 400,
      error:
        'Solo se pueden asignar servicios a usuarios que atienden turnos (es_peluquero = true).',
    };
  }

  if (input.servicio_ids.length > 0) {
    const validosSet = await obtenerIdsServiciosExistentesDelNegocio(
      env,
      negocioId,
      input.servicio_ids,
    );
    if (validosSet.size !== input.servicio_ids.length) {
      return {
        ok: false,
        status: 400,
        error:
          'Uno o más servicios seleccionados no pertenecen al catálogo activo de este local.',
      };
    }
  }

  await reemplazarServiciosDePeluquero(
    env,
    negocioId,
    miembro.id,
    input.servicio_ids,
  );

  return {
    ok: true,
    data: armarMiembroItem(miembro, input.servicio_ids),
  };
}

export async function eliminarMiembroEquipoNegocio(
  env: EnvBindings,
  auth: AuthContext,
  miembroId: string,
): Promise<EquipoMutationResult<{ id: string }>> {
  if (miembroId === auth.usuarioId) {
    return {
      ok: false,
      status: 403,
      error: 'No podés eliminar tu propio usuario administrador.',
    };
  }

  const miembro = await buscarMiembroEquipoPorId(
    env,
    auth.negocioId,
    miembroId,
  );
  if (!miembro) {
    return {
      ok: false,
      status: 404,
      error: 'El integrante solicitado no existe o ya fue eliminado.',
    };
  }

  if (miembro.rol === 'admin') {
    return {
      ok: false,
      status: 403,
      error: 'No está permitido eliminar al usuario administrador del local.',
    };
  }

  await reemplazarServiciosDePeluquero(env, auth.negocioId, miembro.id, []);
  const eliminado = await eliminarPeluqueroSoftDelete(
    env,
    auth.negocioId,
    miembro.id,
  );

  if (!eliminado) {
    return {
      ok: false,
      status: 404,
      error: 'El integrante solicitado no existe o ya fue eliminado.',
    };
  }

  return {
    ok: true,
    data: { id: miembro.id },
  };
}
