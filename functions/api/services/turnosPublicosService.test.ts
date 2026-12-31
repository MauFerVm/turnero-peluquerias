import { describe, expect, it, vi } from 'vitest';
import { crearTurnoPublicoSchema } from '../../../shared/schemas/turnosPublicos';
import type { ClienteNegocioRow } from '../repositories/clientesRepository';
import type { InsumosDisponibilidadNegocio } from '../repositories/disponibilidadRepository';
import {
  esErrorSolapamientoTurnoPostgres,
  TurnoConcurrencia23P01Error,
} from '../repositories/turnosPublicosRepository';
import type { EnvBindings, NegocioTenant } from '../types';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  crearReservaPublica,
  type CrearReservaPublicaDeps,
  ReservaConflictoHorarioError,
  ReservaNoEncontradaError,
  ReservaValidacionNegocioError,
  resolverAccionClienteReserva,
} from './turnosPublicosService';

const NEGOCIO_ID = '11111111-1111-4111-8111-111111111111';
const SERVICIO_CORTE_ID = '22222222-2222-4222-8222-222222222222';
const PELUQUERO_ANA_ID = '33333333-3333-4333-8333-333333333333';
const PELUQUERO_BRUNO_ID = '44444444-4444-4444-8444-444444444444';
const CLIENTE_JUAN_ID = '55555555-5555-4555-8555-555555555555';
const TURNO_NUEVO_ID = '66666666-6666-4666-8666-666666666666';
const TOKEN_AUTOGESTION_FIJO = '77777777-7777-4777-8777-777777777777';

const FECHA_MARTES = '2026-12-29'; // dia_semana = 2 en Córdoba
const AHORA_LUNES = new Date(cordobaLocalAIsoUtc('2026-12-28', '10:00'));

const ENV_MOCK: EnvBindings = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-test',
};

const TENANT_BASE: NegocioTenant = {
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
};

function crearInsumosBase(): InsumosDisponibilidadNegocio {
  return {
    serviciosActivos: [
      { id: SERVICIO_CORTE_ID, nombre: 'Corte Clásico', duracion_minutos: 45, precio_actual: 12500 },
      { id: '99999999-9999-4999-8999-999999999999', nombre: 'Barba', duracion_minutos: 30, precio_actual: 7000 },
    ],
    peluquerosActivos: [
      { id: PELUQUERO_ANA_ID, nombre: 'Ana', apellido: 'Gómez' },
      { id: PELUQUERO_BRUNO_ID, nombre: 'Bruno', apellido: 'Díaz' },
    ],
    peluqueroIdsDelServicio: new Set([PELUQUERO_ANA_ID, PELUQUERO_BRUNO_ID]),
    duracionesServiciosPorPeluquero: {
      [PELUQUERO_ANA_ID]: [45, 30],
      [PELUQUERO_BRUNO_ID]: [45, 30],
    },
    localAbiertoHabitualmenteDia: true,
    horariosPeluqueroDia: [
      { peluquero_id: PELUQUERO_ANA_ID, dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' },
      { peluquero_id: PELUQUERO_BRUNO_ID, dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' },
    ],
    excepcionesFecha: [],
    turnosConfirmadosRango: [
      {
        // Bruno tiene 10:00–10:45 ocupado -> 10:45 queda adyacente para Bruno
        peluquero_id: PELUQUERO_BRUNO_ID,
        fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '10:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '10:45'),
        estado: 'confirmado',
      },
    ],
  };
}

function crearDepsMock(overrides: Partial<CrearReservaPublicaDeps> = {}): CrearReservaPublicaDeps {
  return {
    ahora: AHORA_LUNES,
    generarTokenAutogestion: () => TOKEN_AUTOGESTION_FIJO,
    obtenerInsumosDisponibilidadNegocio: vi.fn<CrearReservaPublicaDeps['obtenerInsumosDisponibilidadNegocio']>(
      async () => crearInsumosBase(),
    ),
    buscarClientesActivosPorCorreoOCelular: vi.fn<CrearReservaPublicaDeps['buscarClientesActivosPorCorreoOCelular']>(
      async () => [],
    ),
    contarTurnosActivosDeClientes: vi.fn<CrearReservaPublicaDeps['contarTurnosActivosDeClientes']>(async () => 0),
    insertarClienteNegocio: vi.fn<CrearReservaPublicaDeps['insertarClienteNegocio']>(async (_env, params) => ({
      id: CLIENTE_JUAN_ID,
      negocio_id: params.negocioId,
      nombre: params.nombre,
      apellido: params.apellido,
      correo: params.correo,
      celular: params.celular,
      actualizado_el: '2026-12-28T13:00:00.000Z',
    })),
    actualizarContactoClientePorId: vi.fn<CrearReservaPublicaDeps['actualizarContactoClientePorId']>(
      async (_env, params) => ({
        id: params.clienteId,
        negocio_id: params.negocioId,
        nombre: 'Juan',
        apellido: 'Pérez',
        correo: params.correo ?? 'juan@ejemplo.com',
        celular: params.celular ?? '3515550199',
        actualizado_el: '2026-12-28T13:00:00.000Z',
      }),
    ),
    insertarTurnoPublicoConfirmado: vi.fn<CrearReservaPublicaDeps['insertarTurnoPublicoConfirmado']>(
      async (_env, params) => ({
        id: TURNO_NUEVO_ID,
        negocio_id: params.negocioId,
        peluquero_id: params.peluqueroId,
        servicio_id: params.servicioId,
        cliente_id: params.clienteId,
        fecha_hora_inicio: params.fechaHoraInicioIso,
        fecha_hora_fin: params.fechaHoraFinIso,
        precio_historico: params.precioHistorico,
        duracion_minutos_historica: params.duracionMinutosHistorica,
        estado: 'confirmado' as const,
        token_autogestion: params.tokenAutogestion,
        creado_el: '2026-12-28T13:00:00.000Z',
      }),
    ),
    enviarCorreo: vi.fn<CrearReservaPublicaDeps['enviarCorreo']>(async () => ({
      ok: true,
      proveedor: 'console' as const,
      id: 'console-mock',
    })),
    ...overrides,
  };
}

describe('crearTurnoPublicoSchema (validaciones y normalización AR)', () => {
  it('normaliza correo a minúsculas, celular argentino a dígitos y "cualquiera" a null', () => {
    const parsed = crearTurnoPublicoSchema.parse({
      servicio_id: SERVICIO_CORTE_ID,
      peluquero_id: '  Cualquiera ',
      fecha: FECHA_MARTES,
      hora_inicio: '10:45:00',
      nombre: '  Juan   Ignacio ',
      apellido: ' Pérez ',
      correo: '  JUAN.PEREZ@Ejemplo.com.ar ',
      celular: '+54 9 351 15 555-0199',
      turnstileToken: 'test-token-dev',
    });

    expect(parsed).toEqual({
      servicio_id: SERVICIO_CORTE_ID,
      peluquero_id: null,
      fecha: FECHA_MARTES,
      hora_inicio: '10:45',
      nombre: 'Juan Ignacio',
      apellido: 'Pérez',
      correo: 'juan.perez@ejemplo.com.ar',
      celular: '3515550199',
      turnstileToken: 'test-token-dev',
    });
  });

  it('rechaza celulares inválidos o nombres demasiado cortos', () => {
    const invalido = crearTurnoPublicoSchema.safeParse({
      servicio_id: SERVICIO_CORTE_ID,
      peluquero_id: null,
      fecha: FECHA_MARTES,
      hora_inicio: '10:00',
      nombre: 'J',
      apellido: 'Pérez',
      correo: 'juan@ejemplo.com',
      celular: '1234',
    });

    expect(invalido.success).toBe(false);
  });
});

describe('resolverAccionClienteReserva (5 escenarios de clientes)', () => {
  const clienteJuan: ClienteNegocioRow = {
    id: CLIENTE_JUAN_ID,
    negocio_id: NEGOCIO_ID,
    nombre: 'Juan',
    apellido: 'Pérez',
    correo: 'juan@ejemplo.com',
    celular: '3515550199',
    actualizado_el: '2026-12-01T12:00:00.000Z',
  };

  it('1) crea nuevo cliente cuando no hay coincidencias previas', () => {
    expect(
      resolverAccionClienteReserva(
        { nombre: 'Juan', apellido: 'Pérez', correo: 'juan@ejemplo.com', celular: '3515550199' },
        [],
      ),
    ).toEqual({ tipo: 'crear_nuevo' });
  });

  it('2) reutiliza cliente sin cambios cuando coinciden correo, celular y nombre (ignorando tildes/mayúsculas)', () => {
    expect(
      resolverAccionClienteReserva(
        { nombre: 'juan', apellido: 'perez', correo: 'juan@ejemplo.com', celular: '3515550199' },
        [clienteJuan],
      ),
    ).toEqual({ tipo: 'reutilizar', cliente: clienteJuan });
  });

  it('3) reutiliza y actualiza celular cuando coinciden correo y nombre completo', () => {
    expect(
      resolverAccionClienteReserva(
        { nombre: 'Juan', apellido: 'Pérez', correo: 'juan@ejemplo.com', celular: '3516667788' },
        [clienteJuan],
      ),
    ).toEqual({ tipo: 'actualizar_celular', cliente: clienteJuan, nuevoCelular: '3516667788' });
  });

  it('4) reutiliza y actualiza correo cuando coinciden celular y nombre completo', () => {
    expect(
      resolverAccionClienteReserva(
        { nombre: 'Juan', apellido: 'Pérez', correo: 'juan.nuevo@ejemplo.com', celular: '3515550199' },
        [clienteJuan],
      ),
    ).toEqual({ tipo: 'actualizar_correo', cliente: clienteJuan, nuevoCorreo: 'juan.nuevo@ejemplo.com' });
  });

  it('5) crea un cliente nuevo sin pisar datos ajenos si comparte correo o celular con otra persona', () => {
    expect(
      resolverAccionClienteReserva(
        { nombre: 'Mateo', apellido: 'Pérez', correo: 'juan@ejemplo.com', celular: '3515550199' },
        [clienteJuan],
      ),
    ).toEqual({ tipo: 'crear_nuevo' });
  });
});

describe('crearReservaPublica (revalidación, asignación óptima, tope y concurrencia 23P01)', () => {
  const payloadBase = {
    servicio_id: SERVICIO_CORTE_ID,
    peluquero_id: null,
    fecha: FECHA_MARTES,
    hora_inicio: '10:45',
    nombre: 'Juan',
    apellido: 'Pérez',
    correo: 'juan@ejemplo.com',
    celular: '3515550199',
  };

  it('asigna el peluquero óptimo por adyacencia ("Cualquiera"), congela precio/duración y genera token', async () => {
    const deps = crearDepsMock();
    const res = await crearReservaPublica(ENV_MOCK, TENANT_BASE, payloadBase, deps);

    expect(res.turno.peluquero.id).toBe(PELUQUERO_BRUNO_ID);
    expect(res.turno.hora_inicio).toBe('10:45');
    expect(res.turno.hora_fin).toBe('11:30');
    expect(res.turno.precio_historico).toBe(12500);
    expect(res.turno.duracion_minutos_historica).toBe(45);
    expect(res.turno.token_autogestion).toBe(TOKEN_AUTOGESTION_FIJO);
    expect(res.turno.ruta_autogestion).toBe(`/turno/${TOKEN_AUTOGESTION_FIJO}`);
  });

  it('rechaza con ReservaConflictoHorarioError (409) si el horario pedido no está disponible', async () => {
    const deps = crearDepsMock();

    await expect(
      crearReservaPublica(
        ENV_MOCK,
        TENANT_BASE,
        { ...payloadBase, peluquero_id: PELUQUERO_BRUNO_ID, hora_inicio: '10:00' },
        deps,
      ),
    ).rejects.toBeInstanceOf(ReservaConflictoHorarioError);

    expect(deps.insertarClienteNegocio).not.toHaveBeenCalled();
    expect(deps.insertarTurnoPublicoConfirmado).not.toHaveBeenCalled();
  });

  it('rechaza con 404 si el servicio no existe y con 422 si la fecha es pasada', async () => {
    const deps = crearDepsMock();

    await expect(
      crearReservaPublica(
        ENV_MOCK,
        TENANT_BASE,
        { ...payloadBase, servicio_id: '88888888-8888-4888-8888-888888888888' },
        deps,
      ),
    ).rejects.toBeInstanceOf(ReservaNoEncontradaError);

    await expect(
      crearReservaPublica(ENV_MOCK, TENANT_BASE, { ...payloadBase, fecha: '2026-12-27' }, deps),
    ).rejects.toBeInstanceOf(ReservaValidacionNegocioError);
  });

  it('bloquea con ReservaValidacionNegocioError (422) al alcanzar max_turnos_activos_cliente por correo o celular', async () => {
    const deps = crearDepsMock({
      buscarClientesActivosPorCorreoOCelular: vi.fn(async () => [
        {
          id: CLIENTE_JUAN_ID,
          negocio_id: NEGOCIO_ID,
          nombre: 'Juan',
          apellido: 'Pérez',
          correo: 'juan@ejemplo.com',
          celular: '3515550199',
          actualizado_el: '2026-12-01T12:00:00.000Z',
        },
      ]),
      contarTurnosActivosDeClientes: vi.fn(async () => 2),
    });

    await expect(crearReservaPublica(ENV_MOCK, TENANT_BASE, payloadBase, deps)).rejects.toThrow(
      /límite de 2 turnos activos/i,
    );
    expect(deps.insertarTurnoPublicoConfirmado).not.toHaveBeenCalled();
  });

  it('mapea el error PostgreSQL 23P01 (excl_turnos_solapados_peluquero) a ReservaConflictoHorarioError (409)', async () => {
    expect(
      esErrorSolapamientoTurnoPostgres({
        code: '23P01',
        message: 'conflicting key value violates exclusion constraint "excl_turnos_solapados_peluquero"',
      }),
    ).toBe(true);

    const depsConcurrencia = crearDepsMock({
      insertarTurnoPublicoConfirmado: vi.fn(async () => {
        throw new TurnoConcurrencia23P01Error();
      }),
    });
    await expect(crearReservaPublica(ENV_MOCK, TENANT_BASE, payloadBase, depsConcurrencia)).rejects.toBeInstanceOf(
      ReservaConflictoHorarioError,
    );

    const depsRawPg23P01 = crearDepsMock({
      insertarTurnoPublicoConfirmado: vi.fn(async () => {
        throw {
          code: '23P01',
          message: 'conflicting key value violates exclusion constraint "excl_turnos_solapados_peluquero"',
        };
      }),
    });
    await expect(crearReservaPublica(ENV_MOCK, TENANT_BASE, payloadBase, depsRawPg23P01)).rejects.toBeInstanceOf(
      ReservaConflictoHorarioError,
    );
  });
});
