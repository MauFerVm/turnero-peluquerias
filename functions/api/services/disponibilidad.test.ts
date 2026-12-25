import { describe, expect, it } from 'vitest';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  calcularDisponibilidad,
  type FranjaHorarioPeluqueroDisponibilidad,
} from './disponibilidad';

// 2026-12-29 es Martes (dia_semana = 2); 2026-12-28 es Lunes (dia_semana = 1)
const FECHA_MARTES = '2026-12-29';
const FECHA_LUNES_CERRADO = '2026-12-28';
const AHORA_DIA_PREVIO = '2026-12-27T09:00:00-03:00';

const HORARIO_CORTADO_P1: FranjaHorarioPeluqueroDisponibilidad[] = [
  {
    peluquero_id: 'pel-1',
    dia_semana: 2,
    hora_inicio: '09:00',
    hora_fin: '13:00',
  },
  {
    peluquero_id: 'pel-1',
    dia_semana: 2,
    hora_inicio: '16:00',
    hora_fin: '20:00',
  },
];

describe('calcularDisponibilidad — Sub-paso 5.1 (cálculo base cada 15 min y resta de bloqueos)', () => {
  it('genera candidatos cada 15 minutos en horario cortado respetando el corte del mediodía y duracion_minutos', () => {
    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 45,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_CORTADO_P1,
      ahora: AHORA_DIA_PREVIO,
    });

    const horasInicio = res.slots.map((s) => s.hora_inicio);

    // Mañana 09:00–13:00 con 45 min: 09:00, 09:15, ..., 12:15 (14 slots)
    // Tarde 16:00–20:00 con 45 min: 16:00, 16:15, ..., 19:15 (14 slots)
    expect(res.dia_semana).toBe(2);
    expect(horasInicio).toHaveLength(28);
    expect(horasInicio[0]).toBe('09:00');
    expect(horasInicio).toContain('12:15');
    expect(horasInicio).not.toContain('12:30');
    expect(horasInicio).not.toContain('13:00');
    expect(horasInicio).not.toContain('15:45');
    expect(horasInicio).toContain('16:00');
    expect(horasInicio[horasInicio.length - 1]).toBe('19:15');

    const ultimoManana = res.slots.find((s) => s.hora_inicio === '12:15');
    expect(ultimoManana?.hora_fin).toBe('13:00');
    expect(ultimoManana?.fecha_hora_inicio).toBe(
      cordobaLocalAIsoUtc(FECHA_MARTES, '12:15'),
    );
    expect(ultimoManana?.fecha_hora_fin).toBe(
      cordobaLocalAIsoUtc(FECHA_MARTES, '13:00'),
    );
  });

  it('devuelve lista vacía en días cerrados o cuando las franjas tienen soft delete', () => {
    const resLunes = calcularDisponibilidad({
      fecha: FECHA_LUNES_CERRADO,
      duracionMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_CORTADO_P1,
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resLunes.dia_semana).toBe(1);
    expect(resLunes.slots).toEqual([]);

    const resArchivadas = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_CORTADO_P1.map((f) => ({
        ...f,
        eliminado_el: '2026-12-20T12:00:00.000Z',
      })),
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resArchivadas.slots).toEqual([]);
  });

  it('descarta fechas pasadas y horarios ya transcurridos en America/Argentina/Cordoba (UTC-3)', () => {
    // 1) Fecha anterior al día actual en Córdoba -> 0 slots
    const resPasada = calcularDisponibilidad({
      fecha: '2026-12-26',
      duracionMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: [
        {
          peluquero_id: 'pel-1',
          dia_semana: 6,
          hora_inicio: '09:00',
          hora_fin: '14:00',
        },
      ],
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resPasada.slots).toEqual([]);

    // 2) Mismo día en Córdoba a las 10:07 (-03:00 == 13:07Z): descarta <= 10:00 y ofrece desde 10:15
    const resHoy = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_CORTADO_P1,
      ahora: '2026-12-29T13:07:00.000Z',
    });
    const horas = resHoy.slots.map((s) => s.hora_inicio);
    expect(horas[0]).toBe('10:15');
    expect(horas).not.toContain('09:00');
    expect(horas).not.toContain('10:00');
    expect(horas).toContain('16:00');
  });

  it('bloquea todo el día ante un feriado global e ignora excepciones levantadas con eliminado_el', () => {
    const resFeriado = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_CORTADO_P1,
      excepciones: [
        {
          peluquero_id: null,
          fecha_inicio: '2026-12-29',
          fecha_fin: '2026-12-29',
          hora_inicio: null,
          hora_fin: null,
        },
      ],
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resFeriado.slots).toEqual([]);

    const resFeriadoLevantado = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_CORTADO_P1,
      excepciones: [
        {
          peluquero_id: null,
          fecha_inicio: '2026-12-29',
          fecha_fin: '2026-12-29',
          hora_inicio: null,
          hora_fin: null,
          eliminado_el: '2026-12-27T15:00:00.000Z',
        },
      ],
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resFeriadoLevantado.slots.length).toBeGreaterThan(0);
  });

  it('resta excepciones parciales (globales e individuales) afectando solo a quien corresponde', () => {
    const horariosEquipo: FranjaHorarioPeluqueroDisponibilidad[] = [
      {
        peluquero_id: 'pel-1',
        dia_semana: 2,
        hora_inicio: '09:00',
        hora_fin: '13:00',
      },
      {
        peluquero_id: 'pel-2',
        dia_semana: 2,
        hora_inicio: '09:00',
        hora_fin: '13:00',
      },
    ];

    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 60,
      peluquerosHabilitadosIds: ['pel-1', 'pel-2'],
      horariosPeluquero: horariosEquipo,
      excepciones: [
        // pel-1 tiene salida médica de 10:00 a 12:00
        {
          peluquero_id: 'pel-1',
          fecha_inicio: '2026-12-28',
          fecha_fin: '2026-12-30',
          hora_inicio: '10:00',
          hora_fin: '12:00',
        },
      ],
      ahora: AHORA_DIA_PREVIO,
    });

    const p1 = res.por_peluquero.find((p) => p.peluquero_id === 'pel-1')!;
    const p2 = res.por_peluquero.find((p) => p.peluquero_id === 'pel-2')!;

    // Para 60 min, pel-1 solo puede 09:00–10:00 y 12:00–13:00
    expect(p1.slots.map((s) => s.hora_inicio)).toEqual(['09:00', '12:00']);
    expect(p2.slots.map((s) => s.hora_inicio)).toContain('10:30');

    // En el consolidado, 10:30 solo tiene a pel-2, mientras que 09:00 tiene a ambos
    const slot0900 = res.slots.find((s) => s.hora_inicio === '09:00');
    const slot1030 = res.slots.find((s) => s.hora_inicio === '10:30');
    expect(slot0900?.peluqueros_disponibles_ids).toEqual(['pel-1', 'pel-2']);
    expect(slot1030?.peluqueros_disponibles_ids).toEqual(['pel-2']);
  });

  it('resta turnos confirmados permitiendo citas contiguas e ignora turnos cancelados o ausentes', () => {
    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 45,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: [
        {
          peluquero_id: 'pel-1',
          dia_semana: 2,
          hora_inicio: '09:00',
          hora_fin: '13:00',
        },
      ],
      turnos: [
        // Turno ocupado de 10:00 a 10:45
        {
          peluquero_id: 'pel-1',
          fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '10:00'),
          fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '10:45'),
          estado: 'confirmado',
        },
        // Turno cancelado de 11:00 a 11:45 -> NO debe bloquear
        {
          peluquero_id: 'pel-1',
          fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '11:00'),
          fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '11:45'),
          estado: 'cancelado_por_cliente',
        },
        // Turno con soft delete -> NO debe bloquear
        {
          peluquero_id: 'pel-1',
          fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '12:00'),
          fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '12:45'),
          estado: 'confirmado',
          eliminado_el: '2026-12-27T10:00:00.000Z',
        },
      ],
      ahora: AHORA_DIA_PREVIO,
    });

    const horas = res.slots.map((s) => s.hora_inicio);

    // Antes de 10:00 entran 09:00 (09:00-09:45) y 09:15 (09:15-10:00 exacto)
    expect(horas).toContain('09:00');
    expect(horas).toContain('09:15');
    // 09:30 (09:30-10:15), 09:45, 10:00, 10:15 y 10:30 chocan con 10:00-10:45
    expect(horas).not.toContain('09:30');
    expect(horas).not.toContain('10:00');
    expect(horas).not.toContain('10:30');
    // Apenas termina a las 10:45 vuelve a ofrecer 10:45, y 11:00 sigue libre
    expect(horas).toContain('10:45');
    expect(horas).toContain('11:00');
    expect(horas).toContain('12:00');
    expect(horas).toContain('12:15');
  });

  it('maneja correctamente turnos nocturnos en Córdoba que cruzan las 00:00 UTC', () => {
    const horarioNoche: FranjaHorarioPeluqueroDisponibilidad[] = [
      {
        peluquero_id: 'pel-1',
        dia_semana: 2,
        hora_inicio: '20:00',
        hora_fin: '23:00',
      },
      {
        peluquero_id: 'pel-1',
        dia_semana: 3, // Miércoles 2026-12-30
        hora_inicio: '09:00',
        hora_fin: '11:00',
      },
    ];

    // 21:00 a 22:00 del Martes 29 en Córdoba == 00:00Z a 01:00Z del Miércoles 30 en UTC
    const turnoNocturno = {
      peluquero_id: 'pel-1',
      fecha_hora_inicio: '2026-12-30T00:00:00.000Z',
      fecha_hora_fin: '2026-12-30T01:00:00.000Z',
      estado: 'confirmado' as const,
    };

    const resMartes = calcularDisponibilidad({
      fecha: '2026-12-29',
      duracionMinutos: 60,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: horarioNoche,
      turnos: [turnoNocturno],
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resMartes.slots.map((s) => s.hora_inicio)).toEqual([
      '20:00',
      '22:00',
    ]);

    const resMiercoles = calcularDisponibilidad({
      fecha: '2026-12-30',
      duracionMinutos: 60,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: horarioNoche,
      turnos: [turnoNocturno],
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resMiercoles.slots.map((s) => s.hora_inicio)).toEqual([
      '09:00',
      '09:15',
      '09:30',
      '09:45',
      '10:00',
    ]);
  });

  it('filtra exclusivamente profesionales habilitados para el servicio y valida entradas', () => {
    const resNoHabilitado = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 30,
      peluquerosHabilitadosIds: ['pel-2'], // pel-1 NO hace este servicio
      horariosPeluquero: HORARIO_CORTADO_P1,
      peluqueroId: 'pel-1',
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resNoHabilitado.slots).toEqual([]);

    expect(() =>
      calcularDisponibilidad({
        fecha: '2026-02-29',
        duracionMinutos: 30,
        peluquerosHabilitadosIds: ['pel-1'],
        horariosPeluquero: HORARIO_CORTADO_P1,
      }),
    ).toThrow();

    expect(() =>
      calcularDisponibilidad({
        fecha: FECHA_MARTES,
        duracionMinutos: 25,
        peluquerosHabilitadosIds: ['pel-1'],
        horariosPeluquero: HORARIO_CORTADO_P1,
      }),
    ).toThrow();
  });
});
