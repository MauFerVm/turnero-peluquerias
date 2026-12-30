import { type Context, Hono } from 'hono';
import {
  galeriaImagenIdParamSchema,
  MAX_BYTES_IMAGEN_GALERIA,
} from '../../../shared/schemas/galeria';
import {
  CupoGaleriaAlcanzadoError,
  editarDescripcionImagenGaleriaAdmin,
  eliminarImagenGaleriaAdmin,
  GaleriaNoEncontradaError,
  GaleriaPermisoDenegadoError,
  GaleriaValidacionError,
  obtenerGaleriaAdmin,
  reordenarImagenesGaleriaAdmin,
  subirImagenGaleriaAdmin,
} from '../services/galeriaAdminService';
import type { ApiEnv } from '../types';

export const adminGaleriaRoutes = new Hono<ApiEnv>();

function esArchivoSubidoCompatible(
  valor: unknown,
): valor is Blob & { type: string; size: number } {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    'arrayBuffer' in valor &&
    typeof (valor as Blob).arrayBuffer === 'function' &&
    typeof (valor as Blob).size === 'number'
  );
}

function responderErrorGaleria(c: Context<ApiEnv>, err: unknown) {
  if (err instanceof CupoGaleriaAlcanzadoError) {
    return c.json(
      {
        ok: false,
        codigo: err.codigo,
        max_fotos_galeria: err.max_fotos_galeria,
        error: err.message,
      },
      409,
    );
  }
  if (err instanceof GaleriaPermisoDenegadoError) {
    return c.json({ ok: false, error: err.message }, 403);
  }
  if (err instanceof GaleriaNoEncontradaError) {
    return c.json({ ok: false, error: err.message }, 404);
  }
  if (err instanceof GaleriaValidacionError) {
    return c.json({ ok: false, error: err.message }, 400);
  }

  const message =
    err instanceof Error
      ? err.message
      : 'Error interno al procesar la galería del local.';
  return c.json({ ok: false, error: message }, 500);
}

adminGaleriaRoutes.get('/', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
  }

  try {
    const galeria = await obtenerGaleriaAdmin(c.env, auth);
    return c.json({ ok: true, ...galeria }, 200);
  } catch (err) {
    return responderErrorGaleria(c, err);
  }
});

adminGaleriaRoutes.post('/', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
  }

  const contentType = (c.req.header('content-type') ?? '').toLowerCase();
  if (!contentType.includes('multipart/form-data')) {
    return c.json(
      {
        ok: false,
        error: 'La solicitud debe enviarse como multipart/form-data.',
      },
      400,
    );
  }

  let formData: FormData;
  try {
    formData = await c.req.formData();
  } catch {
    return c.json(
      {
        ok: false,
        error: 'No se pudo procesar el formulario multipart enviado.',
      },
      400,
    );
  }

  const archivoRaw = formData.get('archivo');
  if (!esArchivoSubidoCompatible(archivoRaw)) {
    return c.json(
      {
        ok: false,
        error: 'Debés adjuntar un archivo de imagen en el campo "archivo".',
      },
      400,
    );
  }

  if (archivoRaw.size === 0) {
    return c.json({ ok: false, error: 'El archivo de imagen está vacío.' }, 400);
  }

  if (archivoRaw.size > MAX_BYTES_IMAGEN_GALERIA) {
    return c.json(
      {
        ok: false,
        error: 'La imagen supera el tamaño máximo permitido de 2 MB.',
      },
      400,
    );
  }

  const descripcionCampo = formData.get('descripcion');
  const descripcionRaw =
    typeof descripcionCampo === 'string' ? descripcionCampo : null;

  try {
    const buffer = await archivoRaw.arrayBuffer();
    const resultado = await subirImagenGaleriaAdmin(c.env, auth, {
      bytes: new Uint8Array(buffer),
      mimeDeclarado: archivoRaw.type ?? '',
      descripcionRaw,
    });
    return c.json({ ok: true, ...resultado }, 201);
  } catch (err) {
    return responderErrorGaleria(c, err);
  }
});

// IMPORTANTE: registrar `/orden` antes de `/:id` para que `:id` no capture `"orden"`
adminGaleriaRoutes.patch('/orden', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json(
      { ok: false, error: 'El cuerpo de la solicitud no es un JSON válido.' },
      400,
    );
  }

  try {
    const resultado = await reordenarImagenesGaleriaAdmin(c.env, auth, rawBody);
    return c.json({ ok: true, ...resultado }, 200);
  } catch (err) {
    return responderErrorGaleria(c, err);
  }
});

adminGaleriaRoutes.patch('/:id', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
  }

  const paramParsed = galeriaImagenIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          paramParsed.error.issues[0]?.message ??
          'El identificador de la imagen no es válido.',
      },
      400,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json(
      { ok: false, error: 'El cuerpo de la solicitud no es un JSON válido.' },
      400,
    );
  }

  try {
    const resultado = await editarDescripcionImagenGaleriaAdmin(
      c.env,
      auth,
      paramParsed.data.id,
      rawBody,
    );
    return c.json({ ok: true, ...resultado }, 200);
  } catch (err) {
    return responderErrorGaleria(c, err);
  }
});

adminGaleriaRoutes.delete('/:id', async (c) => {
  const auth = c.get('auth');
  if (!auth) {
    return c.json({ ok: false, error: 'No hay una sesión activa.' }, 401);
  }

  const paramParsed = galeriaImagenIdParamSchema.safeParse({
    id: c.req.param('id'),
  });
  if (!paramParsed.success) {
    return c.json(
      {
        ok: false,
        error:
          paramParsed.error.issues[0]?.message ??
          'El identificador de la imagen no es válido.',
      },
      400,
    );
  }

  try {
    const resultado = await eliminarImagenGaleriaAdmin(
      c.env,
      auth,
      paramParsed.data.id,
    );
    return c.json({ ok: true, ...resultado }, 200);
  } catch (err) {
    return responderErrorGaleria(c, err);
  }
});
