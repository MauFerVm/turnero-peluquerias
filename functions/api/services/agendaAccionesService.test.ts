import { describe, expect, it, vi } from 'vitest';
import type { TurnoAgendaRow } from '../repositories/agendaRepository';
import type { MiembroEquipoRow } from '../repositories/usuariosRepository';
import type { AuthContext, EnvBindings } from '../types';
import type { MensajeCorreo } from '../utils/email';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  type AgendaAccionesDeps,
  AgendaPermisoDenegadoError,
  AgendaReglaNegocioError,
  actualizarAusenciaTurnoAdmin,
  cancelarTurnoAgendaAdmin,
  registrarClientePasadaAdmin,
  SolapamientoClientePasadaError,
} from './agendaAccionesService';
import { calcularDisponibilidad } from './disponibilidad';

const NEGOCIO_ID = '11111111-1111-4111-8111-111111111111';
const ANA_ID = '22222222-2222-4222-8222-222222222222';
const BRUNO_ID = '33333333-3333-4333-8333-333333333333';
const SERVICIO_CORTE_ID = '44444444-4444-4444-8444-444444444444';
const TURNO_ID = '55555555-5555-4555-8555-555555555555';
const NUEVO_TOKEN_UUID = '66666666-6666-4666-8666-666666666666';

const ENV_MOCK: EnvBindings = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-key',
};

const AUTH_PELUQUERO_BRUNO: AuthContext = {
  usuarioId: BRUNO_ID,
  negocioId: NEGOCIO_ID,
  rol: 'peluquero',
  esPeluquero: true,
  usuario: { id: BRUNO_ID, nombre: 'Bruno', apellido: 'Díaz', correo: 'bruno@peluqueriademo.com.ar', rol: 'peluquero', es_peluquero: true },
};

const AUTH_ADMIN_ANA: AuthContext = {
  usuarioId: ANA_ID,
  negocioId: NEGOCIO_ID,
  rol: 'admin',
  esPeluquero: true,
  usuario: { id: ANA_ID, nombre: 'Ana', apellido: 'Gómez', correo: 'ana@peluqueriademo.com.ar', rol: 'admin', es_peluquero: true },
};

function crearTurnoBase(overrides: Partial<TurnoAgendaRow> = {}): TurnoAgendaRow {
  return {
    id: TURNO_ID,
    peluquero_id: BRUNO_ID,
    servicio_id: SERVICIO_CORTE_ID,
    cliente_id: 'cli-1',
    fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '10:00'),
    fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '10:30'),
    precio_historico: 12000,
    duracion_minutos_historica: 30,
    estado: 'confirmado',
    es_sin_reserva: false,
    motivo_cancelacion: null,
    peluquero: { id: BRUNO_ID, nombre: 'Bruno', apellido: 'Díaz' },
    servicio: { id: SERVICIO_CORTE_ID, nombre: 'Corte Clásico' },
    cliente: { id: 'cli-1', nombre: 'Lucas', apellido: 'Méndez', correo: 'lucas@ejemplo.com', celular: '3515551234' },
    ...overrides,
  };
}

describe('actualizarAusenciaTurnoAdmin — Marcar ausente y revertir', () => {
  it('rechaza marcar ausente en turnos futuros y en clientes de pasada; valida RBAC', async () => {
    const turnoFuturo = crearTurnoBase();

    await expect(
      actualizarAusenciaTurnoAdmin(
        ENV_MOCK,
        AUTH_PELUQUERO_BRUNO,
        TURNO_ID,
        { ausente: true },
        {
          ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '09:59')),
          buscarTurnoAgendaPorId: vi.fn(async () => turnoFuturo),
        },
      ),
    ).rejects.toBeInstanceOf(AgendaReglaNegocioError);

    await expect(
      actualizarAusenciaTurnoAdmin(
        ENV_MOCK,
        AUTH_PELUQUERO_BRUNO,
        TURNO_ID,
        { ausente: true },
        {
          ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '10:15')),
          buscarTurnoAgendaPorId: vi.fn(async () =>
            crearTurnoBase({ peluquero_id: ANA_ID }),
          ),
        },
      ),
    ).rejects.toBeInstanceOf(AgendaPermisoDenegadoError);

    await expect(
      actualizarAusenciaTurnoAdmin(
        ENV_MOCK,
        AUTH_PELUQUERO_BRUNO,
        TURNO_ID,
        { ausente: true },
        {
          ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '10:15')),
          buscarTurnoAgendaPorId: vi.fn(async () =>
            crearTurnoBase({ es_sin_reserva: true, estado: 'completado', cliente: null }),
          ),
        },
      ),
    ).rejects.toBeInstanceOf(AgendaReglaNegocioError);
  });

  it('permite marcar ausente un turno iniciado/pasado y revertirlo a confirmado', async () => {
    const actualizarSpy = vi.fn<AgendaAccionesDeps['actualizarEstadoAusenciaTurno']>(
      async () => true,
    );

    const marcado = await actualizarAusenciaTurnoAdmin(
      ENV_MOCK,
      AUTH_PELUQUERO_BRUNO,
      TURNO_ID,
      { ausente: true },
      {
        ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '11:00')),
        buscarTurnoAgendaPorId: vi.fn(async () => crearTurnoBase()),
        actualizarEstadoAusenciaTurno: actualizarSpy,
      },
    );
    expect(marcado.estado_persistido).toBe('ausente');
    expect(marcado.estado_efectivo).toBe('ausente');

    const revertido = await actualizarAusenciaTurnoAdmin(
      ENV_MOCK,
      AUTH_PELUQUERO_BRUNO,
      TURNO_ID,
      { ausente: false },
      {
        ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '11:00')),
        buscarTurnoAgendaPorId: vi.fn(async () => crearTurnoBase({ estado: 'ausente' })),
        actualizarEstadoAusenciaTurno: actualizarSpy,
      },
    );
    expect(revertido.estado_persistido).toBe('confirmado');
    expect(revertido.estado_efectivo).toBe('completado');
  });
});

describe('cancelarTurnoAgendaAdmin — RBAC, rotación de token y Plantilla B sin motivo interno', () => {
  it('en reserva web rota token, guarda motivo interno en BD y envía Plantilla B sin exponer el motivo', async () => {
    const motivoPrivado = 'Médico urgente personal del peluquero #secreto';
    const cancelarWebSpy = vi.fn<AgendaAccionesDeps['cancelarTurnoWebPorPeluquero']>(
      async () => true,
    );
    let correoCapturado: MensajeCorreo | null = null;
    const enviarCorreoSpy = vi.fn<AgendaAccionesDeps['enviarCorreo']>(
      async (_env, msg) => {
        correoCapturado = msg;
        return { ok: true, proveedor: 'console' };
      },
    );

    const ahora = new Date(cordobaLocalAIsoUtc('2026-12-29', '09:00'));
    const res = await cancelarTurnoAgendaAdmin(
      ENV_MOCK,
      AUTH_PELUQUERO_BRUNO,
      'Peluquería Demo',
      TURNO_ID,
      { motivo: motivoPrivado },
      {
        ahora,
        origin: 'https://demo.turnero.local',
        whatsappNegocio: '3514001122',
        generarToken: () => NUEVO_TOKEN_UUID,
        buscarTurnoAgendaPorId: vi.fn(async () => crearTurnoBase()),
        cancelarTurnoWebPorPeluquero: cancelarWebSpy,
        enviarCorreo: enviarCorreoSpy,
      },
    );

    expect(res.estado_persistido).toBe('cancelado_por_peluquero');
    expect(res.correo_enviado).toBe(true);
    expect(cancelarWebSpy).toHaveBeenCalledWith(ENV_MOCK, {
      negocioId: NEGOCIO_ID,
      turnoId: TURNO_ID,
      motivoInterno: motivoPrivado,
      nuevoToken: NUEVO_TOKEN_UUID,
      ahoraIso: ahora.toISOString(),
    });
    expect(correoCapturado).not.toBeNull();
    expect(correoCapturado!.subject).not.toContain(motivoPrivado);
    expect(correoCapturado!.html).not.toContain(motivoPrivado);
    expect(correoCapturado!.text).not.toContain(motivoPrivado);
    expect(correoCapturado!.html).not.toContain('#secreto');
  });

  it('impide a peluquero cancelar turno ajeno y en cliente de pasada omite tokens y correo', async () => {
    await expect(
      cancelarTurnoAgendaAdmin(
        ENV_MOCK,
        AUTH_PELUQUERO_BRUNO,
        'Peluquería Demo',
        TURNO_ID,
        { motivo: null },
        {
          buscarTurnoAgendaPorId: vi.fn(async () =>
            crearTurnoBase({ peluquero_id: ANA_ID }),
          ),
        },
      ),
    ).rejects.toBeInstanceOf(AgendaPermisoDenegadoError);

    const anularPasadaSpy = vi.fn<AgendaAccionesDeps['anularClientePasadaPorId']>(
      async () => true,
    );
    const cancelarWebSpy = vi.fn<AgendaAccionesDeps['cancelarTurnoWebPorPeluquero']>(
      async () => true,
    );
    const enviarCorreoSpy = vi.fn<AgendaAccionesDeps['enviarCorreo']>();

    const resPasada = await cancelarTurnoAgendaAdmin(
      ENV_MOCK,
      AUTH_ADMIN_ANA,
      'Peluquería Demo',
      TURNO_ID,
      { motivo: 'Carga duplicada' },
      {
        origin: 'https://demo.turnero.local',
        buscarTurnoAgendaPorId: vi.fn(async () =>
          crearTurnoBase({
            es_sin_reserva: true,
            estado: 'completado',
            cliente_id: null,
            cliente: null,
          }),
        ),
        anularClientePasadaPorId: anularPasadaSpy,
        cancelarTurnoWebPorPeluquero: cancelarWebSpy,
        enviarCorreo: enviarCorreoSpy,
      },
    );

    expect(resPasada.correo_enviado).toBe(false);
    expect(anularPasadaSpy).toHaveBeenCalledTimes(1);
    expect(cancelarWebSpy).not.toHaveBeenCalled();
    expect(enviarCorreoSpy).not.toHaveBeenCalled();
  });
});

describe('registrarClientePasadaAdmin — Regla híbrida y aviso SOLAPAMIENTO_TURNO_PROXIMO', () => {
  const miembroBruno: MiembroEquipoRow = {
    id: BRUNO_ID,
    nombre: 'Bruno',
    apellido: 'Díaz',
    correo: 'bruno@peluqueriademo.com.ar',
    rol: 'peluquero',
    es_peluquero: true,
    activo: true,
    creado_el: '2026-12-01T00:00:00.000Z',
    actualizado_el: '2026-12-01T00:00:00.000Z',
  };

  it('inserta directo sin choque (forzando propio usuarioId si es peluquero) y alerta 409 hasta recibir confirmar_solapamiento', async () => {
    const insertarSpy = vi.fn<AgendaAccionesDeps['insertarClientePasadaCompletado']>(
      async () => ({ id: 'pasada-1' }),
    );
    const depsBase: Partial<AgendaAccionesDeps> = {
      ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '10:40')),
      buscarMiembroEquipoPorId: vi.fn(async () => miembroBruno),
      listarServiciosPasadaPorNegocio: vi.fn(async () => [
        {
          id: SERVICIO_CORTE_ID,
          nombre: 'Corte Clásico',
          duracion_minutos: 30,
          precio_actual: 13000,
          peluqueros_habilitados_ids: [BRUNO_ID],
        },
      ]),
      listarHorariosPeluqueroActivos: vi.fn(async () => [
        { id: 'h-mar', dia_semana: 2 as const, hora_inicio: '09:00', hora_fin: '20:00' },
      ]),
      listarExcepcionesEnRangoFechas: vi.fn(async () => []),
      insertarClientePasadaCompletado: insertarSpy,
    };

    // 1) Sin solapamiento + peluquero envía peluquero_id ajeno (ANA_ID) -> fuerza BRUNO_ID e inserta
    const directo = await registrarClientePasadaAdmin(
      ENV_MOCK,
      AUTH_PELUQUERO_BRUNO,
      { servicio_id: SERVICIO_CORTE_ID, peluquero_id: ANA_ID, confirmar_solapamiento: false, confirmar_advertencias: false },
      { ...depsBase, listarTurnosSolapadosParaPasada: vi.fn(async () => []) },
    );
    expect(directo.turno.peluquero.id).toBe(BRUNO_ID);
    expect(directo.turno.es_sin_reserva).toBe(true);
    expect(directo.turno.estado_persistido).toBe('completado');
    expect(insertarSpy).toHaveBeenCalledTimes(1);

    // 2) Solapamiento: ahora 10:40 + 30 min = 11:10 vs próximo turno confirmado 11:00 -> excede 10 min
    insertarSpy.mockClear();
    const depsConChoque: Partial<AgendaAccionesDeps> = {
      ...depsBase,
      listarTurnosSolapadosParaPasada: vi.fn(async () => [
        {
          id: 't-prox',
          fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '11:00'),
          fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '11:30'),
          estado: 'confirmado' as const,
          es_sin_reserva: false,
        },
      ]),
    };

    await expect(
      registrarClientePasadaAdmin(
        ENV_MOCK,
        AUTH_PELUQUERO_BRUNO,
        {
          servicio_id: SERVICIO_CORTE_ID,
          peluquero_id: null,
          confirmar_solapamiento: false,
          confirmar_advertencias: false,
        },
        depsConChoque,
      ),
    ).rejects.toMatchObject({
      codigo: 'SOLAPAMIENTO_TURNO_PROXIMO',
      proximo_turno_hora: '11:00',
      minutos_excedidos: 10,
    } satisfies Partial<SolapamientoClientePasadaError>);
    expect(insertarSpy).not.toHaveBeenCalled();

    // 3) Reenvío con confirmar_solapamiento: true -> inserta normalmente
    const confirmado = await registrarClientePasadaAdmin(
      ENV_MOCK,
      AUTH_PELUQUERO_BRUNO,
      { servicio_id: SERVICIO_CORTE_ID, peluquero_id: null, confirmar_solapamiento: true, confirmar_advertencias: false },
      depsConChoque,
    );
    expect(confirmado.turno.hora_inicio_cordoba).toBe('10:40');
    expect(confirmado.turno.hora_fin_cordoba).toBe('11:10');
    expect(insertarSpy).toHaveBeenCalledTimes(1);
  });
});

describe('calcularDisponibilidad — Cliente de pasada en curso sin desalinear grilla MCD', () => {
  it('bloquea pasada en curso hasta 10:50 y ofrece el siguiente slot limpio a las 11:00 sin desplazar la grilla', () => {
    // Franja 09:00–13:00, ahora = 10:25, cliente de pasada 10:20–10:50 (en curso)
    const pasadaEnCurso = {
      peluquero_id: BRUNO_ID,
      fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '10:20'),
      fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '10:50'),
      estado: 'completado' as const,
      es_sin_reserva: true,
    };

    // Caso A: único servicio de 30 min (paso MCD = 30 min) -> slots futuros desde 11:00, 11:30, 12:00, 12:30
    const resPaso30 = calcularDisponibilidad({
      fecha: '2026-12-29',
      duracionMinutos: 30,
      peluquerosHabilitadosIds: [BRUNO_ID],
      horariosPeluquero: [
        { peluquero_id: BRUNO_ID, dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' },
      ],
      turnos: [pasadaEnCurso],
      duracionMinimaServicioMinutos: 30,
      duracionesServiciosPorPeluquero: { [BRUNO_ID]: [30] },
      ahora: cordobaLocalAIsoUtc('2026-12-29', '10:25'),
    });
    expect(resPaso30.slots.map((s) => s.hora_inicio)).toEqual([
      '11:00',
      '11:30',
      '12:00',
      '12:30',
    ]);

    // Caso B: conviven 30 y 45 min (paso MCD = 15 min) -> nunca ofrece 10:50 ni 11:05; arranca en 11:00
    const resPaso15 = calcularDisponibilidad({
      fecha: '2026-12-29',
      duracionMinutos: 30,
      peluquerosHabilitadosIds: [BRUNO_ID],
      horariosPeluquero: [
        { peluquero_id: BRUNO_ID, dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' },
      ],
      turnos: [pasadaEnCurso],
      duracionMinimaServicioMinutos: 30,
      duracionesServiciosPorPeluquero: { [BRUNO_ID]: [30, 45] },
      ahora: cordobaLocalAIsoUtc('2026-12-29', '10:25'),
    });
    expect(resPaso15.slots[0]?.hora_inicio).toBe('11:00');
    expect(resPaso15.slots.map((s) => s.hora_inicio)).not.toContain('10:50');
    expect(resPaso15.slots.map((s) => s.hora_inicio)).not.toContain('11:05');
  });
});
