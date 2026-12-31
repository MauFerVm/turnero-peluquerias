import { z } from 'zod';
import type { DiaSemana } from './horarios';

/**
 * Normaliza un número de celular argentino a solo dígitos sin espacios,
 * guiones ni prefijos `+54`, `0054`, `9`, `0` o `15`.
 */
export function normalizarCelularArgentina(raw: string): string {
  let digits = raw.replace(/\D+/g, '');
  if (!digits) {
    return '';
  }

  if (digits.startsWith('0054') && digits.length > 10) {
    digits = digits.slice(4);
  } else if (digits.startsWith('54') && digits.length > 10) {
    digits = digits.slice(2);
  }

  if (digits.startsWith('9') && digits.length >= 11) {
    digits = digits.slice(1);
  }

  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (digits.startsWith('15')) {
    digits = digits.slice(2);
  } else if (digits.length === 12) {
    // Quita el prefijo local '15' intercalado tras código de área argentino (2, 3 o 4 dígitos)
    if (digits.startsWith('1115')) {
      digits = `11${digits.slice(4)}`;
    } else if (/^[23]\d{2}15\d{7}$/.test(digits)) {
      digits = `${digits.slice(0, 3)}${digits.slice(5)}`;
    } else if (/^[23]\d{3}15\d{6}$/.test(digits)) {
      digits = `${digits.slice(0, 4)}${digits.slice(6)}`;
    }
  }

  return digits;
}

/**
 * Plantillas visuales de la web pública (`/` y `/reservar`). Es un dato de plataforma:
 * solo puede cambiarse desde la base de datos (`negocios.plantilla_landing`), nunca desde
 * `PATCH /api/admin/negocio` (por eso NO forma parte de `actualizarNegocioSchema`).
 */
export const PLANTILLAS_LANDING = ['clasica', 'bandas'] as const;
export const plantillaLandingSchema = z.enum(PLANTILLAS_LANDING);
export type PlantillaLanding = z.infer<typeof plantillaLandingSchema>;
export const PLANTILLA_LANDING_POR_DEFECTO: PlantillaLanding = 'clasica';

export function normalizarPlantillaLanding(valor: unknown): PlantillaLanding {
  const parsed = plantillaLandingSchema.safeParse(valor);
  return parsed.success ? parsed.data : PLANTILLA_LANDING_POR_DEFECTO;
}

function esUrlHttpValida(valor: string): boolean {
  try {
    const parsed = new URL(valor);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function textoOpcionalNullableSchema(maxLength: number, labelCampo: string) {
  return z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) {
        return undefined;
      }
      if (val === null) {
        return null;
      }
      const limpio = val.trim();
      return limpio.length > 0 ? limpio : null;
    })
    .refine(
      (val) => val === undefined || val === null || val.length <= maxLength,
      {
        message: `${labelCampo} no puede superar los ${maxLength} caracteres.`,
      },
    );
}

function urlHttpOpcionalNullableSchema(mensajeInvalida: string) {
  return z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const limpio = val.trim();
      return limpio.length > 0 ? limpio : null;
    })
    .refine((val) => val === undefined || val === null || val.length <= 2000, {
      message: 'El enlace ingresado es demasiado largo.',
    })
    .refine((val) => val === undefined || val === null || esUrlHttpValida(val), {
      message: mensajeInvalida,
    });
}

const urlGoogleMapsOpcionalSchema = urlHttpOpcionalNullableSchema(
  'Ingresá un enlace válido de Google Maps que comience con https:// o http://.',
);

const fotoPortadaUrlOpcionalSchema = urlHttpOpcionalNullableSchema(
  'Ingresá una URL válida para la foto de portada que comience con https:// o http://.',
);

const sobreNosotrosOpcionalSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const normalizado = val.replace(/\r\n/g, '\n').trim();
    return normalizado.length > 0 ? normalizado : null;
  })
  .refine((val) => val === undefined || val === null || val.length <= 1200, {
    message: 'El texto de "Sobre nosotros" no puede superar los 1200 caracteres.',
  });

const whatsappOpcionalSchema = z
  .union([z.string(), z.null()])
  .optional()
  .superRefine((val, ctx) => {
    if (val === undefined || val === null || val.trim() === '') {
      return;
    }

    if (!/^[0-9+\s().-]+$/.test(val.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'El WhatsApp solo puede contener números y separadores habituales (+, espacios o guiones).',
      });
      return;
    }

    const normalizado = normalizarCelularArgentina(val);
    if (normalizado.length < 8 || normalizado.length > 15) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Ingresá un número de WhatsApp válido con código de área (ej. 3515550199).',
      });
    }
  })
  .transform((val) => {
    if (val === undefined) {
      return undefined;
    }
    if (val === null || val.trim() === '') {
      return null;
    }
    return normalizarCelularArgentina(val);
  });

const emailValidadorSimple = z.string().email();

const correoContactoOpcionalSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) {
      return undefined;
    }
    if (val === null) {
      return null;
    }
    const limpio = val.trim().toLowerCase();
    return limpio.length > 0 ? limpio : null;
  })
  .refine((val) => val === undefined || val === null || val.length <= 150, {
    message: 'El correo de contacto no puede superar los 150 caracteres.',
  })
  .refine(
    (val) =>
      val === undefined ||
      val === null ||
      emailValidadorSimple.safeParse(val).success,
    {
      message: 'Ingresá un correo electrónico de contacto válido.',
    },
  );

const margenCancelacionHorasSchema = z
  .number({
    required_error: 'El margen de cancelación es obligatorio.',
    invalid_type_error:
      'El margen de cancelación debe ser un número entero de horas.',
  })
  .int('El margen de cancelación debe ser un número entero de horas.')
  .min(0, 'El margen de cancelación no puede ser negativo.')
  .max(168, 'El margen de cancelación no puede superar las 168 horas (7 días).');

export const actualizarNegocioSchema = z
  .object({
    direccion: textoOpcionalNullableSchema(255, 'La dirección'),
    url_google_maps: urlGoogleMapsOpcionalSchema,
    whatsapp: whatsappOpcionalSchema,
    instagram: textoOpcionalNullableSchema(120, 'El usuario o enlace de Instagram'),
    facebook: textoOpcionalNullableSchema(120, 'La página o enlace de Facebook'),
    correo_contacto: correoContactoOpcionalSchema,
    foto_portada_url: fotoPortadaUrlOpcionalSchema,
    sobre_nosotros: sobreNosotrosOpcionalSchema,
    margen_cancelacion_horas: margenCancelacionHorasSchema.optional(),
  })
  .refine(
    (data) =>
      data.direccion !== undefined ||
      data.url_google_maps !== undefined ||
      data.whatsapp !== undefined ||
      data.instagram !== undefined ||
      data.facebook !== undefined ||
      data.correo_contacto !== undefined ||
      data.foto_portada_url !== undefined ||
      data.sobre_nosotros !== undefined ||
      data.margen_cancelacion_horas !== undefined,
    {
      message: 'Debés enviar al menos un campo para actualizar.',
    },
  );

export type ActualizarNegocioInput = z.infer<typeof actualizarNegocioSchema>;

export interface NegocioConfigAdminItem {
  nombre_comercial: string;
  subdominio_prueba: string;
  dominio_personalizado: string | null;
  direccion: string | null;
  url_google_maps: string | null;
  whatsapp: string | null;
  instagram: string | null;
  facebook: string | null;
  correo_contacto: string | null;
  foto_portada_url: string | null;
  sobre_nosotros: string | null;
  margen_cancelacion_horas: number;
  max_fotos_galeria: number;
  max_turnos_activos_cliente: number | null;
}

export interface HorarioPublicoNegocioItem {
  dia_semana: DiaSemana;
  hora_inicio: string;
  hora_fin: string;
}

export interface FotoGaleriaPublicaItem {
  id: string;
  url_publica: string;
  descripcion: string | null;
  orden: number;
}

export interface ServicioPublicoItem {
  id: string;
  nombre: string;
  descripcion: string | null;
  duracion_minutos: number;
  precio_actual: number;
}

export interface NegocioPublicoItem {
  plantilla_landing: PlantillaLanding;
  nombre_comercial: string;
  subdominio_prueba: string;
  dominio_personalizado: string | null;
  clave_config_estatica: string;
  direccion: string | null;
  url_google_maps: string | null;
  whatsapp: string | null;
  instagram: string | null;
  facebook: string | null;
  correo_contacto: string | null;
  foto_portada_url: string | null;
  sobre_nosotros: string | null;
  margen_cancelacion_horas: number;
  max_fotos_galeria: number;
  max_turnos_activos_cliente: number | null;
  estado_suscripcion: 'prueba' | 'activo' | 'moroso' | 'pausado' | 'baja';
}

export interface PerfilPublicoNegocioData {
  negocio: NegocioPublicoItem;
  horarios: HorarioPublicoNegocioItem[];
  galeria: FotoGaleriaPublicaItem[];
  servicios: ServicioPublicoItem[];
  total_peluqueros_activos: number;
}
