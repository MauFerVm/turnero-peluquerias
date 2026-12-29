import { describe, expect, it } from 'vitest';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  calcularDisponibilidad,
  calcularPasoMcdMinutos,
  type FranjaHorarioPeluqueroDisponibilidad,
} from './disponibilidad';
import { resolverMotivoSinDisponibilidad } from './disponibilidadPublicaService';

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

describe('Paso dinámico por MCD en calcularDisponibilidad', () => {
  it('calcula el MCD de duraciones válidas con fallback a 15 min si no hay referencias', () => {
    expect(calcularPasoMcdMinutos(undefined)).toBe(15);
    expect(calcularPasoMcdMinutos([])).toBe(15);
    expect(calcularPasoMcdMinutos([60])).toBe(60);
    expect(calcularPasoMcdMinutos([30])).toBe(30);
    expect(calcularPasoMcdMinutos([30, 60])).toBe(30);
    expect(calcularPasoMcdMinutos([30, 45])).toBe(15);
    expect(calcularPasoMcdMinutos([45, 90])).toBe(45);
  });

  it('con 1 único servicio de 60 min genera paso de 60 min (09:00, 10:00, 11:00, 12:00)', () => {
    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 60,
      duracionMinimaServicioMinutos: 60,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_MANANA_P1,
      duracionesServiciosPorPeluquero: { 'pel-1': [60] },
      ahora: AHORA_DIA_PREVIO,
    });

    expect(res.slots.map((s) => s.hora_inicio)).toEqual([
      '09:00',
      '10:00',
      '11:00',
      '12:00',
    ]);
  });

  it('con servicios de 30 min (o 30 + 60 min) genera paso de 30 min (09:00, 09:30, 10:00...)', () => {
    const resSolo30 = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 30,
      duracionMinimaServicioMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_MANANA_P1,
      duracionesServiciosPorPeluquero: { 'pel-1': [30] },
      ahora: AHORA_DIA_PREVIO,
    });

    expect(resSolo30.slots.map((s) => s.hora_inicio)).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
      '11:30',
      '12:00',
      '12:30',
    ]);

    const res30y60 = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 60,
      duracionMinimaServicioMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_MANANA_P1,
      duracionesServiciosPorPeluquero: { 'pel-1': [30, 60] },
      ahora: AHORA_DIA_PREVIO,
    });

    expect(res30y60.slots.map((s) => s.hora_inicio)).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
      '11:30',
      '12:00',
    ]);
  });

  it('con combinación 30 + 45 min usa paso de 15 min aplicando la regla anti-huecos muertos', () => {
    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 45,
      duracionMinimaServicioMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_MANANA_P1,
      duracionesServiciosPorPeluquero: { 'pel-1': [30, 45] },
      ahora: AHORA_DIA_PREVIO,
    });

    const horas = res.slots.map((s) => s.hora_inicio);
    // Ofrece grilla de 15 min (incluye 09:45, 10:15, etc.), pero oculta 09:15 y 12:00
    // porque dejarían un hueco muerto de 15 min (< 30 min) contra los bordes 09:00 y 13:00
    expect(horas).toContain('09:00');
    expect(horas).not.toContain('09:15');
    expect(horas).toContain('09:30');
    expect(horas).toContain('09:45');
    expect(horas).toContain('11:45');
    expect(horas).not.toContain('12:00');
    expect(horas).toContain('12:15');
  });

  it('avanza el paso desde el inicio de cada intervalo libre cuando un turno previo termina desfasado (10:00–10:45)', () => {
    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 30,
      duracionMinimaServicioMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_MANANA_P1,
      duracionesServiciosPorPeluquero: { 'pel-1': [30] }, // paso = 30 min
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

    const horas = res.slots.map((s) => s.hora_inicio);
    // Primer tramo [09:00, 10:00) con paso 30 -> 09:00, 09:30
    // Segundo tramo [10:45, 13:00) arranca pegado en 10:45 con paso 30 -> 10:45, 11:15, 11:45, 12:15
    // (12:15–12:45 deja sobrante inevitable 15 < paso 30 al cierre 13:00, por lo que sí se ofrece)
    expect(horas).toEqual([
      '09:00',
      '09:30',
      '10:45',
      '11:15',
      '11:45',
      '12:15',
    ]);
    expect(res.slots.find((s) => s.hora_inicio === '10:45')?.es_adyacente).toBe(
      true,
    );
  });

  it('franja 09:00–13:00 con único servicio de 45 min (paso = 45) devuelve 5 slots incluyendo 12:00–12:45', () => {
    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 45,
      duracionMinimaServicioMinutos: 45,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_MANANA_P1,
      duracionesServiciosPorPeluquero: { 'pel-1': [45] },
      ahora: AHORA_DIA_PREVIO,
    });

    expect(res.slots).toHaveLength(5);
    expect(res.slots.map((s) => `${s.hora_inicio}-${s.hora_fin}`)).toEqual([
      '09:00-09:45',
      '09:45-10:30',
      '10:30-11:15',
      '11:15-12:00',
      '12:00-12:45',
    ]);
  });

  it('franja 09:00–13:00 con servicios de 30 y 45 min (paso = 15) pidiendo 45 min rechaza 12:00–12:45 y ofrece 12:15–13:00', () => {
    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 45,
      duracionMinimaServicioMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: HORARIO_MANANA_P1,
      duracionesServiciosPorPeluquero: { 'pel-1': [30, 45] },
      ahora: AHORA_DIA_PREVIO,
    });

    const tramos = res.slots.map((s) => `${s.hora_inicio}-${s.hora_fin}`);
    expect(tramos).not.toContain('12:00-12:45');
    expect(tramos).toContain('12:15-13:00');
  });

  it('tramo libre aislado de 60 min (12:00–13:00) con duracionMinima = 30 pidiendo 45 min rescata 12:00–12:45', () => {
    const res = calcularDisponibilidad({
      fecha: FECHA_MARTES,
      duracionMinutos: 45,
      duracionMinimaServicioMinutos: 30,
      peluquerosHabilitadosIds: ['pel-1'],
      horariosPeluquero: [
        {
          peluquero_id: 'pel-1',
          dia_semana: 2,
          hora_inicio: '12:00',
          hora_fin: '13:00',
        },
      ],
      duracionesServiciosPorPeluquero: { 'pel-1': [30, 45] },
      ahora: AHORA_DIA_PREVIO,
    });

    expect(res.slots.map((s) => `${s.hora_inicio}-${s.hora_fin}`)).toEqual([
      '12:00-12:45',
    ]);
  });
});

describe('resolverMotivoSinDisponibilidad (mensajes genéricos sin exponer motivo interno)', () => {
  it('devuelve null cuando existen slots disponibles', () => {
    expect(
      resolverMotivoSinDisponibilidad({
        tieneSlots: true,
        localAbiertoHabitualmenteDia: true,
        peluquerosEvaluadosIds: ['pel-1'],
        horariosPeluqueroDia: HORARIO_MANANA_P1,
        excepcionesFecha: [],
      }),
    ).toBeNull();
  });

  it('clasifica DIA_HABITUAL_CERRADO cuando el local no atiende ese día de semana', () => {
    expect(
      resolverMotivoSinDisponibilidad({
        tieneSlots: false,
        localAbiertoHabitualmenteDia: false,
        peluquerosEvaluadosIds: ['pel-1'],
        horariosPeluqueroDia: [],
        excepcionesFecha: [],
      }),
    ).toBe('DIA_HABITUAL_CERRADO');
  });

  it('clasifica LOCAL_CERRADO_EXCEPCION ante excepción global de día completo', () => {
    expect(
      resolverMotivoSinDisponibilidad({
        tieneSlots: false,
        localAbiertoHabitualmenteDia: true,
        peluquerosEvaluadosIds: ['pel-1'],
        horariosPeluqueroDia: HORARIO_MANANA_P1,
        excepcionesFecha: [
          {
            peluquero_id: null,
            fecha_inicio: FECHA_MARTES,
            fecha_fin: FECHA_MARTES,
            hora_inicio: null,
            hora_fin: null,
          },
        ],
      }),
    ).toBe('LOCAL_CERRADO_EXCEPCION');
  });

  it('clasifica PELUQUERO_NO_ATIENDE_EXCEPCION cuando el profesional elegido (o todos los habilitados) tiene excepción de día completo', () => {
    expect(
      resolverMotivoSinDisponibilidad({
        tieneSlots: false,
        localAbiertoHabitualmenteDia: true,
        peluquerosEvaluadosIds: ['pel-1'],
        horariosPeluqueroDia: HORARIO_MANANA_P1,
        excepcionesFecha: [
          {
            peluquero_id: 'pel-1',
            fecha_inicio: FECHA_MARTES,
            fecha_fin: FECHA_MARTES,
            hora_inicio: null,
            hora_fin: null,
          },
        ],
      }),
    ).toBe('PELUQUERO_NO_ATIENDE_EXCEPCION');
  });

  it('clasifica SIN_CUPOS cuando el local está abierto y el profesional trabaja pero no quedan horarios libres', () => {
    expect(
      resolverMotivoSinDisponibilidad({
        tieneSlots: false,
        localAbiertoHabitualmenteDia: true,
        peluquerosEvaluadosIds: ['pel-1'],
        horariosPeluqueroDia: HORARIO_MANANA_P1,
        excepcionesFecha: [
          // Excepción parcial (no día completo) o agenda llena por turnos
          {
            peluquero_id: 'pel-1',
            fecha_inicio: FECHA_MARTES,
            fecha_fin: FECHA_MARTES,
            hora_inicio: '11:00',
            hora_fin: '13:00',
          },
        ],
      }),
    ).toBe('SIN_CUPOS');
  });

  it('clasifica PELUQUERO_DIA_HABITUAL_CERRADO cuando el local abre sábado pero el profesional (o todos) no tiene horario habitual ese día', () => {
    // 2027-01-02 es Sábado (dia_semana = 6); pel-1 no tiene franjas cargadas el sábado
    expect(
      resolverMotivoSinDisponibilidad({
        tieneSlots: false,
        localAbiertoHabitualmenteDia: true,
        peluquerosEvaluadosIds: ['pel-1'],
        horariosPeluqueroDia: [],
        excepcionesFecha: [],
      }),
    ).toBe('PELUQUERO_DIA_HABITUAL_CERRADO');

    // En modo 'cualquiera' cuando ningún habilitado trabaja ese sábado
    expect(
      resolverMotivoSinDisponibilidad({
        tieneSlots: false,
        localAbiertoHabitualmenteDia: true,
        peluquerosEvaluadosIds: ['pel-1', 'pel-2'],
        horariosPeluqueroDia: [],
        excepcionesFecha: [],
      }),
    ).toBe('PELUQUERO_DIA_HABITUAL_CERRADO');
  });

  it('en sábado abierto: profesional con horario lleno devuelve SIN_CUPOS y "cualquiera" con otro profesional activo devuelve slots normales', () => {
    const fechaSabado = '2027-01-02'; // dia_semana = 6
    const horarioSabadoPel2: FranjaHorarioPeluqueroDisponibilidad[] = [
      { peluquero_id: 'pel-2', dia_semana: 6, hora_inicio: '09:00', hora_fin: '11:00' },
    ];

    // pel-2 trabaja sábado 09:00–11:00 pero tiene todo ocupado -> SIN_CUPOS
    const resLleno = calcularDisponibilidad({
      fecha: fechaSabado,
      duracionMinutos: 60,
      peluquerosHabilitadosIds: ['pel-2'],
      horariosPeluquero: horarioSabadoPel2,
      turnos: [
        {
          peluquero_id: 'pel-2',
          fecha_hora_inicio: cordobaLocalAIsoUtc(fechaSabado, '09:00'),
          fecha_hora_fin: cordobaLocalAIsoUtc(fechaSabado, '11:00'),
          estado: 'confirmado',
        },
      ],
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resLleno.slots).toEqual([]);
    expect(
      resolverMotivoSinDisponibilidad({
        tieneSlots: false,
        localAbiertoHabitualmenteDia: true,
        peluquerosEvaluadosIds: ['pel-2'],
        horariosPeluqueroDia: horarioSabadoPel2,
        excepcionesFecha: [],
      }),
    ).toBe('SIN_CUPOS');

    // 'cualquiera' con pel-1 (no trabaja sábado) y pel-2 (sí trabaja sábado libre) -> slots normales y motivo null
    const resCualquiera = calcularDisponibilidad({
      fecha: fechaSabado,
      duracionMinutos: 60,
      peluquerosHabilitadosIds: ['pel-1', 'pel-2'],
      horariosPeluquero: horarioSabadoPel2,
      duracionesServiciosPorPeluquero: { 'pel-1': [60], 'pel-2': [60] },
      ahora: AHORA_DIA_PREVIO,
    });
    expect(resCualquiera.slots.map((s) => s.hora_inicio)).toEqual(['09:00', '10:00']);
    expect(
      resolverMotivoSinDisponibilidad({
        tieneSlots: resCualquiera.slots.length > 0,
        localAbiertoHabitualmenteDia: true,
        peluquerosEvaluadosIds: ['pel-1', 'pel-2'],
        horariosPeluqueroDia: horarioSabadoPel2,
        excepcionesFecha: [],
      }),
    ).toBeNull();
  });
});
