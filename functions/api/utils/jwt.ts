import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { jwtVerify, SignJWT } from 'jose';
import type { RolUsuario } from '../../../shared/schemas/auth';
import type { ApiEnv } from '../types';

export const AUTH_COOKIE_NAME = 'turnero_session';
const SESSION_DURATION_SECONDS = 60 * 60 * 24; // 24 horas
const MIN_JWT_SECRET_LENGTH = 32;

export interface SessionJwtClaims {
  sub: string;
  negocio_id: string | null;
  rol: RolUsuario;
  es_peluquero: boolean;
}

function encodeJwtSecret(jwtSecret: string | undefined): Uint8Array {
  if (!jwtSecret || jwtSecret.trim().length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET no está configurado o tiene menos de ${MIN_JWT_SECRET_LENGTH} caracteres.`,
    );
  }
  return new TextEncoder().encode(jwtSecret);
}

/**
 * Determina si la cookie debe llevar el atributo `Secure`.
 * - Obligatorio (`true`) en toda conexión HTTPS y en cualquier dominio de producción.
 * - Solo se omite (`false`) en desarrollo local sobre HTTP plano (`localhost`,
 *   `127.0.0.1`, `[::1]`, `*.localhost`, `*.turnero.local`).
 */
export function debeUsarCookieSecure(req: Request): boolean {
  const forwardedProto = req.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();

  if (forwardedProto === 'https') {
    return true;
  }

  const url = new URL(req.url);
  if (url.protocol === 'https:') {
    return true;
  }

  const rawHost =
    req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.hostname;
  const hostSinPuerto =
    rawHost.split(',')[0]?.trim().toLowerCase().replace(/:\d+$/, '') ?? '';

  const esHostLocal =
    hostSinPuerto === 'localhost' ||
    hostSinPuerto === '127.0.0.1' ||
    hostSinPuerto === '[::1]' ||
    hostSinPuerto.endsWith('.localhost') ||
    hostSinPuerto.endsWith('.turnero.local');

  return !(url.protocol === 'http:' && esHostLocal);
}

export async function signSessionJwt(
  claims: SessionJwtClaims,
  jwtSecret: string | undefined,
): Promise<string> {
  const secretKey = encodeJwtSecret(jwtSecret);

  return new SignJWT({
    negocio_id: claims.negocio_id,
    rol: claims.rol,
    es_peluquero: claims.es_peluquero,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(secretKey);
}

export async function verifySessionJwt(
  token: string,
  jwtSecret: string | undefined,
): Promise<SessionJwtClaims | null> {
  const secretKey = encodeJwtSecret(jwtSecret);

  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ['HS256'],
    });

    const sub = typeof payload.sub === 'string' ? payload.sub : null;
    const rol = payload.rol;
    const negocioId =
      payload.negocio_id === null || typeof payload.negocio_id === 'string'
        ? payload.negocio_id
        : undefined;
    const esPeluquero =
      typeof payload.es_peluquero === 'boolean' ? payload.es_peluquero : null;

    const esRolValido =
      rol === 'admin' || rol === 'peluquero' || rol === 'super_admin';

    if (!sub || !esRolValido || negocioId === undefined || esPeluquero === null) {
      return null;
    }

    return {
      sub,
      negocio_id: negocioId,
      rol,
      es_peluquero: esPeluquero,
    };
  } catch {
    return null;
  }
}

export function setSessionCookie(c: Context<ApiEnv>, jwtToken: string): void {
  setCookie(c, AUTH_COOKIE_NAME, jwtToken, {
    httpOnly: true,
    secure: debeUsarCookieSecure(c.req.raw),
    sameSite: 'Strict',
    path: '/',
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export function getSessionCookie(c: Context<ApiEnv>): string | undefined {
  return getCookie(c, AUTH_COOKIE_NAME);
}

export function clearSessionCookie(c: Context<ApiEnv>): void {
  deleteCookie(c, AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: debeUsarCookieSecure(c.req.raw),
    sameSite: 'Strict',
    path: '/',
  });
}
