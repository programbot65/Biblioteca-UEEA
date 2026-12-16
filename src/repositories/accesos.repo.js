import { obtenerDb } from '../database/conexion.js';

export function crearOActualizarAcceso(prestamoId, tokenHash) {
  obtenerDb()
    .prepare(`
      INSERT INTO accesos_lectura (prestamo_id, token_hash, creado_en, ultimo_acceso, revocado_en)
      VALUES (?, ?, datetime('now'), NULL, NULL)
      ON CONFLICT(prestamo_id) DO UPDATE SET
        token_hash = excluded.token_hash,
        creado_en = datetime('now'),
        ultimo_acceso = NULL,
        revocado_en = NULL
    `)
    .run(prestamoId, tokenHash);
}

export function obtenerAccesoPorPrestamoId(prestamoId) {
  return obtenerDb()
    .prepare(`
      SELECT id, prestamo_id, token_hash, creado_en, ultimo_acceso, revocado_en
      FROM accesos_lectura
      WHERE prestamo_id = ?
    `)
    .get(prestamoId);
}

export function buscarAccesoPorTokenHash(tokenHash) {
  return obtenerDb()
    .prepare(`
      SELECT id, prestamo_id, token_hash, creado_en, ultimo_acceso, revocado_en
      FROM accesos_lectura
      WHERE token_hash = ?
    `)
    .get(tokenHash);
}

export function registrarUltimoAcceso(id) {
  obtenerDb()
    .prepare("UPDATE accesos_lectura SET ultimo_acceso = datetime('now') WHERE id = ?")
    .run(id);
}

export function revocarAccesoPorPrestamoId(prestamoId) {
  obtenerDb()
    .prepare(`
      UPDATE accesos_lectura
         SET revocado_en = datetime('now')
       WHERE prestamo_id = ? AND revocado_en IS NULL
    `)
    .run(prestamoId);
}
