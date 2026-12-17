import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { obtenerDb } from './conexion.js';

const carpetaActual = path.dirname(fileURLToPath(import.meta.url));
const rutaEsquema = path.join(carpetaActual, 'esquema.sql');

export const VERSION_ESQUEMA = 3;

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

function tieneColumna(db, tabla, columna) {
  return db
    .pragma(`table_info(${tabla})`)
    .some((fila) => fila.name === columna);
}

/**
 * Inicializa la base de datos y aplica migraciones incrementales sin borrar datos.
 * Una base creada con el esquema v1 se actualiza a v2 en la misma transacción.
 */
export function inicializarBase() {
  const db = obtenerDb();
  const versionAnterior = db.pragma('user_version', { simple: true });

  if (versionAnterior > VERSION_ESQUEMA) {
    throw new Error('La base de datos pertenece a una versión más nueva del sistema.');
  }

  const esquema = fs.readFileSync(rutaEsquema, 'utf8');

  const prepararBase = db.transaction(() => {
    // El esquema usa CREATE ... IF NOT EXISTS, por lo que es seguro reejecutarlo.
    db.exec(esquema);

    const insertarConfiguracion = db.prepare(
      'INSERT OR IGNORE INTO configuracion (clave, valor, descripcion) VALUES (?, ?, ?)'
    );

    if (!tieneColumna(db, 'estudiantes', 'nombres')) {
      db.exec('ALTER TABLE estudiantes ADD COLUMN nombres TEXT');
    }

    if (!tieneColumna(db, 'estudiantes', 'apellidos')) {
      db.exec('ALTER TABLE estudiantes ADD COLUMN apellidos TEXT');
    }

    // Migración v2 -> v3: datos bibliográficos adicionales del inventario.
    for (const columna of ['isbn', 'edicion', 'pais_ciudad', 'cdd', 'cut']) {
      if (!tieneColumna(db, 'libros', columna)) {
        db.exec(`ALTER TABLE libros ADD COLUMN ${columna} TEXT`);
      }
    }

    // Migración de datos v1: el nombre completo pasa a ser el campo "nombres".
    db.exec(`
      UPDATE estudiantes
         SET nombres = nombre
       WHERE nombres IS NULL OR trim(nombres) = ''
    `);

    for (const item of CONFIGURACION_INICIAL) {
      insertarConfiguracion.run(item.clave, item.valor, item.descripcion);
    }

    db.pragma(`user_version = ${VERSION_ESQUEMA}`);
  });

  prepararBase();

  fs.mkdirSync(path.join(config.storageDir, 'portadas'), { recursive: true });
  fs.mkdirSync(path.join(config.storageDir, 'documentos'), { recursive: true });
  fs.mkdirSync(path.join(config.storageDir, 'respaldos'), { recursive: true });

  return db;
}
