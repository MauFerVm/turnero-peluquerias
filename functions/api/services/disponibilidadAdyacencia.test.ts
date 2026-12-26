import { describe, expect, it } from 'vitest';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  asignarPeluqueroOptimo,
  calcularDisponibilidad,
  type FranjaHorarioPeluqueroDisponibilidad,
  type TurnoOcupadoDisponibilidad,
} from './disponibilidad';

const FECHA_MARTES = '2026-12-29'; // dia_semana = 2
const AHORA_DIA_PREVIO = '2026-12-27T09:00:00-03:00';

const HORARIO_MANANA_P1: FranjaHorarioPeluqueroDisponibilidad[] = [
  {
    peluquero_id: 'pel-1',
    dia_semana: 2,
    hora_inicio: '09:00',
    hora_fin: '13:00',
  },
];

describe('Sub-paso 5.2 — Regla anti-huecos muertos (filtro de adyacencia)', () => {
  it('con turno ocupado 10:00–10:45 ofrece 10:45 pegado y oculta candidatos que dejan huecos muertos (< minDuracion)', () => {
    // Servicio más corto del local: 30 min; servicio solicitado: 30 min
    const res30 = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 30,
      duracionMinimaServicioMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_MANANA_P1,
      turnos: [
        {
          peluquero_id: 'pel-1',
          fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '10:00'),
          fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '10:45'),
          estado: 'confirmado',
        },
      ],
      ahora: AHORA_DIA_PREVIO,
    });

    const horas30 = res30.slots.map((s) => s.hora_inicio);

    // En [09:00, 10:00): 09:00 (deja 30) y 09:30 (pegado a 10:00) sirven; 09:15 dejaría dos huecos muertos de 15 min
    expect(horas30).toContain('09:00');
    expect(horas30).toContain('09:30');
    expect(horas30).not.toContain('09:15');

    // En [10:45, 13:00): ofrece 10:45 pegado; oculta 11:00 (hueco muerto 10:45–11:00 de 15 min) y 12:15 (hueco muerto 12:45–13:00 de 15 min)
    expect(horas30).toContain('10:45');
    expect(horas30).not.toContain('11:00');
    expect(horas30).toContain('11:15');
    expect(horas30).not.toContain('12:15');
    expect(horas30).toContain('12:30');

    // Marca es_adyacente en los dos slots pegados al turno 10:00–10:45 (09:30–10:00 y 10:45–11:15)
    expect(res30.slots.find((s) => s.hora_inicio === '09:30')?.es_adyacente).toBe(true);
    expect(res30.slots.find((s) => s.hora_inicio === '10:45')?.es_adyacente).toBe(true);
    expect(res30.slots.find((s) => s.hora_inicio === '09:00')?.es_adyacente).toBe(false);
    expect(res30.slots.find((s) => s.hora_inicio === '11:15')?.es_adyacente).toBe(false);
  });

  it('en un bolsillo ajustado donde solo cabe 1 turno (60 min para servicio de 45 min con minDuracion 30), prioriza el horario pegado al turno existente', () => {
    const res45 = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 45,
      duracionMinimaServicioMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_MANANA_P1,
      turnos: [
        {
          peluquero_id: 'pel-1',
          fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '10:00'),
          fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '10:45'),
          estado: 'confirmado',
        },
      ],
      ahora: AHORA_DIA_PREVIO,
    });

    const horas45 = res45.slots.map((s) => s.hora_inicio);

    // En [09:00, 10:00) solo cabe 1 servicio de 45 min: ofrece 09:15–10:00 (pegado al turno 10:00) y oculta 09:00–09:45
    expect(horas45).toContain('09:15');
    expect(horas45).not.toContain('09:00');

    // Después de 10:45 ofrece 10:45–11:30 pegado, oculta 11:00–11:45 (hueco muerto 15 min) y oculta 12:00–12:45 (hueco muerto 15 min antes de 13:00)
    expect(horas45).toContain('10:45');
    expect(horas45).not.toContain('11:00');
    expect(horas45).toContain('11:15');
    expect(horas45).not.toContain('12:00');
    expect(horas45).toContain('12:15');
  });

  it('con 2 peluqueros filtra huecos muertos por cada agenda individual sin quitarle horarios válidos al otro profesional', () => {
    const horariosDos: FranjaHorarioPeluqueroDisponibilidad[] = [
      ...HORARIO_MANANA_P1,
      {
        peluquero_id: 'pel-2',
        dia_semana: 2,
        hora_inicio: '09:00',
        hora_fin: '13:00',
      },
    ];

    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 30,
      duracionMinimaServicioMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1', 'pel-2'],
      horariosPeluquero: horariosDos,
      turnos: [
        {
          peluquero_id: 'pel-1',
          fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '10:00'),
          fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '10:45'),
          estado: 'confirmado',
        },
      ],
      ahora: AHORA_DIA_PREVIO,
    });

    // A las 11:00 pel-1 dejaría hueco muerto de 15 min, pero pel-2 sí está libre sin hueco muerto
    const slot1100 = res.slots.find((s) => s.hora_inicio === '11:00');
    expect(slot1100?.peluqueros_disponibles_ids).toEqual(['pel-2']);
    expect(slot1100?.peluquero_recomendado_id).toBe('pel-2');

    // A las 10:45 ambos están disponibles, pero pel-1 tiene adyacencia y es recomendado
    const slot1045 = res.slots.find((s) => s.hora_inicio === '10:45');
    expect(slot1045?.peluqueros_disponibles_ids).toEqual(['pel-1', 'pel-2']);
    expect(slot1045?.es_adyacente).toBe(true);
    expect(slot1045?.peluquero_recomendado_id).toBe('pel-1');
  });
});

describe('Sub-paso 5.2 — asignarPeluqueroOptimo ("Cualquiera disponible")', () => {
  it('1.º prioriza adyacencia a turnos existentes incluso sobre un profesional con menor carga del día', () => {
    const turnos: TurnoOcupadoDisponibilidad[] = [
      {
        peluquero_id: 'pel-1',
        fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '10:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '10:45'),
        estado: 'confirmado',
      },
    ];

    // pel-2 tiene 0 min de carga, pero pel-1 queda pegado a su turno de 10:00–10:45
    const elegido = asignarPeluqueroOptimo({
      fecha: FECHA_MARTES,
      horaInicio: '10:45',
      horaFin: '11:30',
      peluquerosDisponiblesIds: ['pel-2', 'pel-1'],
      turnos,
    });

    expect(elegido).toBe('pel-1');
  });

  it('2.º cuando ninguno tiene adyacencia, elige al profesional con menor carga confirmada del día', () => {
    const turnos: TurnoOcupadoDisponibilidad[] = [
      // pel-1 tiene 60 min confirmados ese día
      {
        peluquero_id: 'pel-1',
        fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '09:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '10:00'),
        estado: 'confirmado',
      },
      // pel-2 solo tiene 30 min confirmados (y un turno cancelado que NO debe sumar carga)
      {
        peluquero_id: 'pel-2',
        fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '09:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '09:30'),
        estado: 'confirmado',
      },
      {
        peluquero_id: 'pel-2',
        fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '11:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '12:30'),
        estado: 'cancelado_por_cliente',
      },
    ];

    const elegido = asignarPeluqueroOptimo({
      fecha: FECHA_MARTES,
      horaInicio: '16:00',
      horaFin: '16:45',
      peluquerosDisponiblesIds: ['pel-1', 'pel-2'],
      turnos,
    });

    expect(elegido).toBe('pel-2');
  });

  it('cuando ambos profesionales son adyacentes al slot, desempata por menor carga del día', () => {
    const turnos: TurnoOcupadoDisponibilidad[] = [
      // pel-1: 90 min en el día (09:00-10:00 + 16:00-16:30)
      {
        peluquero_id: 'pel-1',
        fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '09:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '10:00'),
        estado: 'confirmado',
      },
      {
        peluquero_id: 'pel-1',
        fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '16:00'),
        fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '16:30'),
        estado: 'confirmado',
      },
      // pel-2: 30 min en el día (09:30-10:00) -> ambos terminan a las 10:00
      {
        peluquero_id: 'pel-2',
        fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_MARTES, '09:30'),
        fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_MARTES, '10:00'),
        estado: 'confirmado',
      },
    ];

    const elegido = asignarPeluqueroOptimo({
      fecha: FECHA_MARTES,
      horaInicio: '10:00',
      horaFin: '10:30',
      peluquerosDisponiblesIds: ['pel-1', 'pel-2'],
      turnos,
    });

    expect(elegido).toBe('pel-2');
  });

  it('maneja listas vacías, candidato único y desempate estable con igualdad de minutos y citas', () => {
    expect(
      asignarPeluqueroOptimo({
        fecha: FECHA_MARTES,
        horaInicio: '09:00',
        horaFin: '09:30',
        peluquerosDisponiblesIds: [],
      }),
    ).toBeNull();

    expect(
      asignarPeluqueroOptimo({
        fecha: FECHA_MARTES,
        horaInicio: '09:00',
        horaFin: '09:30',
        peluquerosDisponiblesIds: ['pel-unico'],
      }),
    ).toBe('pel-unico');

    expect(
      asignarPeluqueroOptimo({
        fecha: FECHA_MARTES,
        horaInicio: '09:00',
        horaFin: '09:30',
        peluquerosDisponiblesIds: ['pel-a', 'pel-b'],
        turnos: [],
      }),
    ).toBe('pel-a');
  });
});
