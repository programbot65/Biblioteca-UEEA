import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { establecerStorageDir, obtenerStorageDirPorDefecto } from '../src/config.js';
import { abrirDb, cerrarDb } from '../src/database/conexion.js';
import { VERSION_ESQUEMA, inicializarBase } from '../src/database/inicializacion.js';

/**
 * Crea una base con el esquema v1 y un estudiante antiguo para comprobar que
 * las migraciones incrementales (v1 -> v2 -> v3) no pierden datos.
 */
function crearBaseV1(rutaBase) {
  const db = abrirDb(rutaBase);

  db.exec(`
    CREATE TABLE estudiantes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cedula TEXT NOT NULL UNIQUE,
      nombre TEXT NOT NULL,
      nombre_normalizado TEXT NOT NULL,
      curso TEXT NOT NULL,
      curso_normalizado TEXT NOT NULL,
      creado_en TEXT NOT NULL DEFAULT (datetime('now')),
      actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
    );

    INSERT INTO estudiantes (cedula, nombre, nombre_normalizado, curso, curso_normalizado)
    VALUES ('1710034065', 'Estudiante Antiguo', 'estudiante antiguo', '1.º de Bachillerato', '1. bachillerato');

    PRAGMA user_version = 1;
  `);
}

test('una base v1 se migra a la versión actual sin perder datos y la migración es idempotente', (t) => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'biblioteca-ueea-migracion-'));
  const rutaBase = path.join(carpeta, 'v1.db');
  const storageDir = path.join(carpeta, 'storage');

  establecerStorageDir(storageDir);

  t.after(() => {
    try {
      cerrarDb();
    } catch {
      // La conexión ya pudo haberse cerrado dentro de la prueba.
    }
    establecerStorageDir(obtenerStorageDirPorDefecto());
    fs.rmSync(carpeta, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  crearBaseV1(rutaBase);
  assert.equal(abrirDb(rutaBase).pragma('user_version', { simple: true }), 1);

  inicializarBase();

  const db = abrirDb(rutaBase);
  assert.equal(db.pragma('user_version', { simple: true }), VERSION_ESQUEMA);
  assert.equal(VERSION_ESQUEMA, 3);

  const columnas = db.pragma('table_info(estudiantes)').map((columna) => columna.name);
  assert.ok(columnas.includes('nombres'));
  assert.ok(columnas.includes('apellidos'));

  const columnasLibros = db.pragma('table_info(libros)').map((columna) => columna.name);
  for (const columna of ['isbn', 'edicion', 'pais_ciudad', 'cdd', 'cut']) {
    assert.ok(columnasLibros.includes(columna), `Debe existir libros.${columna}.`);
  }

  const estudiante = db
    .prepare('SELECT cedula, nombres, apellidos, nombre, curso FROM estudiantes WHERE cedula = ?')
    .get('1710034065');
  assert.deepEqual(estudiante, {
    cedula: '1710034065',
    nombres: 'Estudiante Antiguo',
    apellidos: null,
    nombre: 'Estudiante Antiguo',
    curso: '1.º de Bachillerato'
  });

  const tablaHistorial = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'historial_movimientos'")
    .get();
  assert.ok(tablaHistorial, 'Debe existir la tabla historial_movimientos.');

  const reglas = db.prepare('SELECT clave, valor FROM configuracion ORDER BY clave').all();
  assert.deepEqual(reglas, [
    { clave: 'bloquear_vencidos', valor: '1' },
    { clave: 'dias_prestamo', valor: '7' },
    { clave: 'dias_renovacion', valor: '7' },
    { clave: 'max_libros_por_estudiante', valor: '3' },
    { clave: 'max_renovaciones', valor: '1' },
    { clave: 'renovacion_permitida', valor: '1' }
  ]);

  for (const subcarpeta of ['portadas', 'documentos', 'respaldos']) {
    assert.ok(fs.existsSync(path.join(storageDir, subcarpeta)), `Debe existir storage/${subcarpeta}.`);
  }

  // Ejecutar la inicialización otra vez no duplica datos ni falla.
  inicializarBase();
  assert.equal(db.pragma('user_version', { simple: true }), VERSION_ESQUEMA);
  assert.equal(db.prepare('SELECT COUNT(*) AS total FROM estudiantes').get().total, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS total FROM configuracion').get().total, 6);
  assert.equal(
    db.prepare('SELECT nombres FROM estudiantes WHERE cedula = ?').get('1710034065').nombres,
    'Estudiante Antiguo'
  );
});
