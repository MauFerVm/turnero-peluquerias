const PBKDF2_ALGORITHM_TAG = 'pbkdf2_sha256';
// Límite máximo nativo soportado por Web Crypto en Cloudflare Workers (workerd)
const PBKDF2_ITERATIONS = 100_000;
const MIN_ALLOWED_ITERATIONS = 10_000;
const MAX_ALLOWED_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32; // 256 bits
const MAX_PASSWORD_LENGTH = 128;

// Hash PBKDF2 válido precalculado para mitigar ataques de enumeración por tiempo (timing attacks)
// cuando el correo consultado no existe en la base de datos.
const DUMMY_PASSWORD_HASH =
  'pbkdf2_sha256$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(base64Url: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(base64Url)) {
    return null;
  }

  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const paddingLength = (4 - (base64.length % 4)) % 4;
  const padded = base64 + '='.repeat(paddingLength);

  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

async function derivePbkdf2Bytes(
  plainPassword: string,
  salt: Uint8Array,
  iterations: number,
  keyLengthBytes: number,
): Promise<Uint8Array> {
  const passwordBytes = new Uint8Array(new TextEncoder().encode(plainPassword));
  const saltBuffer = new Uint8Array(salt);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passwordBytes,
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltBuffer,
      iterations,
    },
    keyMaterial,
    keyLengthBytes * 8,
  );

  return new Uint8Array(derivedBits);
}

/**
 * Genera un hash PBKDF2-HMAC-SHA256 con sal aleatoria única de 16 bytes,
 * 100 % compatible con Web Crypto en Cloudflare Workers y Node.js.
 * Formato resultante: `pbkdf2_sha256$<iteraciones>$<sal_b64url>$<hash_b64url>`
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  if (!plainPassword || plainPassword.length > MAX_PASSWORD_LENGTH) {
    throw new Error('La contraseña debe tener entre 1 y 128 caracteres.');
  }

  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);

  const derived = await derivePbkdf2Bytes(
    plainPassword,
    salt,
    PBKDF2_ITERATIONS,
    KEY_BYTES,
  );

  return `${PBKDF2_ALGORITHM_TAG}$${PBKDF2_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(derived)}`;
}

/**
 * Verifica una contraseña en texto plano contra un hash almacenado usando
 * comparación en tiempo constante. Devuelve `false` ante hashes malformados.
 */
export async function verifyPassword(
  plainPassword: string,
  storedHash: string,
): Promise<boolean> {
  if (!plainPassword || plainPassword.length > MAX_PASSWORD_LENGTH || !storedHash) {
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 4) {
    return false;
  }

  const [algorithm, iterationsRaw, saltB64, expectedHashB64] = parts;
  if (algorithm !== PBKDF2_ALGORITHM_TAG || !iterationsRaw || !saltB64 || !expectedHashB64) {
    return false;
  }

  if (!/^\d+$/.test(iterationsRaw)) {
    return false;
  }

  const iterations = Number(iterationsRaw);
  if (
    !Number.isSafeInteger(iterations) ||
    iterations < MIN_ALLOWED_ITERATIONS ||
    iterations > MAX_ALLOWED_ITERATIONS
  ) {
    return false;
  }

  const salt = base64UrlToBytes(saltB64);
  const expectedHash = base64UrlToBytes(expectedHashB64);
  if (!salt || !expectedHash || salt.length < 16 || expectedHash.length !== KEY_BYTES) {
    return false;
  }

  try {
    const derived = await derivePbkdf2Bytes(
      plainPassword,
      salt,
      iterations,
      expectedHash.length,
    );
    return timingSafeEqualBytes(derived, expectedHash);
  } catch {
    return false;
  }
}

/**
 * Ejecuta una derivación PBKDF2 descartable cuando el usuario no existe,
 * equiparando tiempos de respuesta frente a intentos con correos inexistentes.
 */
export async function verifyDummyPassword(plainPassword: string): Promise<void> {
  const safeInput = plainPassword.slice(0, MAX_PASSWORD_LENGTH) || 'dummy';
  await verifyPassword(safeInput, DUMMY_PASSWORD_HASH);
}
