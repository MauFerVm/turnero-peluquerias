import { z } from 'zod';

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

const urlGoogleMapsOpcionalSchema = z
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
  .refine((val) => val === undefined || val === null || val.length <= 2000, {
    message: 'El enlace de Google Maps es demasiado largo.',
  })
  .refine((val) => val === undefined || val === null || esUrlHttpValida(val), {
    message:
      'Ingresá un enlace válido de Google Maps que comience con https:// o http://.',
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
  margen_cancelacion_horas: number;
  max_fotos_galeria: number;
  max_turnos_activos_cliente: number | null;
}
