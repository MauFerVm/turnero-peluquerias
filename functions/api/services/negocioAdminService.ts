import {
  type ActualizarNegocioInput,
  type NegocioConfigAdminItem,
  normalizarPlantillaLanding,
  type PerfilPublicoNegocioData,
} from '../../../shared/schemas/negocio';
import { listarGaleriaPublicaPorNegocio } from '../repositories/galeriaPublicaRepository';
import { listarHorariosNegocioActivos } from '../repositories/horariosRepository';
import {
  actualizarDatosNegocioPorId,
  obtenerNegocioActivoPorId,
} from '../repositories/negociosRepository';
import { listarServiciosPublicosActivosPorNegocio } from '../repositories/serviciosRepository';
import { listarIdsPeluquerosActivosPorNegocio } from '../repositories/usuariosRepository';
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
    foto_portada_url: tenant.foto_portada_url ?? null,
    sobre_nosotros: tenant.sobre_nosotros ?? null,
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

/**
 * Obtiene en modo solo lectura los datos públicos del local resuelto por `Host`,
 * junto con sus horarios de apertura (`horarios_negocio`) y fotos activas de galería.
 */
export async function obtenerPerfilPublicoNegocio(
  env: EnvBindings,
  tenant: NegocioTenant,
): Promise<PerfilPublicoNegocioData> {
  const [horariosRaw, galeria, servicios, idsPeluquerosActivos] =
    await Promise.all([
      listarHorariosNegocioActivos(env, tenant.id),
      listarGaleriaPublicaPorNegocio(env, tenant.id, tenant.max_fotos_galeria),
      listarServiciosPublicosActivosPorNegocio(env, tenant.id),
      listarIdsPeluquerosActivosPorNegocio(env, tenant.id),
    ]);

  return {
    negocio: {
      plantilla_landing: normalizarPlantillaLanding(tenant.plantilla_landing),
      nombre_comercial: tenant.nombre_comercial,
      subdominio_prueba: tenant.subdominio_prueba,
      dominio_personalizado: tenant.dominio_personalizado,
      clave_config_estatica: tenant.clave_config_estatica,
      direccion: tenant.direccion,
      url_google_maps: tenant.url_google_maps,
      whatsapp: tenant.whatsapp,
      instagram: tenant.instagram,
      facebook: tenant.facebook,
      correo_contacto: tenant.correo_contacto,
      foto_portada_url: tenant.foto_portada_url ?? null,
      sobre_nosotros: tenant.sobre_nosotros ?? null,
      margen_cancelacion_horas: Number(tenant.margen_cancelacion_horas),
      max_fotos_galeria: Number(tenant.max_fotos_galeria),
      max_turnos_activos_cliente:
        tenant.max_turnos_activos_cliente === null
          ? null
          : Number(tenant.max_turnos_activos_cliente),
      estado_suscripcion: tenant.estado_suscripcion,
    },
    horarios: horariosRaw.map(({ dia_semana, hora_inicio, hora_fin }) => ({
      dia_semana,
      hora_inicio,
      hora_fin,
    })),
    galeria,
    servicios,
    total_peluqueros_activos: idsPeluquerosActivos.length,
  };
}
