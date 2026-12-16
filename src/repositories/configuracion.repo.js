import { obtenerDb } from '../database/conexion.js';

export function obtenerConfiguracion() {
  const filas = obtenerDb()
    .prepare('SELECT clave, valor FROM configuracion ORDER BY clave')
    .all();

  return Object.fromEntries(filas.map((fila) => [fila.clave, fila.valor]));
}

export function listarConfiguracionDetallada() {
  return obtenerDb()
    .prepare('SELECT clave, valor, descripcion, actualizado_en FROM configuracion ORDER BY clave')
    .all();
}

export function guardarConfiguracion(clave, valor) {
  obtenerDb()
    .prepare(`
      INSERT INTO configuracion (clave, valor, actualizado_en)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(clave) DO UPDATE SET
        valor = excluded.valor,
        actualizado_en = datetime('now')
    `)
    .run(clave, String(valor));
}
