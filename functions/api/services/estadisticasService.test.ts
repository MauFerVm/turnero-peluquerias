import { describe, expect, it, vi } from 'vitest';
import { consultarEstadisticasAdminQuerySchema } from '../../../shared/schemas/estadisticas';
import type {
  ProfesionalEstadisticaRow,
  TurnoEstadisticaRow,
} from '../repositories/estadisticasRepository';
import type { AuthContext, EnvBindings } from '../types';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  calcularMetricasCajaLista,
  calcularRangoMesEstadisticasCordoba,
  type ObtenerEstadisticasAdminDeps,
  obtenerEstadisticasAdmin,
} from './estadisticasService';

const NEGOCIO_ID = '11111111-1111-4111-8111-111111111111';
const ANA_ID = '22222222-2222-4222-8222-222222222222';
const BRUNO_ID = '33333333-3333-4333-8333-333333333333';
const CARLA_INACTIVA_ID = '44444444-4444-4444-8444-444444444444';
const DARIO_INACTIVO_SIN_TURNOS_ID = '55555555-5555-4555-8555-555555555555';

const ENV_MOCK: EnvBindings = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-key',
};

const AUTH_ADMIN_ANA: AuthContext = {
  usuarioId: ANA_ID,
  negocioId: NEGOCIO_ID,
  rol: 'admin',
  esPeluquero: true,
  usuario: {
    id: ANA_ID,
    nombre: 'Ana',
    apellido: 'Gómez',
    correo: 'ana@peluqueriademo.com.ar',
    rol: 'admin',
    es_peluquero: true,
  },
};

const AUTH_PELUQUERO_BRUNO: AuthContext = {
  usuarioId: BRUNO_ID,
  negocioId: NEGOCIO_ID,
  rol: 'peluquero',
  esPeluquero: true,
  usuario: {
    id: BRUNO_ID,
    nombre: 'Bruno',
    apellido: 'Díaz',
    correo: 'bruno@peluqueriademo.com.ar',
    rol: 'peluquero',
    es_peluquero: true,
  },
};

describe('calcularMetricasCajaLista — Precios históricos, asistencia asumida y descuento de ausentes', () => {
  const ahora = new Date(cordobaLocalAIsoUtc('2026-12-29', '15:00'));

  it('suma solo precio_historico de completados efectivos (web pasados + pasadas activas), excluye futuros/bajas y descuenta al marcar ausente', () => {
    // Mismo servicio cobrado antes a $10.000 y luego a $14.500 -> respeta cada precio_historico congelado
    const turnosBase: TurnoEstadisticaRow[] = [
      {
        id: 't-web-pasado-precio-viejo',
        peluquero_id: BRUNO_ID,
        fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '09:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '09:30'),
        precio_historico: 10000,
        estado: 'confirmado', // fecha_hora_fin <= ahora -> completado asumido
        es_sin_reserva: false,
      },
      {
        id: 't-web-pasado-precio-nuevo',
        peluquero_id: BRUNO_ID,
        fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '10:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '10:30'),
        precio_historico: 14500,
        estado: 'confirmado', // completado asumido
        es_sin_reserva: false,
      },
      {
        id: 't-web-futuro',
        peluquero_id: BRUNO_ID,
        fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '17:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '17:30'),
        precio_historico: 14500,
        estado: 'confirmado', // futuro -> NO suma
        es_sin_reserva: false,
      },
      {
        id: 't-pasada-activa',
        peluquero_id: BRUNO_ID,
        fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '14:50'),
        fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '15:20'),
        precio_historico: 12000,
        estado: 'completado', // pasada activa -> SÍ suma aunque siga en curso
        es_sin_reserva: true,
      },
      {
        id: 't-pasada-anulada',
        peluquero_id: BRUNO_ID,
        fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '11:10'),
        fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '11:40'),
        precio_historico: 12000,
        estado: 'cancelado_por_peluquero', // pasada anulada -> NO suma
        es_sin_reserva: true,
      },
      {
        id: 't-canc-cliente',
        peluquero_id: BRUNO_ID,
        fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '12:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '12:30'),
        precio_historico: 14500,
        estado: 'cancelado_por_cliente',
        es_sin_reserva: false,
      },
    ];

    const antesDeAusencia = calcularMetricasCajaLista(turnosBase, ahora);
    expect(antesDeAusencia).toEqual({
      total_recaudado: 36500, // 10000 + 14500 + 12000
      cantidad_completados: 3,
      cantidad_reservas_completadas: 2,
      cantidad_pasadas_completadas: 1,
      cantidad_ausentes: 0,
      cantidad_cancelados_cliente: 1,
      cantidad_cancelados_peluquero: 1,
    });

    // Si el turno de $14.500 se marca como 'ausente', descuenta al instante de la caja
    const trasMarcarAusente = calcularMetricasCajaLista(
      turnosBase.map((t) =>
        t.id === 't-web-pasado-precio-nuevo'
          ? { ...t, estado: 'ausente' as const }
          : t,
      ),
      ahora,
    );
    expect(trasMarcarAusente).toEqual({
      total_recaudado: 22000, // 10000 + 12000
      cantidad_completados: 2,
      cantidad_reservas_completadas: 1,
      cantidad_pasadas_completadas: 1,
      cantidad_ausentes: 1,
      cantidad_cancelados_cliente: 1,
      cantidad_cancelados_peluquero: 1,
    });
  });
});

describe('calcularRangoMesEstadisticasCordoba — Bordes de fin de mes en UTC-3', () => {
  it('mantiene un turno de las 22:30 hs Argentina del 31/12 (01:30Z del 01/01) dentro de diciembre y fuera de enero', async () => {
    const dic = calcularRangoMesEstadisticasCordoba('2026-12');
    const ene = calcularRangoMesEstadisticasCordoba('2027-01');

    expect(dic.fechaDesde).toBe('2026-12-01');
    expect(dic.fechaHasta).toBe('2026-12-31');
    expect(dic.rangoInicioUtcIso).toBe('2026-12-01T03:00:00.000Z');
    expect(dic.rangoFinExclusivoUtcIso).toBe('2027-01-01T03:00:00.000Z');

    const turnoNocturnoFinDeMes: TurnoEstadisticaRow = {
      id: 't-31-dic-2230',
      peluquero_id: BRUNO_ID,
      fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-31', '22:30'), // 2027-01-01T01:30:00.000Z
      fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-31', '23:15'),
      precio_historico: 15000,
      estado: 'confirmado',
      es_sin_reserva: false,
    };

    expect(turnoNocturnoFinDeMes.fecha_hora_inicio).toBe('2027-01-01T01:30:00.000Z');
    expect(turnoNocturnoFinDeMes.fecha_hora_inicio < dic.rangoFinExclusivoUtcIso).toBe(true);
    expect(turnoNocturnoFinDeMes.fecha_hora_inicio >= ene.rangoInicioUtcIso).toBe(false);

    const ahoraEnero = new Date(cordobaLocalAIsoUtc('2027-01-02', '10:00'));

    const resDiciembre = await obtenerEstadisticasAdmin(
      ENV_MOCK,
      AUTH_PELUQUERO_BRUNO,
      consultarEstadisticasAdminQuerySchema.parse({
        fecha: '2026-12-31',
        mes: '2026-12',
      }),
      {
        ahora: ahoraEnero,
        listarTurnosEstadisticasEnRangoUtc: vi.fn(async (_env, params) =>
          turnoNocturnoFinDeMes.fecha_hora_inicio >= params.rangoInicioUtcIso &&
          turnoNocturnoFinDeMes.fecha_hora_inicio < params.rangoFinExclusivoUtcIso
            ? [turnoNocturnoFinDeMes]
            : [],
        ),
        listarProfesionalesParaEstadisticasNegocio: vi.fn(async () => []),
      },
    );

    expect(resDiciembre.dia.total_recaudado).toBe(15000);
    expect(resDiciembre.mes.total_recaudado).toBe(15000);

    const resEnero = await obtenerEstadisticasAdmin(
      ENV_MOCK,
      AUTH_PELUQUERO_BRUNO,
      consultarEstadisticasAdminQuerySchema.parse({
        fecha: '2027-01-01',
        mes: '2027-01',
      }),
      {
        ahora: ahoraEnero,
        listarTurnosEstadisticasEnRangoUtc: vi.fn(async (_env, params) =>
          turnoNocturnoFinDeMes.fecha_hora_inicio >= params.rangoInicioUtcIso &&
          turnoNocturnoFinDeMes.fecha_hora_inicio < params.rangoFinExclusivoUtcIso
            ? [turnoNocturnoFinDeMes]
            : [],
        ),
        listarProfesionalesParaEstadisticasNegocio: vi.fn(async () => []),
      },
    );

    expect(resEnero.dia.total_recaudado).toBe(0);
    expect(resEnero.mes.total_recaudado).toBe(0);
  });
});

describe('obtenerEstadisticasAdmin — Aislamiento RBAC y cuadratura por profesional', () => {
  const profesionalesMock: ProfesionalEstadisticaRow[] = [
    {
      id: ANA_ID,
      nombre: 'Ana',
      apellido: 'Gómez',
      es_peluquero: true,
      activo: true,
      eliminado_el: null,
    },
    {
      id: BRUNO_ID,
      nombre: 'Bruno',
      apellido: 'Díaz',
      es_peluquero: true,
      activo: true,
      eliminado_el: null,
    },
    {
      id: CARLA_INACTIVA_ID,
      nombre: 'Carla',
      apellido: 'Ruiz',
      es_peluquero: true,
      activo: false,
      eliminado_el: null,
    },
    {
      id: DARIO_INACTIVO_SIN_TURNOS_ID,
      nombre: 'Darío',
      apellido: 'Paz',
      es_peluquero: true,
      activo: false,
      eliminado_el: '2026-10-01T00:00:00.000Z',
    },
  ];

  const todosLosTurnosMes: TurnoEstadisticaRow[] = [
    {
      id: 't-bruno-hoy',
      peluquero_id: BRUNO_ID,
      fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '10:00'),
      fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '10:30'),
      precio_historico: 18000,
      estado: 'confirmado',
      es_sin_reserva: false,
    },
    {
      id: 't-ana-hoy-pasada',
      peluquero_id: ANA_ID,
      fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '11:00'),
      fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '11:30'),
      precio_historico: 12000,
      estado: 'completado',
      es_sin_reserva: true,
    },
    {
      id: 't-carla-inactiva-mes',
      peluquero_id: CARLA_INACTIVA_ID,
      fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-05', '15:00'),
      fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-05', '15:45'),
      precio_historico: 15000,
      estado: 'confirmado',
      es_sin_reserva: false,
    },
  ];

  it('peluquero solo recibe sus propios números (alcance personal y por_peluquero vacío)', async () => {
    const listarTurnosSpy = vi.fn<
      ObtenerEstadisticasAdminDeps['listarTurnosEstadisticasEnRangoUtc']
    >(async (_env, params) =>
      todosLosTurnosMes.filter((t) => t.peluquero_id === params.peluqueroId),
    );
    const listarProfSpy = vi.fn<
      ObtenerEstadisticasAdminDeps['listarProfesionalesParaEstadisticasNegocio']
    >(async () => profesionalesMock);

    const resBruno = await obtenerEstadisticasAdmin(
      ENV_MOCK,
      AUTH_PELUQUERO_BRUNO,
      consultarEstadisticasAdminQuerySchema.parse({}),
      {
        ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '16:00')),
        listarTurnosEstadisticasEnRangoUtc: listarTurnosSpy,
        listarProfesionalesParaEstadisticasNegocio: listarProfSpy,
      },
    );

    expect(resBruno.alcance).toBe('personal');
    expect(resBruno.por_peluquero).toEqual([]);
    expect(resBruno.dia.total_recaudado).toBe(18000);
    expect(resBruno.mes.total_recaudado).toBe(18000);
    expect(listarTurnosSpy).toHaveBeenCalledWith(
      ENV_MOCK,
      expect.objectContaining({
        negocioId: NEGOCIO_ID,
        peluqueroId: BRUNO_ID,
      }),
    );
    expect(listarProfSpy).not.toHaveBeenCalled();
  });

  it('admin recibe totales globales + desglose ordenado por mes descendente preservando inactivos con actividad', async () => {
    const resAdmin = await obtenerEstadisticasAdmin(
      ENV_MOCK,
      AUTH_ADMIN_ANA,
      consultarEstadisticasAdminQuerySchema.parse({}),
      {
        ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '16:00')),
        listarTurnosEstadisticasEnRangoUtc: vi.fn(async () => todosLosTurnosMes),
        listarProfesionalesParaEstadisticasNegocio: vi.fn(
          async () => profesionalesMock,
        ),
      },
    );

    expect(resAdmin.alcance).toBe('negocio');
    expect(resAdmin.dia.total_recaudado).toBe(30000); // Bruno 18000 + Ana 12000
    expect(resAdmin.mes.total_recaudado).toBe(45000); // Bruno 18000 + Carla 15000 + Ana 12000

    // Orden mensual descendente: Bruno ($18.000), Carla inactiva ($15.000), Ana ($12.000). Darío ($0 inactivo) se omite.
    expect(resAdmin.por_peluquero.map((p) => p.peluquero.id)).toEqual([
      BRUNO_ID,
      CARLA_INACTIVA_ID,
      ANA_ID,
    ]);
    expect(resAdmin.por_peluquero[1]?.peluquero.activo).toBe(false);

    const sumaPorPeluqueroMes = resAdmin.por_peluquero.reduce(
      (acc, item) => acc + item.mes.total_recaudado,
      0,
    );
    const sumaPorPeluqueroDia = resAdmin.por_peluquero.reduce(
      (acc, item) => acc + item.dia.total_recaudado,
      0,
    );
    expect(sumaPorPeluqueroMes).toBe(resAdmin.mes.total_recaudado);
    expect(sumaPorPeluqueroDia).toBe(resAdmin.dia.total_recaudado);
  });
});
