import { obtenerDb } from '../database/conexion.js';

export function obtenerConfiguracion() {
  const filas = obtenerDb()
    .prepare('SELECT clave, valor FROM configuracion ORDER BY clave')
    .all();

  return Object.fromEntries(filas.map((fila) => [fila.clave, fila.valor]));
}
