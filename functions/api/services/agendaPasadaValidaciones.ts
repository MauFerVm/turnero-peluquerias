import type { AdvertenciaPasadaItem } from '../../../shared/schemas/agenda';
import { type DiaSemana, horaAMinutos } from '../../../shared/schemas/horarios';
import type { TurnoSolapadoPasadaRow } from '../repositories/agendaAccionesRepository';
import type { ExcepcionAgendaRow } from '../repositories/excepcionesRepository';
import {
  cordobaLocalAIsoUtc,
  obtenerFechaHoraCordoba,
} from '../utils/timezone';
import {
  obtenerDiaSemanaCordoba,
  restarBloqueosDeIntervalos,
} from './disponibilidad';

const MINUTOS_POR_DIA = 24 * 60;

export interface FranjaHorarioSimple {
  dia_semana: DiaSemana;
  hora_inicio: string;
  hora_fin: string;
}

export type ExcepcionHorarioSimple = Pick<
  ExcepcionAgendaRow,
  'peluquero_id' | 'fecha_inicio' | 'fecha_fin' | 'hora_inicio' | 'hora_fin'
>;

export class SolapamientoClientePasadaError extends Error {
  readonly codigo: 'SOLAPAMIENTO_TURNO_PROXIMO' | 'ADVERTENCIA_CLIENTE_PASADA';
  readonly requiere_confirmacion = true as const;
  readonly advertencias: AdvertenciaPasadaItem[];
  readonly proximo_turno_hora?: string;
  readonly minutos_excedidos?: number;
  readonly pasada_en_curso_hasta_hora?: string;
  readonly fuera_de_horario: boolean;

  constructor(params: {
    advertencias: AdvertenciaPasadaItem[];
    proximoTurnoHora?: string;
    minutosExcedidos?: number;
    pasadaEnCursoHastaHora?: string;
    fueraDeHorario: boolean;
  }) {
    const resumen = params.advertencias.map((a) => a.mensaje).join(' ');
    super(`${resumen} ¿Aceptar y cargar igual?`);
    this.name = 'SolapamientoClientePasadaError';
    this.codigo =
      params.proximoTurnoHora !== undefined
        ? 'SOLAPAMIENTO_TURNO_PROXIMO'
        : 'ADVERTENCIA_CLIENTE_PASADA';
    this.advertencias = params.advertencias;
    this.proximo_turno_hora = params.proximoTurnoHora;
    this.minutos_excedidos = params.minutosExcedidos;
    this.pasada_en_curso_hasta_hora = params.pasadaEnCursoHastaHora;
    this.fuera_de_horario = params.fueraDeHorario;
  }
}

export interface EvaluarAdvertenciasPasadaParams {
  peluqueroId: string;
  nombreProfesional: string;
  ahora: Date;
  duracionMinutos: number;
  turnosSolapados: readonly TurnoSolapadoPasadaRow[];
  horariosPeluquero: readonly FranjaHorarioSimple[];
  excepcionesHoy?: readonly ExcepcionHorarioSimple[];
}

/**
 * Evalúa de forma pura todas las advertencias suaves al cargar un cliente de pasada:
 * 1) Otro cliente de pasada en curso (`es_sin_reserva = true`, `estado = 'completado'`, `fecha_hora_fin > ahora`).
 * 2) Solapamiento contra un turno web `'confirmado'` próximo o actual.
 * 3) Profesional fuera de su horario activo de atención de hoy en `America/Argentina/Cordoba`
 *    (`horarios_peluquero` menos `excepciones_agenda` vigentes del día).
 *
 * Devuelve `null` si no hay advertencias, o la instancia `SolapamientoClientePasadaError`
 * agrupando todas las advertencias detectadas en una sola confirmación.
 */
export function evaluarAdvertenciasClientePasada(
  params: EvaluarAdvertenciasPasadaParams,
): SolapamientoClientePasadaError | null {
  const {
    peluqueroId,
    nombreProfesional,
    ahora,
    duracionMinutos,
    turnosSolapados,
    horariosPeluquero,
    excepcionesHoy = [],
  } = params;

  const inicioMs = ahora.getTime();
  const finMs = inicioMs + duracionMinutos * 60_000;
  const advertencias: AdvertenciaPasadaItem[] = [];

  let pasadaEnCursoHastaHora: string | undefined;
  let proximoTurnoHora: string | undefined;
  let minutosExcedidos: number | undefined;

  // 1) Cliente de pasada ya en curso para este profesional
  const pasadasActivas = turnosSolapados
    .filter(
      (t) =>
        t.es_sin_reserva &&
        t.estado === 'completado' &&
        Date.parse(t.fecha_hora_inicio) < finMs &&
        Date.parse(t.fecha_hora_fin) > inicioMs,
    )
    .sort(
      (a, b) => Date.parse(b.fecha_hora_fin) - Date.parse(a.fecha_hora_fin),
    );

  if (pasadasActivas.length > 0) {
    pasadaEnCursoHastaHora = obtenerFechaHoraCordoba(
      pasadasActivas[0]!.fecha_hora_fin,
    ).hora;
    advertencias.push({
      tipo: 'SOLAPAMIENTO_PASADA_EN_CURSO',
      mensaje: `Ya hay un cliente de pasada en curso hasta las ${pasadaEnCursoHastaHora}.`,
    });
  }

  // 2) Turno web confirmado que se solapa con [ahora, ahora + duracion_minutos)
  const turnosWebSolapados = turnosSolapados
    .filter(
      (t) =>
        !t.es_sin_reserva &&
        t.estado === 'confirmado' &&
        Date.parse(t.fecha_hora_inicio) < finMs &&
        Date.parse(t.fecha_hora_fin) > inicioMs,
    )
    .sort(
      (a, b) =>
        Date.parse(a.fecha_hora_inicio) - Date.parse(b.fecha_hora_inicio),
    );

  if (turnosWebSolapados.length > 0) {
    const proximo = turnosWebSolapados[0]!;
    const proximoInicioMs = Date.parse(proximo.fecha_hora_inicio);
    proximoTurnoHora = obtenerFechaHoraCordoba(proximo.fecha_hora_inicio).hora;
    minutosExcedidos = Math.max(
      1,
      Math.ceil((finMs - Math.max(inicioMs, proximoInicioMs)) / 60_000),
    );

    const mensajeTurno =
      proximoInicioMs < inicioMs
        ? `Tenés un turno confirmado en curso desde las ${proximoTurnoHora} (hasta las ${obtenerFechaHoraCordoba(proximo.fecha_hora_fin).hora}).`
        : `Tenés un turno a las ${proximoTurnoHora} y te pasás ${minutosExcedidos} min.`;

    advertencias.push({
      tipo: 'SOLAPAMIENTO_TURNO_CONFIRMADO',
      mensaje: mensajeTurno,
    });
  }

  // 3) Horario activo del profesional en el día de hoy (Córdoba UTC-3)
  const hoyCordoba = obtenerFechaHoraCordoba(ahora).fecha;
  const diaSemanaHoy = obtenerDiaSemanaCordoba(hoyCordoba);
  const diaInicioUtcMs = Date.parse(cordobaLocalAIsoUtc(hoyCordoba, '00:00'));

  // Truncamos al minuto actual en Córdoba para no penalizar segundos sueltos en el borde de cierre
  const inicioMin = Math.floor((inicioMs - diaInicioUtcMs) / 60_000);
  const finMin = inicioMin + duracionMinutos;

  const franjasBaseHoy = horariosPeluquero
    .filter((h) => h.dia_semana === diaSemanaHoy)
    .map((h) => ({
      inicio: horaAMinutos(h.hora_inicio),
      fin: horaAMinutos(h.hora_fin),
    }));

  const bloqueosExcepcionesHoy = excepcionesHoy
    .filter(
      (e) =>
        e.fecha_inicio <= hoyCordoba &&
        e.fecha_fin >= hoyCordoba &&
        (e.peluquero_id === null || e.peluquero_id === peluqueroId),
    )
    .map((e) =>
      e.hora_inicio === null || e.hora_fin === null
        ? { inicio: 0, fin: MINUTOS_POR_DIA }
        : {
            inicio: horaAMinutos(e.hora_inicio),
            fin: horaAMinutos(e.hora_fin),
          },
    );

  const franjasActivasHoy = restarBloqueosDeIntervalos(
    franjasBaseHoy,
    bloqueosExcepcionesHoy,
  );
  const dentroDeHorario = franjasActivasHoy.some(
    (tramo) => inicioMin >= tramo.inicio && finMin <= tramo.fin,
  );
  const fueraDeHorario = !dentroDeHorario;

  if (fueraDeHorario) {
    advertencias.push({
      tipo: 'FUERA_DE_HORARIO',
      mensaje: `${nombreProfesional} está fuera de su horario de atención de hoy.`,
    });
  }

  if (advertencias.length === 0) {
    return null;
  }

  return new SolapamientoClientePasadaError({
    advertencias,
    proximoTurnoHora,
    minutosExcedidos,
    pasadaEnCursoHastaHora,
    fueraDeHorario,
  });
}
