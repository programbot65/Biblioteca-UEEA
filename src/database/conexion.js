import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

let db = null;
let rutaAbierta = null;

export function abrirDb(ruta = config.dbPath) {
  const rutaResuelta = ruta === ':memory:' ? ruta : path.resolve(ruta);

  if (db) {
    if (rutaAbierta === rutaResuelta) return db;
    throw new Error('Ya hay una base de datos abierta en otra ruta. Ciérrala antes de abrir otra.');
  }

  if (rutaResuelta !== ':memory:') {
    fs.mkdirSync(path.dirname(rutaResuelta), { recursive: true });
  }

  db = new Database(rutaResuelta);
  rutaAbierta = rutaResuelta;
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');

  return db;
}

export function obtenerDb() {
  if (db) return db;
  return abrirDb(config.dbPath);
}

export function cerrarDb() {
  if (!db) return;
  db.close();
  db = null;
  rutaAbierta = null;
}
