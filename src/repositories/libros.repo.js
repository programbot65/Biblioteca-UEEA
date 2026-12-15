import { obtenerDb } from '../database/conexion.js';
import { escaparLike } from '../utils/texto.js';

// Los ejemplares dados de baja no cuentan ni como total ni como disponibles.
const ESTADOS_EJEMPLAR = "('disponible', 'prestado', 'mantenimiento')";

const ORDEN_SQL = {
  titulo: 'l.titulo_normalizado ASC, l.id ASC',
  autor: 'l.autor_normalizado ASC, l.titulo_normalizado ASC, l.id ASC',
  recientes: 'l.creado_en DESC, l.id DESC'
};

function construirFiltros({ busqueda, categoriaId, soloDisponibles }) {
  const condiciones = ['l.activo = 1'];
  const parametros = [];

  if (busqueda) {
    const patron = `%${escaparLike(busqueda)}%`;
    condiciones.push(`(
      l.titulo_normalizado LIKE ? ESCAPE '\\'
      OR l.autor_normalizado LIKE ? ESCAPE '\\'
      OR l.codigo LIKE ? ESCAPE '\\'
    )`);
    parametros.push(patron, patron, patron);
  }

  if (categoriaId) {
    condiciones.push('l.categoria_id = ?');
    parametros.push(categoriaId);
  }

  const having = soloDisponibles
    ? "HAVING COALESCE(SUM(CASE WHEN e.estado = 'disponible' THEN 1 ELSE 0 END), 0) > 0"
    : '';

  return { condiciones, parametros, having };
}

export function listarLibros({ busqueda, categoriaId, soloDisponibles, orden, limite, offset }) {
  const { condiciones, parametros, having } = construirFiltros({
    busqueda,
    categoriaId,
    soloDisponibles
  });

  const sql = `
    SELECT
      l.id,
      l.codigo,
      l.titulo,
      l.autor,
      l.editorial,
      l.anio_publicacion,
      c.id AS categoria_id,
      c.nombre AS categoria_nombre,
      COUNT(e.id) AS ejemplares_totales,
      COALESCE(SUM(CASE WHEN e.estado = 'disponible' THEN 1 ELSE 0 END), 0) AS ejemplares_disponibles
    FROM libros l
    JOIN categorias c ON c.id = l.categoria_id
    LEFT JOIN ejemplares e ON e.libro_id = l.id AND e.estado IN ${ESTADOS_EJEMPLAR}
    WHERE ${condiciones.join(' AND ')}
    GROUP BY l.id, c.id
    ${having}
    ORDER BY ${ORDEN_SQL[orden]}
    LIMIT ? OFFSET ?
  `;

  return obtenerDb().prepare(sql).all(...parametros, limite, offset);
}

export function contarLibros({ busqueda, categoriaId, soloDisponibles }) {
  const { condiciones, parametros, having } = construirFiltros({
    busqueda,
    categoriaId,
    soloDisponibles
  });

  const sql = `
    SELECT COUNT(*) AS total
    FROM (
      SELECT l.id
      FROM libros l
      LEFT JOIN ejemplares e ON e.libro_id = l.id AND e.estado IN ${ESTADOS_EJEMPLAR}
      WHERE ${condiciones.join(' AND ')}
      GROUP BY l.id
      ${having}
    ) AS filtrados
  `;

  return obtenerDb().prepare(sql).get(...parametros).total;
}

export function obtenerLibroPorId(id) {
  return obtenerDb()
    .prepare(`
      SELECT
        l.id,
        l.codigo,
        l.titulo,
        l.autor,
        l.editorial,
        l.anio_publicacion,
        l.descripcion,
        c.id AS categoria_id,
        c.nombre AS categoria_nombre,
        c.descripcion AS categoria_descripcion,
        COUNT(e.id) AS ejemplares_totales,
        COALESCE(SUM(CASE WHEN e.estado = 'disponible' THEN 1 ELSE 0 END), 0) AS ejemplares_disponibles
      FROM libros l
      JOIN categorias c ON c.id = l.categoria_id
      LEFT JOIN ejemplares e ON e.libro_id = l.id AND e.estado IN ${ESTADOS_EJEMPLAR}
      WHERE l.id = ? AND l.activo = 1
      GROUP BY l.id, c.id
    `)
    .get(id);
}

export function obtenerPortadaPorId(id) {
  return obtenerDb()
    .prepare('SELECT id, portada_ruta FROM libros WHERE id = ? AND activo = 1')
    .get(id);
}

export function obtenerResumenCatalogo() {
  return obtenerDb()
    .prepare(`
      SELECT
        (SELECT COUNT(*) FROM libros WHERE activo = 1) AS titulos,
        (SELECT COUNT(*)
           FROM ejemplares e
           JOIN libros l ON l.id = e.libro_id
          WHERE l.activo = 1 AND e.estado IN ${ESTADOS_EJEMPLAR}) AS ejemplares,
        (SELECT COUNT(*)
           FROM ejemplares e
           JOIN libros l ON l.id = e.libro_id
          WHERE l.activo = 1 AND e.estado = 'disponible') AS ejemplares_disponibles,
        (SELECT COUNT(DISTINCT categoria_id) FROM libros WHERE activo = 1) AS categorias
    `)
    .get();
}
