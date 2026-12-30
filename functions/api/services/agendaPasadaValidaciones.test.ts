import { describe, expect, it, vi } from 'vitest';
import type { MiembroEquipoRow } from '../repositories/usuariosRepository';
import type { AuthContext, EnvBindings } from '../types';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  type AgendaAccionesDeps,
  registrarClientePasadaAdmin,
  SolapamientoClientePasadaError,
} from './agendaAccionesService';
import { evaluarAdvertenciasClientePasada } from './agendaPasadaValidaciones';

const NEGOCIO_ID = '11111111-1111-4111-8111-111111111111';
const ANA_ID = '22222222-2222-4222-8222-222222222222';
const BRUNO_ID = '33333333-3333-4333-8333-333333333333';
const SERVICIO_CORTE_ID = '44444444-4444-4444-8444-444444444444';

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

const MIEMBRO_BRUNO: MiembroEquipoRow = {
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

describe('evaluarAdvertenciasClientePasada y registrarClientePasadaAdmin — Ajustes 8.2', () => {
  it('detecta superposición con otro cliente de pasada en curso (e ignora pasadas ya finalizadas)', async () => {
    const insertarSpy = vi.fn<AgendaAccionesDeps['insertarClientePasadaCompletado']>(
      async () => ({ id: 'pasada-nueva' }),
    );

    const depsPasadaActiva: Partial<AgendaAccionesDeps> = {
      // Martes 2026-12-29 a las 10:35 en Córdoba (dentro de 09:00–13:00)
      ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '10:35')),
      buscarMiembroEquipoPorId: vi.fn(async () => MIEMBRO_BRUNO),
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
        { id: 'h-1', dia_semana: 2 as const, hora_inicio: '09:00', hora_fin: '13:00' },
      ]),
      listarExcepcionesEnRangoFechas: vi.fn(async () => []),
      listarTurnosSolapadosParaPasada: vi.fn(async () => [
        {
          id: 'pasada-activa',
          fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '10:25'),
          fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '10:55'),
          estado: 'completado' as const,
          es_sin_reserva: true,
        },
      ]),
      insertarClientePasadaCompletado: insertarSpy,
    };

    await expect(
      registrarClientePasadaAdmin(
        ENV_MOCK,
        AUTH_ADMIN_ANA,
        {
          servicio_id: SERVICIO_CORTE_ID,
          peluquero_id: BRUNO_ID,
          confirmar_solapamiento: false,
          confirmar_advertencias: false,
        },
        depsPasadaActiva,
      ),
    ).rejects.toMatchObject({
      codigo: 'ADVERTENCIA_CLIENTE_PASADA',
      requiere_confirmacion: true,
      pasada_en_curso_hasta_hora: '10:55',
      fuera_de_horario: false,
      advertencias: [
        {
          tipo: 'SOLAPAMIENTO_PASADA_EN_CURSO',
          mensaje: 'Ya hay un cliente de pasada en curso hasta las 10:55.',
        },
      ],
    } satisfies Partial<SolapamientoClientePasadaError>);
    expect(insertarSpy).not.toHaveBeenCalled();

    // Si la pasada previa terminó exactamente a las 10:35 (fecha_hora_fin <= ahora), NO advierte
    const sinSolapamiento = evaluarAdvertenciasClientePasada({
      peluqueroId: BRUNO_ID,
      nombreProfesional: 'Bruno Díaz',
      ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '10:35')),
      duracionMinutos: 30,
      turnosSolapados: [
        {
          id: 'pasada-terminada',
          fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '10:05'),
          fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '10:35'),
          estado: 'completado',
          es_sin_reserva: true,
        },
      ],
      horariosPeluquero: [{ dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' }],
    });
    expect(sinSolapamiento).toBeNull();
  });

  it('devuelve aviso suave cuando el profesional está fuera de su horario de hoy o tiene excepción activa', () => {
    // 1) Se extiende más allá del cierre (12:45 + 30 min = 13:15 > 13:00)
    const fueraPorCierre = evaluarAdvertenciasClientePasada({
      peluqueroId: BRUNO_ID,
      nombreProfesional: 'Bruno Díaz',
      ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '12:45')),
      duracionMinutos: 30,
      turnosSolapados: [],
      horariosPeluquero: [{ dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' }],
    });
    expect(fueraPorCierre).not.toBeNull();
    expect(fueraPorCierre?.fuera_de_horario).toBe(true);
    expect(fueraPorCierre?.advertencias).toEqual([
      {
        tipo: 'FUERA_DE_HORARIO',
        mensaje: 'Bruno Díaz está fuera de su horario de atención de hoy.',
      },
    ]);

    // 2) Borde con segundos sueltos (12:30:40 + 30 min en franja 09:00–13:00) -> NO lanza falso positivo
    const bordeExactoConSegundos = evaluarAdvertenciasClientePasada({
      peluqueroId: BRUNO_ID,
      nombreProfesional: 'Bruno Díaz',
      ahora: new Date('2026-12-29T15:30:40.000Z'), // 12:30:40 en Córdoba
      duracionMinutos: 30,
      turnosSolapados: [],
      horariosPeluquero: [{ dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' }],
    });
    expect(bordeExactoConSegundos).toBeNull();

    // 3) Dentro de horario habitual pero cubierto por excepción activa de hoy -> avisa fuera de horario
    const fueraPorExcepcion = evaluarAdvertenciasClientePasada({
      peluqueroId: BRUNO_ID,
      nombreProfesional: 'Bruno Díaz',
      ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '10:00')),
      duracionMinutos: 30,
      turnosSolapados: [],
      horariosPeluquero: [{ dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' }],
      excepcionesHoy: [
        {
          peluquero_id: BRUNO_ID,
          fecha_inicio: '2026-12-29',
          fecha_fin: '2026-12-29',
          hora_inicio: '09:30',
          hora_fin: '11:30',
        },
      ],
    });
    expect(fueraPorExcepcion?.fuera_de_horario).toBe(true);
  });

  it('agrupa superposición y fuera de horario en una sola respuesta 409 e inserta en un clic al confirmar', async () => {
    const insertarSpy = vi.fn<AgendaAccionesDeps['insertarClientePasadaCompletado']>(
      async () => ({ id: 'pasada-combinada-ok' }),
    );

    const depsCombinados: Partial<AgendaAccionesDeps> = {
      // 12:45 + 30 min = 13:15: pisa pasada activa (hasta 13:05) Y excede horario habitual (09:00–13:00)
      ahora: new Date(cordobaLocalAIsoUtc('2026-12-29', '12:45')),
      buscarMiembroEquipoPorId: vi.fn(async () => MIEMBRO_BRUNO),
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
        { id: 'h-1', dia_semana: 2 as const, hora_inicio: '09:00', hora_fin: '13:00' },
      ]),
      listarExcepcionesEnRangoFechas: vi.fn(async () => []),
      listarTurnosSolapadosParaPasada: vi.fn(async () => [
        {
          id: 'pasada-previa',
          fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-29', '12:35'),
          fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-29', '13:05'),
          estado: 'completado' as const,
          es_sin_reserva: true,
        },
      ]),
      insertarClientePasadaCompletado: insertarSpy,
    };

    let errorCapturado: SolapamientoClientePasadaError | null = null;
    try {
      await registrarClientePasadaAdmin(
        ENV_MOCK,
        AUTH_ADMIN_ANA,
        {
          servicio_id: SERVICIO_CORTE_ID,
          peluquero_id: BRUNO_ID,
          confirmar_solapamiento: false,
          confirmar_advertencias: false,
        },
        depsCombinados,
      );
    } catch (err) {
      if (err instanceof SolapamientoClientePasadaError) {
        errorCapturado = err;
      }
    }

    expect(errorCapturado).not.toBeNull();
    expect(errorCapturado!.requiere_confirmacion).toBe(true);
    expect(errorCapturado!.pasada_en_curso_hasta_hora).toBe('13:05');
    expect(errorCapturado!.fuera_de_horario).toBe(true);
    expect(errorCapturado!.advertencias.map((a) => a.tipo)).toEqual([
      'SOLAPAMIENTO_PASADA_EN_CURSO',
      'FUERA_DE_HORARIO',
    ]);
    expect(insertarSpy).not.toHaveBeenCalled();

    // Confirmación en un solo clic (destraba todas las advertencias y registra para Bruno siendo Ana admin)
    const creado = await registrarClientePasadaAdmin(
      ENV_MOCK,
      AUTH_ADMIN_ANA,
      {
        servicio_id: SERVICIO_CORTE_ID,
        peluquero_id: BRUNO_ID,
        confirmar_solapamiento: false,
        confirmar_advertencias: true,
      },
      depsCombinados,
    );

    expect(creado.turno.id).toBe('pasada-combinada-ok');
    expect(creado.turno.peluquero.id).toBe(BRUNO_ID);
    expect(creado.turno.hora_inicio_cordoba).toBe('12:45');
    expect(creado.turno.hora_fin_cordoba).toBe('13:15');
    expect(insertarSpy).toHaveBeenCalledTimes(1);
  });
});
