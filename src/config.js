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

const puerto = Number.parseInt(process.env.PORT ?? '3000', 10);
const sesionHoras = Number.parseInt(process.env.SESION_HORAS ?? '8', 10);

export const config = Object.freeze({
  raiz,
  entorno: process.env.NODE_ENV?.trim() || 'development',
  puerto: Number.isInteger(puerto) && puerto > 0 && puerto <= 65535 ? puerto : 3000,
  host: process.env.HOST?.trim() || '127.0.0.1',
  dbPath: resolverRuta(process.env.DB_PATH, './storage/biblioteca.db'),
  storageDir: resolverRuta(process.env.STORAGE_DIR, './storage'),
  zonaHoraria: process.env.ZONA_HORARIA?.trim() || 'America/Guayaquil',
  sesionHoras: Number.isInteger(sesionHoras) && sesionHoras > 0 && sesionHoras <= 24 ? sesionHoras : 8
});
