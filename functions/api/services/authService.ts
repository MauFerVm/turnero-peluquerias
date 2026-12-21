import type {
  LoginRequestInput,
  UsuarioAutenticadoPublico,
} from '../../../shared/schemas/auth';
import {
  buscarUsuarioActivoPorCorreo,
  buscarUsuarioPorId,
} from '../repositories/usuariosRepository';
import type { EnvBindings, NegocioTenant } from '../types';
import { signSessionJwt, verifySessionJwt } from '../utils/jwt';
import { verifyDummyPassword, verifyPassword } from '../utils/password';

export type AuthResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 401 | 403; error: string; clearCookie?: boolean };

export interface LoginSuccessData {
  token: string;
  usuario: UsuarioAutenticadoPublico;
}

const GENERIC_INVALID_CREDENTIALS_ERROR = 'Credenciales inválidas';

/**
 * Autentica un usuario del local validando:
 * 1. Normalización de correo (`trim().toLowerCase()`).
 * 2. Contraseña contra hash PBKDF2 primero (con mitigación de timing si no existe el correo).
 * 3. Rechazo con 401 genérico si es `super_admin` o pertenece a otro negocio (`negocio_id !== tenant.id`),
 *    evitando filtrar existencia entre tenants incluso ante credential stuffing.
 * 4. Estado `activo === true` (único caso que responde 403 tras validar clave y tenant).
 */
export async function autenticarUsuarioNegocio(
  env: EnvBindings,
  tenant: NegocioTenant,
  input: LoginRequestInput,
): Promise<AuthResult<LoginSuccessData>> {
  const correoNormalizado = input.correo.trim().toLowerCase();
  const usuario = await buscarUsuarioActivoPorCorreo(env, correoNormalizado);

  if (!usuario) {
    await verifyDummyPassword(input.contrasena);
    return {
      ok: false,
      status: 401,
      error: GENERIC_INVALID_CREDENTIALS_ERROR,
    };
  }

  const passwordValida = await verifyPassword(
    input.contrasena,
    usuario.contrasena_hash,
  );

  if (
    !passwordValida ||
    usuario.rol === 'super_admin' ||
    !usuario.negocio_id ||
    usuario.negocio_id !== tenant.id
  ) {
    return {
      ok: false,
      status: 401,
      error: GENERIC_INVALID_CREDENTIALS_ERROR,
    };
  }

  if (!usuario.activo) {
    return {
      ok: false,
      status: 403,
      error: 'Tu usuario se encuentra desactivado. Contactá al administrador del local.',
    };
  }

  const token = await signSessionJwt(
    {
      sub: usuario.id,
      negocio_id: usuario.negocio_id,
      rol: usuario.rol,
      es_peluquero: usuario.es_peluquero,
    },
    env.JWT_SECRET,
  );

  return {
    ok: true,
    data: {
      token,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        correo: usuario.correo.trim().toLowerCase(),
        rol: usuario.rol,
        es_peluquero: usuario.es_peluquero,
      },
    },
  };
}

export interface VerifiedTenantSession {
  negocioId: string;
  usuario: UsuarioAutenticadoPublico;
}

/**
 * Valida la sesión actual desde el JWT de la cookie verificando firma, expiración,
 * rol permitido, coincidencia estricta con `tenant.id` y vigencia del usuario en BD.
 */
export async function obtenerSesionUsuarioNegocio(
  env: EnvBindings,
  tenant: NegocioTenant,
  jwtToken: string | undefined,
): Promise<AuthResult<VerifiedTenantSession>> {
  if (!jwtToken) {
    return {
      ok: false,
      status: 401,
      error: 'No hay una sesión activa.',
    };
  }

  const claims = await verifySessionJwt(jwtToken, env.JWT_SECRET);
  if (!claims) {
    return {
      ok: false,
      status: 401,
      error: 'La sesión es inválida o expiró.',
      clearCookie: true,
    };
  }

  if (claims.rol === 'super_admin') {
    return {
      ok: false,
      status: 403,
      error: 'Acceso no permitido en el portal del negocio.',
      clearCookie: true,
    };
  }

  if (!claims.negocio_id || claims.negocio_id !== tenant.id) {
    return {
      ok: false,
      status: 403,
      error: 'La sesión no corresponde a este negocio.',
      clearCookie: true,
    };
  }

  const usuario = await buscarUsuarioPorId(env, claims.sub);
  if (!usuario) {
    return {
      ok: false,
      status: 401,
      error: 'Usuario no encontrado.',
      clearCookie: true,
    };
  }

  if (usuario.rol === 'super_admin' || usuario.negocio_id !== tenant.id) {
    return {
      ok: false,
      status: 403,
      error: 'El usuario no pertenece a este negocio.',
      clearCookie: true,
    };
  }

  if (usuario.rol !== claims.rol) {
    return {
      ok: false,
      status: 401,
      error: 'La sesión quedó desactualizada. Iniciá sesión nuevamente.',
      clearCookie: true,
    };
  }

  if (!usuario.activo) {
    return {
      ok: false,
      status: 403,
      error: 'Tu usuario se encuentra desactivado.',
      clearCookie: true,
    };
  }

  return {
    ok: true,
    data: {
      negocioId: claims.negocio_id,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        correo: usuario.correo.trim().toLowerCase(),
        rol: usuario.rol,
        es_peluquero: usuario.es_peluquero,
      },
    },
  };
}
