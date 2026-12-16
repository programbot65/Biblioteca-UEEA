import crypto from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;

/**
 * Genera un hash scrypt con sal aleatoria.
 * Formato: scrypt$N$r$p$sal$hash (base64url).
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM
  });

  return [
    'scrypt',
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString('base64url'),
    derived.toString('base64url')
  ].join('$');
}

/**
 * Verifica una contraseña contra un hash scrypt en tiempo constante.
 */
export function verificarPassword(password, almacenado) {
  try {
    if (typeof almacenado !== 'string') return false;
    const partes = almacenado.split('$');
    if (partes.length !== 6 || partes[0] !== 'scrypt') return false;

    const n = Number.parseInt(partes[1], 10);
    const r = Number.parseInt(partes[2], 10);
    const p = Number.parseInt(partes[3], 10);
    if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
    if (n < 1024 || n > 1048576 || r < 1 || p < 1) return false;

    const salt = Buffer.from(partes[4], 'base64url');
    const esperado = Buffer.from(partes[5], 'base64url');
    if (salt.length < 8 || esperado.length < 16) return false;

    const calculado = crypto.scryptSync(String(password), salt, esperado.length, {
      N: n,
      r,
      p,
      maxmem: SCRYPT_MAXMEM
    });

    return calculado.length === esperado.length && crypto.timingSafeEqual(calculado, esperado);
  } catch {
    return false;
  }
}

export function generarToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function compararSeguro(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

/**
 * Código público de préstamo con 96 bits aleatorios.
 * Ejemplo: PR-20261215-A1B2C3D4E5F60718293A4B5C.
 */
export function generarCodigoPrestamo(fechaISO = new Date().toISOString().slice(0, 10).replaceAll('-', '')) {
  const compacta = String(fechaISO).replaceAll('-', '');
  const aleatorio = crypto.randomBytes(12).toString('hex').toUpperCase();
  return `PR-${compacta}-${aleatorio}`;
}

export function generarSolicitudId() {
  return crypto.randomUUID();
}

let hashFicticio = null;

/**
 * Se usa cuando el usuario no existe para reducir diferencias de tiempo.
 */
export function verificarPasswordFicticia(password) {
  if (!hashFicticio) hashFicticio = hashPassword(generarToken(24));
  verificarPassword(password, hashFicticio);
  return false;
}
