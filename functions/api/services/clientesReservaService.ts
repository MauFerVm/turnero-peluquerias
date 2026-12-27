import type { CrearTurnoPublicoInput } from '../../../shared/schemas/turnosPublicos';
import type {
  actualizarContactoClientePorId,
  ClienteNegocioRow,
  insertarClienteNegocio,
} from '../repositories/clientesRepository';
import type { EnvBindings } from '../types';

export type AccionClienteReserva =
  | { tipo: 'crear_nuevo' }
  | { tipo: 'reutilizar'; cliente: ClienteNegocioRow }
  | {
      tipo: 'actualizar_celular';
      cliente: ClienteNegocioRow;
      nuevoCelular: string;
    }
  | {
      tipo: 'actualizar_correo';
      cliente: ClienteNegocioRow;
      nuevoCorreo: string;
    };

function normalizarClavePersona(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function coincideNombreCompleto(
  a: { nombre: string; apellido: string },
  b: { nombre: string; apellido: string },
): boolean {
  return (
    normalizarClavePersona(a.nombre) === normalizarClavePersona(b.nombre) &&
    normalizarClavePersona(a.apellido) === normalizarClavePersona(b.apellido)
  );
}

/**
 * Regla de resolución de `clientes` (Paso 6.2 — 5 escenarios):
 * 1. Sin coincidencias previas por `correo` ni `celular` → crea nuevo cliente.
 * 2. Coincide `correo` + `celular` + `nombre/apellido` → reutiliza sin cambios.
 * 3. Coincide `correo` + `nombre/apellido` (cambió `celular`) → reutiliza y actualiza su `celular`.
 * 4. Coincide `celular` + `nombre/apellido` (cambió `correo`) → reutiliza y actualiza su `correo`.
 * 5. Coincide `correo` y/o `celular` pero con otro `nombre/apellido` (ej. familiar que comparte
 *    teléfono o correo) → crea un registro nuevo sin pisar los datos de la otra persona.
 */
export function resolverAccionClienteReserva(
  input: {
    nombre: string;
    apellido: string;
    correo: string;
    celular: string;
  },
  existentes: readonly ClienteNegocioRow[],
): AccionClienteReserva {
  if (existentes.length === 0) {
    return { tipo: 'crear_nuevo' };
  }

  const correoBuscado = input.correo.trim().toLowerCase();
  const celularBuscado = input.celular;

  const exacto = existentes.find(
    (c) =>
      c.correo.trim().toLowerCase() === correoBuscado &&
      c.celular === celularBuscado &&
      coincideNombreCompleto(c, input),
  );
  if (exacto) {
    return { tipo: 'reutilizar', cliente: exacto };
  }

  const porCorreoYNombre = existentes.find(
    (c) =>
      c.correo.trim().toLowerCase() === correoBuscado &&
      coincideNombreCompleto(c, input),
  );
  if (porCorreoYNombre) {
    return {
      tipo: 'actualizar_celular',
      cliente: porCorreoYNombre,
      nuevoCelular: celularBuscado,
    };
  }

  const porCelularYNombre = existentes.find(
    (c) => c.celular === celularBuscado && coincideNombreCompleto(c, input),
  );
  if (porCelularYNombre) {
    return {
      tipo: 'actualizar_correo',
      cliente: porCelularYNombre,
      nuevoCorreo: correoBuscado,
    };
  }

  return { tipo: 'crear_nuevo' };
}

export async function materializarClienteReserva(
  env: EnvBindings,
  negocioId: string,
  input: Pick<
    CrearTurnoPublicoInput,
    'nombre' | 'apellido' | 'correo' | 'celular'
  >,
  accion: AccionClienteReserva,
  deps: {
    insertarClienteNegocio: typeof insertarClienteNegocio;
    actualizarContactoClientePorId: typeof actualizarContactoClientePorId;
  },
): Promise<ClienteNegocioRow> {
  switch (accion.tipo) {
    case 'reutilizar':
      return accion.cliente;
    case 'actualizar_celular':
      return deps.actualizarContactoClientePorId(env, {
        negocioId,
        clienteId: accion.cliente.id,
        celular: accion.nuevoCelular,
      });
    case 'actualizar_correo':
      return deps.actualizarContactoClientePorId(env, {
        negocioId,
        clienteId: accion.cliente.id,
        correo: accion.nuevoCorreo,
      });
    case 'crear_nuevo':
      return deps.insertarClienteNegocio(env, {
        negocioId,
        nombre: input.nombre,
        apellido: input.apellido,
        correo: input.correo,
        celular: input.celular,
      });
  }
}
