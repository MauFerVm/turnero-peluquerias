import { describe, expect, it, vi } from 'vitest';
import { resolverEstadoEfectivoTurno } from '../../../shared/estadoTurno';
import { consultarAgendaAdminQuerySchema } from '../../../shared/schemas/agenda';
import type {
  TurnoAgendaRow,
  TurnoAusenteContactoRow,
} from '../repositories/agendaRepository';
import type { MiembroEquipoRow } from '../repositories/usuariosRepository';
import type { AuthContext, EnvBindings } from '../types';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  AgendaNoEncontradoError,
  calcularRangoFechasAgendaCordoba,
  contarAusenciasPreviasBatch,
  obtenerAgendaAdmin,
  type ObtenerAgendaAdminDeps,
} from './agendaAdminService';

const NEGOCIO_ID = '11111111-1111-4111-8111-111111111111';
const PELUQUERO_ANA_ID = '22222222-2222-4222-8222-222222222222';
const PELUQUERO_BRUNO_ID = '33333333-3333-4333-8333-333333333333';
const SERVICIO_CORTE_ID = '44444444-4444-4444-8444-444444444444';

const ENV_MOCK: EnvBindings = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-key',
};

const AUTH_PELUQUERO_BRUNO: AuthContext = {
  usuarioId: PELUQUERO_BRUNO_ID,
  negocioId: NEGOCIO_ID,
  rol: 'peluquero',
  esPeluquero: true,
  usuario: {
    id: PELUQUERO_BRUNO_ID,
    nombre: 'Bruno',
    apellido: 'Díaz',
    correo: 'bruno@peluqueriademo.com.ar',
    rol: 'peluquero',
    es_peluquero: true,
  },
};

const AUTH_ADMIN_ANA: AuthContext = {
  usuarioId: PELUQUERO_ANA_ID,
  negocioId: NEGOCIO_ID,
  rol: 'admin',
  esPeluquero: true,
  usuario: {
    id: PELUQUERO_ANA_ID,
    nombre: 'Ana',
    apellido: 'Gómez',
    correo: 'ana@peluqueriademo.com.ar',
    rol: 'admin',
    es_peluquero: true,
  },
};

describe('resolverEstadoEfectivoTurno — Asistencia asumida pura', () => {
  const ahora = new Date('2026-12-29T14:00:00.000Z'); // 11:00 en Córdoba

  it('mantiene confirmado un turno futuro (fecha_hora_fin > ahora)', () => {
    expect(
      resolverEstadoEfectivoTurno(
        { estado: 'confirmado', fecha_hora_fin: '2026-12-29T14:01:00.000Z' },
        ahora,
      ),
    ).toBe('confirmado');
  });

  it('pasa a completado en el borde exacto fecha_hora_fin === ahora y en turnos pasados', () => {
    expect(
      resolverEstadoEfectivoTurno(
        { estado: 'confirmado', fecha_hora_fin: '2026-12-29T14:00:00.000Z' },
        ahora,
      ),
    ).toBe('completado');

    expect(
      resolverEstadoEfectivoTurno(
        { estado: 'confirmado', fecha_hora_fin: '2026-12-29T13:15:00.000Z' },
        ahora,
      ),
    ).toBe('completado');
  });

  it('nunca muta estados ausente, cancelado_por_cliente, cancelado_por_peluquero ni completado (pasados o futuros)', () => {
    const estadosInmutables = [
      'ausente',
      'cancelado_por_cliente',
      'cancelado_por_peluquero',
      'completado',
    ] as const;

    for (const estado of estadosInmutables) {
      expect(
        resolverEstadoEfectivoTurno(
          { estado, fecha_hora_fin: '2026-12-28T12:00:00.000Z' },
          ahora,
        ),
      ).toBe(estado);
      expect(
        resolverEstadoEfectivoTurno(
          { estado, fecha_hora_fin: '2026-12-30T12:00:00.000Z' },
          ahora,
        ),
      ).toBe(estado);
    }
  });
});

describe('calcularRangoFechasAgendaCordoba — Límites UTC-3 día y semana', () => {
  it('calcula semana Lunes a Domingo en horario de Córdoba sin perder bordes nocturnos', () => {
    // 2026-12-27 es Domingo -> debe cubrir Lunes 2026-12-21 00:00 (-03) hasta Lunes 2026-12-28 00:00 (-03)
    const semana = calcularRangoFechasAgendaCordoba('semana', '2026-12-27');
    expect(semana.fechaDesde).toBe('2026-12-21');
    expect(semana.fechaHasta).toBe('2026-12-27');
    expect(semana.rangoInicioUtcIso).toBe('2026-12-21T03:00:00.000Z');
    expect(semana.rangoFinExclusivoUtcIso).toBe('2026-12-28T03:00:00.000Z');
  });
});

describe('obtenerAgendaAdmin — Permisos RBAC, clientes de pasada y ausencias batch', () => {
  const miembrosMock: MiembroEquipoRow[] = [
    {
      id: PELUQUERO_ANA_ID,
      nombre: 'Ana',
      apellido: 'Gómez',
      correo: 'ana@peluqueriademo.com.ar',
      rol: 'admin',
      es_peluquero: true,
      activo: true,
      creado_el: '2026-12-01T00:00:00.000Z',
      actualizado_el: '2026-12-01T00:00:00.000Z',
    },
    {
      id: PELUQUERO_BRUNO_ID,
      nombre: 'Bruno',
      apellido: 'Díaz',
      correo: 'bruno@peluqueriademo.com.ar',
      rol: 'peluquero',
      es_peluquero: true,
      activo: true,
      creado_el: '2026-12-01T00:00:00.000Z',
      actualizado_el: '2026-12-01T00:00:00.000Z',
    },
  ];

  it('aislamiento RBAC: un peluquero NO puede consultar la agenda de otro profesional aunque envíe otro peluquero_id por query', async () => {
    const listarTurnosSpy = vi.fn<
      ObtenerAgendaAdminDeps['listarTurnosAgendaNegocioEnRangoUtc']
    >(async () => []);
    const listarEquipoSpy = vi.fn<
      ObtenerAgendaAdminDeps['listarMiembrosEquipoPorNegocio']
    >(async () => miembrosMock);

    const queryConOtroId = consultarAgendaAdminQuerySchema.parse({
      vista: 'dia',
      fecha: '2026-12-29',
      peluquero_id: PELUQUERO_ANA_ID, // Intenta espiar a Ana
    });

    const data = await obtenerAgendaAdmin(
      ENV_MOCK,
      AUTH_PELUQUERO_BRUNO,
      'Peluquería Demo',
      queryConOtroId,
      {
        ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '08:00')),
        listarMiembrosEquipoPorNegocio: listarEquipoSpy,
        listarTurnosAgendaNegocioEnRangoUtc: listarTurnosSpy,
        listarTurnosAusentesPorContactosNegocio: vi.fn(async () => []),
        listarServiciosPasadaPorNegocio: vi.fn(async () => []),
      },
    );

    expect(data.peluquero_filtro_id).toBe(PELUQUERO_BRUNO_ID);
    expect(listarTurnosSpy).toHaveBeenCalledWith(
      ENV_MOCK,
      expect.objectContaining({
        negocioId: NEGOCIO_ID,
        peluqueroId: PELUQUERO_BRUNO_ID,
      }),
    );
    expect(listarEquipoSpy).not.toHaveBeenCalled();
  });

  it('admin puede ver todo el equipo (peluquero_id = null), filtrar por profesional y recibe 404 si filtra un ID ajeno', async () => {
    const listarTurnosSpy = vi.fn<
      ObtenerAgendaAdminDeps['listarTurnosAgendaNegocioEnRangoUtc']
    >(async () => []);

    const deps: Partial<ObtenerAgendaAdminDeps> = {
      ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '08:00')),
      // Devolvemos primero a Bruno para verificar que el servicio ubica primero a Ana (admin logueada)
      listarMiembrosEquipoPorNegocio: vi.fn(async () => [
        miembrosMock[1]!,
        miembrosMock[0]!,
      ]),
      listarTurnosAgendaNegocioEnRangoUtc: listarTurnosSpy,
      listarTurnosAusentesPorContactosNegocio: vi.fn(async () => []),
      listarServiciosPasadaPorNegocio: vi.fn(async () => []),
    };

    const resTodos = await obtenerAgendaAdmin(
      ENV_MOCK,
      AUTH_ADMIN_ANA,
      'Peluquería Demo',
      consultarAgendaAdminQuerySchema.parse({ vista: 'semana', fecha: '2026-12-29' }),
      deps,
    );

    expect(resTodos.peluquero_filtro_id).toBeNull();
    expect(resTodos.peluqueros).toHaveLength(2);
    expect(resTodos.peluqueros[0]?.id).toBe(PELUQUERO_ANA_ID);
    expect(resTodos.peluqueros_activos[0]?.id).toBe(PELUQUERO_ANA_ID);

    await expect(
      obtenerAgendaAdmin(
        ENV_MOCK,
        AUTH_ADMIN_ANA,
        'Peluquería Demo',
        consultarAgendaAdminQuerySchema.parse({
          vista: 'dia',
          peluquero_id: '99999999-9999-4999-8999-999999999999',
        }),
        deps,
      ),
    ).rejects.toBeInstanceOf(AgendaNoEncontradoError);
  });

  it('detecta ausencias previas en batch cruzando por correo O celular (excluyendo el propio turno) y soporta cliente = null', async () => {
    const turnosRango: TurnoAgendaRow[] = [
      {
        id: 't-pasado-confirmado',
        peluquero_id: PELUQUERO_ANA_ID,
        servicio_id: SERVICIO_CORTE_ID,
        cliente_id: 'cli-1',
        fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '09:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '09:45'),
        precio_historico: 12500,
        duracion_minutos_historica: 45,
        estado: 'confirmado',
        es_sin_reserva: false,
        motivo_cancelacion: null,
        peluquero: { id: PELUQUERO_ANA_ID, nombre: 'Ana', apellido: 'Gómez' },
        servicio: { id: SERVICIO_CORTE_ID, nombre: 'Corte Clásico' },
        cliente: {
          id: 'cli-1',
          nombre: 'Juan',
          apellido: 'Pérez',
          correo: 'Juan@Ejemplo.com',
          celular: '+54 9 351 15 555-0199',
        },
      },
      {
        id: 't-sin-reserva',
        peluquero_id: PELUQUERO_ANA_ID,
        servicio_id: SERVICIO_CORTE_ID,
        cliente_id: null,
        fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '11:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '11:45'),
        precio_historico: 12500,
        duracion_minutos_historica: 45,
        estado: 'confirmado',
        es_sin_reserva: true,
        motivo_cancelacion: null,
        peluquero: { id: PELUQUERO_ANA_ID, nombre: 'Ana', apellido: 'Gómez' },
        servicio: { id: SERVICIO_CORTE_ID, nombre: 'Corte Clásico' },
        cliente: null,
      },
      {
        id: 't-ausente-actual',
        peluquero_id: PELUQUERO_BRUNO_ID,
        servicio_id: SERVICIO_CORTE_ID,
        cliente_id: 'cli-3',
        fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '10:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '10:45'),
        precio_historico: 12500,
        duracion_minutos_historica: 45,
        estado: 'ausente',
        es_sin_reserva: false,
        motivo_cancelacion: null,
        peluquero: { id: PELUQUERO_BRUNO_ID, nombre: 'Bruno', apellido: 'Díaz' },
        servicio: { id: SERVICIO_CORTE_ID, nombre: 'Corte Clásico' },
        cliente: {
          id: 'cli-3',
          nombre: 'Pedro',
          apellido: 'Sosa',
          correo: 'pedro@ejemplo.com',
          celular: '3514440000',
        },
      },
    ];

    const ausentesBatch: TurnoAusenteContactoRow[] = [
      // Coincide con Juan por correo (aunque tenía otro celular viejo)
      {
        turno_id: 'aus-historico-correo',
        cliente_id: 'cli-1-viejo',
        correo: 'juan@ejemplo.com',
        celular: '3510000001',
      },
      // Coincide con Juan por celular normalizado (aunque tenía otro correo)
      {
        turno_id: 'aus-historico-celular',
        cliente_id: 'cli-1-otro',
        correo: 'otro@ejemplo.com',
        celular: '3515550199',
      },
      // Es el propio turno `t-ausente-actual` de Pedro -> debe excluirse de sus ausencias_previas
      {
        turno_id: 't-ausente-actual',
        cliente_id: 'cli-3',
        correo: 'pedro@ejemplo.com',
        celular: '3514440000',
      },
    ];

    const conteoDirecto = contarAusenciasPreviasBatch(turnosRango, ausentesBatch);
    expect(conteoDirecto.get('t-pasado-confirmado')).toBe(2);
    expect(conteoDirecto.get('t-sin-reserva')).toBe(0);
    expect(conteoDirecto.get('t-ausente-actual')).toBe(0);

    const listarAusentesSpy = vi.fn(async () => ausentesBatch);
    const agenda = await obtenerAgendaAdmin(
      ENV_MOCK,
      AUTH_ADMIN_ANA,
      'Peluquería Demo',
      consultarAgendaAdminQuerySchema.parse({ vista: 'dia', fecha: '2026-12-29' }),
      {
        // 10:30 en Córdoba: 09:00–09:45 ya terminó -> completado; 11:00–11:45 futuro -> confirmado
        ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '10:30')),
        listarMiembrosEquipoPorNegocio: vi.fn(async () => miembrosMock),
        listarTurnosAgendaNegocioEnRangoUtc: vi.fn(async () => turnosRango),
        listarTurnosAusentesPorContactosNegocio: listarAusentesSpy,
        listarServiciosPasadaPorNegocio: vi.fn(async () => []),
      },
    );

    expect(listarAusentesSpy).toHaveBeenCalledTimes(1);
    expect(agenda.turnos[0]?.estado_efectivo).toBe('completado');
    expect(agenda.turnos[0]?.ausencias_previas).toBe(2);
    expect(agenda.turnos[0]?.whatsapp_url).toContain('https://wa.me/5493515550199');
    expect(agenda.turnos[1]?.es_sin_reserva).toBe(true);
    expect(agenda.turnos[1]?.cliente).toBeNull();
    expect(agenda.turnos[1]?.whatsapp_url).toBeNull();
    expect(agenda.turnos[1]?.estado_efectivo).toBe('confirmado');
    expect(agenda.turnos[2]?.estado_efectivo).toBe('ausente');
    expect(agenda.turnos[2]?.ausencias_previas).toBe(0);
  });
});
