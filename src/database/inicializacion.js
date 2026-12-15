import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { obtenerDb } from './conexion.js';

const carpetaActual = path.dirname(fileURLToPath(import.meta.url));
const rutaEsquema = path.join(carpetaActual, 'esquema.sql');

const CONFIGURACION_INICIAL = [
  {
    clave: 'max_libros_por_estudiante',
    valor: '3',
    descripcion: 'Máximo de préstamos activos por estudiante'
  },
  {
    clave: 'dias_prestamo',
    valor: '7',
    descripcion: 'Días de duración de cada préstamo'
  },
  {
    clave: 'renovacion_permitida',
    valor: '1',
    descripcion: 'Permitir renovaciones (1 = sí, 0 = no)'
  },
  {
    clave: 'max_renovaciones',
    valor: '1',
    descripcion: 'Número máximo de renovaciones por préstamo'
  },
  {
    clave: 'dias_renovacion',
    valor: '7',
    descripcion: 'Días que se suman en cada renovación'
  },
  {
    clave: 'bloquear_vencidos',
    valor: '1',
    descripcion: 'Bloquear nuevos préstamos si el estudiante tiene préstamos vencidos'
  }
];

export function inicializarBase() {
  const db = obtenerDb();
  const version = db.pragma('user_version', { simple: true });

  if (version > 1) {
    throw new Error('La base de datos pertenece a una versión más nueva del sistema.');
  }

  const esquema = fs.readFileSync(rutaEsquema, 'utf8');
  db.exec(esquema);

  const insertar = db.prepare(
    'INSERT OR IGNORE INTO configuracion (clave, valor, descripcion) VALUES (?, ?, ?)'
  );

  const guardarConfiguracion = db.transaction(() => {
    for (const item of CONFIGURACION_INICIAL) {
      insertar.run(item.clave, item.valor, item.descripcion);
    }
  });

  guardarConfiguracion();

  fs.mkdirSync(path.join(config.storageDir, 'portadas'), { recursive: true });
  fs.mkdirSync(path.join(config.storageDir, 'documentos'), { recursive: true });
  fs.mkdirSync(path.join(config.storageDir, 'respaldos'), { recursive: true });

  return db;
}
