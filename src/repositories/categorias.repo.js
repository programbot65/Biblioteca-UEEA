import { obtenerDb } from '../database/conexion.js';

/**
 * Devuelve únicamente las categorías que tienen al menos un título activo.
 * Es la lista que necesita el catálogo público para sus filtros.
 */
export function listarCategoriasConTitulosActivos() {
  return obtenerDb()
    .prepare(`
      SELECT
        c.id,
        c.nombre,
        c.descripcion,
        COUNT(l.id) AS cantidad_libros
      FROM categorias c
      JOIN libros l ON l.categoria_id = c.id AND l.activo = 1
      GROUP BY c.id
      ORDER BY c.nombre_normalizado ASC, c.id ASC
    `)
    .all();
}
