import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const carpetaActual = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(carpetaActual, '..');

dotenv.config({ path: path.join(raiz, '.env'), quiet: true });

function resolverRuta(valor, valorPorDefecto) {
  const ruta = (valor ?? '').trim() || valorPorDefecto;
  if (ruta === ':memory:') return ruta;
  return path.isAbsolute(ruta) ? ruta : path.resolve(raiz, ruta);
}

function resolverStorage(valor) {
  const ruta = (valor ?? '').trim() || './storage';
  return path.isAbsolute(ruta) ? ruta : path.resolve(raiz, ruta);
}

let storageDirActual = resolverStorage(process.env.STORAGE_DIR);

const puerto = Number.parseInt(process.env.PORT ?? '3000', 10);
const sesionHoras = Number.parseInt(process.env.SESION_HORAS ?? '8', 10);

export const config = Object.freeze({
  raiz,
  entorno: process.env.NODE_ENV?.trim() || 'development',
  puerto: Number.isInteger(puerto) && puerto > 0 && puerto <= 65535 ? puerto : 3000,
  host: process.env.HOST?.trim() || '127.0.0.1',
  dbPath: resolverRuta(process.env.DB_PATH, './storage/biblioteca.db'),
  get storageDir() {
    return storageDirActual;
  },
  zonaHoraria: process.env.ZONA_HORARIA?.trim() || 'America/Guayaquil',
  sesionHoras: Number.isInteger(sesionHoras) && sesionHoras > 0 && sesionHoras <= 24 ? sesionHoras : 8,
  cookieSegura: process.env.COOKIE_SECURE === '1'
});

/**
 * Permite a las pruebas aislar portadas y documentos en una carpeta temporal.
 * No se usa en producción ni se expone por HTTP.
 */
export function establecerStorageDir(ruta) {
  storageDirActual = ruta === ':memory:' ? ruta : path.resolve(ruta);
}

export function obtenerStorageDirPorDefecto() {
  return resolverStorage(process.env.STORAGE_DIR);
}

export const NOMBRE_COOKIE_SESION = 'ueea_admin_sesion';
