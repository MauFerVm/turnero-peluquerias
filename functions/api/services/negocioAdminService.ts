import type {
  ActualizarNegocioInput,
  NegocioConfigAdminItem,
} from '../../../shared/schemas/negocio';
import {
  actualizarDatosNegocioPorId,
  obtenerNegocioActivoPorId,
} from '../repositories/negociosRepository';
import type { EnvBindings, NegocioTenant } from '../types';

export type NegocioAdminResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 404; error: string };

function mapearNegocioConfigAdmin(tenant: NegocioTenant): NegocioConfigAdminItem {
  return {
    nombre_comercial: tenant.nombre_comercial,
    subdominio_prueba: tenant.subdominio_prueba,
    dominio_personalizado: tenant.dominio_personalizado,
    direccion: tenant.direccion,
    url_google_maps: tenant.url_google_maps,
    whatsapp: tenant.whatsapp,
    instagram: tenant.instagram,
    facebook: tenant.facebook,
    correo_contacto: tenant.correo_contacto,
    margen_cancelacion_horas: Number(tenant.margen_cancelacion_horas),
    max_fotos_galeria: Number(tenant.max_fotos_galeria),
    max_turnos_activos_cliente:
      tenant.max_turnos_activos_cliente === null
        ? null
        : Number(tenant.max_turnos_activos_cliente),
  };
}

export async function obtenerConfiguracionNegocioAdmin(
  env: EnvBindings,
  negocioId: string,
): Promise<NegocioAdminResult<NegocioConfigAdminItem>> {
  const negocio = await obtenerNegocioActivoPorId(env, negocioId);
  if (!negocio) {
    return {
      ok: false,
      status: 404,
      error: 'No se encontró el negocio asociado a la sesión.',
    };
  }

  return {
    ok: true,
    data: mapearNegocioConfigAdmin(negocio),
  };
}

export async function actualizarConfiguracionNegocioAdmin(
  env: EnvBindings,
  negocioId: string,
  patch: ActualizarNegocioInput,
): Promise<NegocioAdminResult<NegocioConfigAdminItem>> {
  const actualizado = await actualizarDatosNegocioPorId(env, negocioId, patch);
  if (!actualizado) {
    return {
      ok: false,
      status: 404,
      error: 'No se encontró el negocio para actualizar.',
    };
  }

  return {
    ok: true,
    data: mapearNegocioConfigAdmin(actualizado),
  };
}
