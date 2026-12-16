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

export function listarCategoriasAdmin() {
  return obtenerDb()
    .prepare(`
      SELECT
        c.id,
        c.nombre,
        c.descripcion,
        c.creado_en,
        c.actualizado_en,
        COUNT(l.id) AS cantidad_libros,
        COALESCE(SUM(CASE WHEN l.activo = 1 THEN 1 ELSE 0 END), 0) AS cantidad_libros_activos
      FROM categorias c
      LEFT JOIN libros l ON l.categoria_id = c.id
      GROUP BY c.id
      ORDER BY c.nombre_normalizado ASC, c.id ASC
    `)
    .all();
}

export function obtenerCategoriaPorId(id) {
  return obtenerDb()
    .prepare(`
      SELECT id, nombre, nombre_normalizado, descripcion, creado_en, actualizado_en
      FROM categorias
      WHERE id = ?
    `)
    .get(id);
}

export function obtenerCategoriaPorNombreNormalizado(nombreNormalizado) {
  return obtenerDb()
    .prepare('SELECT id, nombre FROM categorias WHERE nombre_normalizado = ?')
    .get(nombreNormalizado);
}

export function crearCategoria({ nombre, nombreNormalizado, descripcion }) {
  const resultado = obtenerDb()
    .prepare(`
      INSERT INTO categorias (nombre, nombre_normalizado, descripcion)
      VALUES (?, ?, ?)
    `)
    .run(nombre, nombreNormalizado, descripcion ?? null);

  return Number(resultado.lastInsertRowid);
}

export function actualizarCategoria(id, { nombre, nombreNormalizado, descripcion }) {
  obtenerDb()
    .prepare(`
      UPDATE categorias
         SET nombre = ?, nombre_normalizado = ?, descripcion = ?, actualizado_en = datetime('now')
       WHERE id = ?
    `)
    .run(nombre, nombreNormalizado, descripcion ?? null, id);
}

export function eliminarCategoria(id) {
  obtenerDb().prepare('DELETE FROM categorias WHERE id = ?').run(id);
}

export function contarLibrosEnCategoria(id) {
  return obtenerDb()
    .prepare('SELECT COUNT(*) AS total FROM libros WHERE categoria_id = ?')
    .get(id).total;
}

export function contarLibrosActivosEnCategoria(id) {
  return obtenerDb()
    .prepare('SELECT COUNT(*) AS total FROM libros WHERE categoria_id = ? AND activo = 1')
    .get(id).total;
}
