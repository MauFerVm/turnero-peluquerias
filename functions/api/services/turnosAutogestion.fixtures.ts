import { vi } from 'vitest';
import { reprogramarTurnoPublicoSchema } from '../../../shared/schemas/turnosAutogestion';
import type { InsumosDisponibilidadNegocio } from '../repositories/disponibilidadRepository';
import type { TurnoAutogestionRow } from '../repositories/turnosAutogestionRepository';
import type { EnvBindings, NegocioTenant } from '../types';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import type { AutogestionDeps } from './turnosAutogestionService';
import type { ReprogramarTurnoDeps } from './turnosReprogramacionService';

export const NEGOCIO_ID = '11111111-1111-4111-8111-111111111111';
export const TURNO_ID = '22222222-2222-4222-8222-222222222222';
export const SERVICIO_ID = '33333333-3333-4333-8333-333333333333';
export const PELUQUERO_ID = '44444444-4444-4444-8444-444444444444';
export const CLIENTE_ID = '55555555-5555-4555-8555-555555555555';
export const TOKEN_VIEJO = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
export const TOKEN_NUEVO = '66666666-7777-4888-8999-aaaaaaaaaaaa';

export const FECHA_TURNO = '2026-12-29'; // Martes (dia_semana = 2)
export const AHORA = new Date(cordobaLocalAIsoUtc('2026-12-28', '10:00'));

export const ENV: EnvBindings = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test',
};

export function crearTenant(parche: Partial<NegocioTenant> = {}): NegocioTenant {
  return {
    id: NEGOCIO_ID,
    nombre_comercial: 'Peluquería Demo',
    subdominio_prueba: 'demo.turnero.local',
    dominio_personalizado: null,
    plantilla_landing: 'clasica',
    clave_config_estatica: 'peluqueria-demo',
    direccion: 'Av. Colón 1234',
    url_google_maps: null,
    whatsapp: '3515550100',
    instagram: null,
    facebook: null,
    correo_contacto: null,
    foto_portada_url: null,
    sobre_nosotros: null,
    margen_cancelacion_horas: 3,
    max_fotos_galeria: 10,
    max_turnos_activos_cliente: 2,
    estado_suscripcion: 'activo',
    ...parche,
  };
}

/** Store en memoria que imita los filtros atómicos del repositorio real. */
export function crearStore(parche: Partial<TurnoAutogestionRow> = {}) {
  const fila: TurnoAutogestionRow = {
    id: TURNO_ID,
    negocio_id: NEGOCIO_ID,
    peluquero_id: PELUQUERO_ID,
    servicio_id: SERVICIO_ID,
    cliente_id: CLIENTE_ID,
    fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_TURNO, '10:00'),
    fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_TURNO, '10:45'),
    precio_historico: 12500,
    duracion_minutos_historica: 45,
    estado: 'confirmado',
    token_autogestion: TOKEN_VIEJO,
    token_invalidado_el: null,
    cantidad_reprogramaciones: 0,
    peluquero: { id: PELUQUERO_ID, nombre: 'Ana', apellido: 'Gómez' },
    servicio: { id: SERVICIO_ID, nombre: 'Corte Clásico' },
    cliente: {
      id: CLIENTE_ID,
      nombre: 'Juan',
      apellido: 'Pérez',
      correo: 'juan@ejemplo.com',
      celular: '3515550199',
    },
    ...parche,
  };

  const buscar = vi.fn<AutogestionDeps['buscarTurnoAutogestionPorToken']>(
    async (_env, p) =>
      fila.negocio_id === p.negocioId && fila.token_autogestion === p.token
        ? { ...fila }
        : null,
  );

  const cancelar = vi.fn<AutogestionDeps['cancelarTurnoPorCliente']>(
    async (_env, p) => {
      if (
        fila.id !== p.turnoId ||
        fila.negocio_id !== p.negocioId ||
        fila.estado !== 'confirmado' ||
        fila.token_autogestion !== p.tokenActual
      ) {
        return false;
      }
      fila.estado = 'cancelado_por_cliente';
      fila.token_autogestion = p.nuevoToken;
      fila.token_invalidado_el = p.ahoraIso;
      return true;
    },
  );

  const reprogramar = vi.fn<ReprogramarTurnoDeps['reprogramarTurnoAtomico']>(
    async (_env, p) => {
      if (
        fila.id !== p.turnoId ||
        fila.estado !== 'confirmado' ||
        fila.token_autogestion !== p.tokenActual ||
        fila.cantidad_reprogramaciones !== p.cantidadReprogramacionesActual
      ) {
        return null;
      }
      fila.fecha_hora_inicio = p.fechaHoraInicioIso;
      fila.fecha_hora_fin = p.fechaHoraFinIso;
      fila.peluquero_id = p.peluqueroId;
      fila.cantidad_reprogramaciones += 1;
      fila.token_autogestion = p.nuevoToken;
      return {
        id: fila.id,
        peluquero_id: fila.peluquero_id,
        fecha_hora_inicio: fila.fecha_hora_inicio,
        fecha_hora_fin: fila.fecha_hora_fin,
        cantidad_reprogramaciones: fila.cantidad_reprogramaciones,
        token_autogestion: fila.token_autogestion,
      };
    },
  );

  return { fila, buscar, cancelar, reprogramar };
}

export function crearInsumos(): InsumosDisponibilidadNegocio {
  return {
    serviciosActivos: [
      { id: SERVICIO_ID, nombre: 'Corte Clásico', duracion_minutos: 45, precio_actual: 15000 },
      { id: '99999999-9999-4999-8999-999999999999', nombre: 'Barba', duracion_minutos: 30, precio_actual: 7000 },
    ],
    peluquerosActivos: [{ id: PELUQUERO_ID, nombre: 'Ana', apellido: 'Gómez' }],
    peluqueroIdsDelServicio: new Set([PELUQUERO_ID]),
    duracionesServiciosPorPeluquero: { [PELUQUERO_ID]: [30, 45] },
    localAbiertoHabitualmenteDia: true,
    horariosPeluqueroDia: [
      { peluquero_id: PELUQUERO_ID, dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' },
    ],
    excepcionesFecha: [],
    // El propio turno (10:00–10:45) figura como ocupado en la consulta de agenda.
    turnosConfirmadosRango: [
      {
        id: TURNO_ID,
        peluquero_id: PELUQUERO_ID,
        fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_TURNO, '10:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_TURNO, '10:45'),
        estado: 'confirmado',
      },
    ],
  };
}

export function crearDepsReprogramar(
  store: ReturnType<typeof crearStore>,
  parche: Partial<ReprogramarTurnoDeps> = {},
) {
  const enviarCorreo = vi.fn<ReprogramarTurnoDeps['enviarCorreo']>(async () => ({
    ok: true,
    proveedor: 'console' as const,
    id: 'console-local',
  }));
  const deps: Partial<ReprogramarTurnoDeps> = {
    ahora: AHORA,
    origin: 'https://turnos.peluqueriademo.com.ar',
    generarToken: () => TOKEN_NUEVO,
    buscarTurnoAutogestionPorToken: store.buscar,
    obtenerInsumosDisponibilidadNegocio: vi.fn(async () => crearInsumos()),
    reprogramarTurnoAtomico: store.reprogramar,
    enviarCorreo,
    ...parche,
  };
  return { deps, enviarCorreo };
}

export const INPUT_MISMO_DIA = reprogramarTurnoPublicoSchema.parse({
  fecha: FECHA_TURNO,
  hora_inicio: '10:15', // solapa con el propio turno 10:00–10:45
  peluquero_id: 'cualquiera',
});

