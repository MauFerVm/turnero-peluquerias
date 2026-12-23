import { z } from 'zod';

/**
 * Convención estándar de `dia_semana` en PostgreSQL (`EXTRACT(DOW ...)`) y JavaScript (`Date.getDay()`):
 * 0 = Domingo, 1 = Lunes, 2 = Martes, 3 = Miércoles, 4 = Jueves, 5 = Viernes, 6 = Sábado.
 * En la interfaz se muestran siempre de Lunes (1) a Domingo (0).
 */
export const DIAS_SEMANA_ORDEN_UI = [1, 2, 3, 4, 5, 6, 0] as const;

export type DiaSemana = (typeof DIAS_SEMANA_ORDEN_UI)[number];

export const NOMBRES_DIA_SEMANA: Record<DiaSemana, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  0: 'Domingo',
};

const HORA_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

export function normalizarHoraMinuto(valor: string): string {
  return valor.trim().slice(0, 5);
}

export function horaAMinutos(hhmm: string): number {
  const limpio = normalizarHoraMinuto(hhmm);
  const [horasStr, minutosStr] = limpio.split(':');
  return Number(horasStr) * 60 + Number(minutosStr);
}

export const diaSemanaSchema = z
  .number({
    required_error: 'El día de la semana es obligatorio.',
    invalid_type_error: 'El día de la semana debe ser un número entero entre 0 y 6.',
  })
  .int('El día de la semana debe ser un número entero.')
  .min(0, 'El día de la semana debe estar entre 0 y 6.')
  .max(6, 'El día de la semana debe estar entre 0 y 6.')
  .transform((val) => val as DiaSemana);

export const horaMinutoSchema = z
  .string({ required_error: 'El horario es obligatorio.' })
  .trim()
  .refine((val) => HORA_REGEX.test(val), {
    message: 'Ingresá un horario válido en formato HH:mm (ej. 09:00 o 20:30).',
  })
  .transform((val) => normalizarHoraMinuto(val));

export const franjaHorariaInputSchema = z
  .object({
    dia_semana: diaSemanaSchema,
    hora_inicio: horaMinutoSchema,
    hora_fin: horaMinutoSchema,
  })
  .refine(
    (franja) => horaAMinutos(franja.hora_fin) > horaAMinutos(franja.hora_inicio),
    {
      message:
        'La hora de cierre debe ser posterior a la hora de apertura en todas las franjas.',
    },
  );

export const guardarHorariosSemanaSchema = z
  .object({
    franjas: z
      .array(franjaHorariaInputSchema, {
        required_error: 'Debés enviar el listado de franjas horarias.',
        invalid_type_error: 'El formato de las franjas horarias no es válido.',
      })
      .max(42, 'Se superó el máximo permitido de franjas semanales.'),
  })
  .superRefine((data, ctx) => {
    const porDia = new Map<DiaSemana, Array<{ hora_inicio: string; hora_fin: string }>>();

    for (const franja of data.franjas) {
      const lista = porDia.get(franja.dia_semana) ?? [];
      lista.push(franja);
      porDia.set(franja.dia_semana, lista);
    }

    for (const [dia, lista] of porDia.entries()) {
      const ordenadas = [...lista].sort(
        (a, b) => horaAMinutos(a.hora_inicio) - horaAMinutos(b.hora_inicio),
      );

      for (let i = 1; i < ordenadas.length; i++) {
        const previa = ordenadas[i - 1]!;
        const actual = ordenadas[i]!;

        if (horaAMinutos(actual.hora_inicio) < horaAMinutos(previa.hora_fin)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['franjas'],
            message: `Las franjas del ${NOMBRES_DIA_SEMANA[dia]} se solapan entre sí (${previa.hora_inicio}–${previa.hora_fin} y ${actual.hora_inicio}–${actual.hora_fin}).`,
          });
          return;
        }
      }
    }
  })
  .transform((data) => ({
    franjas: [...data.franjas].sort((a, b) => {
      if (a.dia_semana !== b.dia_semana) {
        return a.dia_semana - b.dia_semana;
      }
      return horaAMinutos(a.hora_inicio) - horaAMinutos(b.hora_inicio);
    }),
  }));

export type FranjaHorariaInput = z.infer<typeof franjaHorariaInputSchema>;
export type GuardarHorariosSemanaInput = z.infer<
  typeof guardarHorariosSemanaSchema
>;

export interface FranjaHorariaItem {
  id: string;
  dia_semana: DiaSemana;
  hora_inicio: string;
  hora_fin: string;
}

export interface PeluqueroActivoResumen {
  id: string;
  nombre: string;
  apellido: string;
}

/** Ajuste aplicado a un integrante del equipo tras achicar el horario del local (Paso 4.2). */
export interface AjusteRecortePeluquero {
  peluquero_id: string;
  nombre: string;
  apellido: string;
  franjas_recortadas: number;
  franjas_eliminadas: number;
  dias_afectados: DiaSemana[];
}

export interface ResumenRecorteCascada {
  peluqueros_afectados: AjusteRecortePeluquero[];
  total_recortadas: number;
  total_eliminadas: number;
}

export interface HorariosNegocioAdminData {
  franjas: FranjaHorariaItem[];
  peluqueros_activos_count: number;
  es_peluquero_unico: boolean;
  peluquero_unico: PeluqueroActivoResumen | null;
  /** Listado de profesionales activos (para las pestañas por peluquero con 2 o más). */
  peluqueros_activos: PeluqueroActivoResumen[];
  /** Resumen del recorte en cascada aplicado en el PUT (null si no hubo ajustes o en el GET). */
  recorte_cascada?: ResumenRecorteCascada | null;
}

export interface HorariosPeluqueroAdminData {
  peluquero: PeluqueroActivoResumen;
  franjas: FranjaHorariaItem[];
  /** Horario vigente del local, usado como rango máximo permitido por día. */
  franjas_local: FranjaHorariaItem[];
}
