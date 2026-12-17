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
      OR c.nombre_normalizado LIKE ? ESCAPE '\\'
    )`);
    parametros.push(patron, patron, patron, patron);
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
      JOIN categorias c ON c.id = l.categoria_id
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
        l.isbn,
        l.edicion,
        l.pais_ciudad,
        l.cdd,
        l.cut,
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

/* ------------------------------------------------------------------ */
/* Consultas del panel administrativo                                  */
/* ------------------------------------------------------------------ */

const SELECT_ADMIN = `
  SELECT
    l.id,
    l.codigo,
    l.titulo,
    l.titulo_normalizado,
    l.autor,
    l.autor_normalizado,
    l.editorial,
    l.anio_publicacion,
    l.descripcion,
    l.isbn,
    l.edicion,
    l.pais_ciudad,
    l.cdd,
    l.cut,
    l.categoria_id,
    c.nombre AS categoria_nombre,
    l.portada_ruta,
    l.documento_ruta,
    l.documento_nombre,
    l.documento_mime,
    l.documento_tamano,
    l.activo,
    l.creado_en,
    l.actualizado_en,
    COUNT(CASE WHEN e.estado IN ${ESTADOS_EJEMPLAR} THEN 1 END) AS ejemplares_totales,
    COALESCE(SUM(CASE WHEN e.estado = 'disponible' THEN 1 ELSE 0 END), 0) AS ejemplares_disponibles,
    COALESCE(SUM(CASE WHEN e.estado = 'prestado' THEN 1 ELSE 0 END), 0) AS ejemplares_prestados,
    COALESCE(SUM(CASE WHEN e.estado = 'mantenimiento' THEN 1 ELSE 0 END), 0) AS ejemplares_mantenimiento,
    COALESCE(SUM(CASE WHEN e.estado = 'baja' THEN 1 ELSE 0 END), 0) AS ejemplares_baja
  FROM libros l
  JOIN categorias c ON c.id = l.categoria_id
  LEFT JOIN ejemplares e ON e.libro_id = l.id
`;

function construirFiltrosAdmin({ busqueda, categoriaId, estado }) {
  const condiciones = [];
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

  if (estado === 'activos') condiciones.push('l.activo = 1');
  if (estado === 'inactivos') condiciones.push('l.activo = 0');

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  return { where, parametros };
}

export function listarLibrosAdmin({ busqueda, categoriaId, estado, limite, offset }) {
  const { where, parametros } = construirFiltrosAdmin({ busqueda, categoriaId, estado });

  return obtenerDb()
    .prepare(`
      ${SELECT_ADMIN}
      ${where}
      GROUP BY l.id, c.id
      ORDER BY l.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...parametros, limite, offset);
}

export function contarLibrosAdmin({ busqueda, categoriaId, estado }) {
  const { where, parametros } = construirFiltrosAdmin({ busqueda, categoriaId, estado });

  return obtenerDb()
    .prepare(`SELECT COUNT(*) AS total FROM libros l ${where}`)
    .get(...parametros).total;
}

export function obtenerLibroAdminPorId(id) {
  return obtenerDb()
    .prepare(`
      ${SELECT_ADMIN}
      WHERE l.id = ?
      GROUP BY l.id, c.id
    `)
    .get(id);
}

export function obtenerLibroParaPrestamo(id) {
  return obtenerDb()
    .prepare(`
      SELECT
        id, codigo, titulo, autor, activo,
        documento_ruta, documento_nombre, documento_mime, documento_tamano
      FROM libros
      WHERE id = ?
    `)
    .get(id);
}

export function obtenerDocumentoLibro(id) {
  return obtenerDb()
    .prepare(`
      SELECT
        id, titulo, activo,
        documento_ruta, documento_nombre, documento_mime, documento_tamano
      FROM libros
      WHERE id = ?
    `)
    .get(id);
}

export function existeCodigoLibro(codigo, excluirId = null) {
  const fila = excluirId
    ? obtenerDb()
        .prepare('SELECT id FROM libros WHERE codigo = ? COLLATE NOCASE AND id != ?')
        .get(codigo, excluirId)
    : obtenerDb()
        .prepare('SELECT id FROM libros WHERE codigo = ? COLLATE NOCASE')
        .get(codigo);

  return Boolean(fila);
}

export function buscarLibroPorTituloAutor(tituloNormalizado, autorNormalizado) {
  return (
    obtenerDb()
      .prepare('SELECT id FROM libros WHERE titulo_normalizado = ? AND autor_normalizado = ? LIMIT 1')
      .get(tituloNormalizado, autorNormalizado) ?? null
  );
}

export function listarLibrosPorIsbn(isbn) {
  return obtenerDb().prepare('SELECT id, titulo, autor FROM libros WHERE isbn = ?').all(isbn);
}

export function crearLibro({
  codigo,
  titulo,
  tituloNormalizado,
  autor,
  autorNormalizado,
  editorial,
  anioPublicacion,
  descripcion,
  isbn,
  edicion,
  paisCiudad,
  cdd,
  cut,
  categoriaId
}) {
  const resultado = obtenerDb()
    .prepare(`
      INSERT INTO libros (
        codigo, titulo, titulo_normalizado, autor, autor_normalizado,
        editorial, anio_publicacion, descripcion, isbn, edicion, pais_ciudad, cdd, cut,
        categoria_id, activo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `)
    .run(
      codigo,
      titulo,
      tituloNormalizado,
      autor,
      autorNormalizado,
      editorial,
      anioPublicacion,
      descripcion,
      isbn,
      edicion,
      paisCiudad,
      cdd,
      cut,
      categoriaId
    );

  return Number(resultado.lastInsertRowid);
}

export function actualizarLibro(
  id,
  {
    codigo,
    titulo,
    tituloNormalizado,
    autor,
    autorNormalizado,
    editorial,
    anioPublicacion,
    descripcion,
    isbn,
    edicion,
    paisCiudad,
    cdd,
    cut,
    categoriaId
  }
) {
  obtenerDb()
    .prepare(`
      UPDATE libros
         SET codigo = ?,
             titulo = ?,
             titulo_normalizado = ?,
             autor = ?,
             autor_normalizado = ?,
             editorial = ?,
             anio_publicacion = ?,
             descripcion = ?,
             isbn = ?,
             edicion = ?,
             pais_ciudad = ?,
             cdd = ?,
             cut = ?,
             categoria_id = ?,
             actualizado_en = datetime('now')
       WHERE id = ?
    `)
    .run(
      codigo,
      titulo,
      tituloNormalizado,
      autor,
      autorNormalizado,
      editorial,
      anioPublicacion,
      descripcion,
      isbn,
      edicion,
      paisCiudad,
      cdd,
      cut,
      categoriaId,
      id
    );
}

export function actualizarActivoLibro(id, activo) {
  obtenerDb()
    .prepare("UPDATE libros SET activo = ?, actualizado_en = datetime('now') WHERE id = ?")
    .run(activo ? 1 : 0, id);
}

export function actualizarPortadaLibro(id, portadaRuta) {
  obtenerDb()
    .prepare(
      "UPDATE libros SET portada_ruta = ?, actualizado_en = datetime('now') WHERE id = ?"
    )
    .run(portadaRuta, id);
}

export function actualizarDocumentoLibro(id, { ruta, nombre, mime, tamano }) {
  obtenerDb()
    .prepare(`
      UPDATE libros
         SET documento_ruta = ?,
             documento_nombre = ?,
             documento_mime = ?,
             documento_tamano = ?,
             actualizado_en = datetime('now')
       WHERE id = ?
    `)
    .run(ruta, nombre, mime, tamano, id);
}

export function eliminarLibro(id) {
  obtenerDb().prepare('DELETE FROM libros WHERE id = ?').run(id);
}

export function libroTienePrestamos(id) {
  const fila = obtenerDb()
    .prepare(`
      SELECT p.id
      FROM prestamos p
      JOIN ejemplares e ON e.id = p.ejemplar_id
      WHERE e.libro_id = ?
      LIMIT 1
    `)
    .get(id);

  return Boolean(fila);
}

export function libroTienePrestamosActivos(id) {
  const fila = obtenerDb()
    .prepare(`
      SELECT p.id
      FROM prestamos p
      JOIN ejemplares e ON e.id = p.ejemplar_id
      WHERE e.libro_id = ? AND p.estado = 'activo'
      LIMIT 1
    `)
    .get(id);

  return Boolean(fila);
}

export function obtenerEjemplaresDeLibroParaBorrar(libroId) {
  return obtenerDb()
    .prepare('SELECT id, estado FROM ejemplares WHERE libro_id = ?')
    .all(libroId);
}
