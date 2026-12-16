import { obtenerDb } from '../database/conexion.js';

const ESTADOS_VISIBLES = "('disponible', 'prestado', 'mantenimiento')";

export function listarEjemplaresPublicosPorLibro(libroId) {
  return obtenerDb()
    .prepare(`
      SELECT id, codigo, estado
      FROM ejemplares
      WHERE libro_id = ? AND estado IN ${ESTADOS_VISIBLES}
      ORDER BY id ASC
    `)
    .all(libroId);
}

export function listarEjemplaresAdminPorLibro(libroId) {
  return obtenerDb()
    .prepare(`
      SELECT
        e.id,
        e.libro_id,
        e.codigo,
        e.estado,
        e.creado_en,
        e.actualizado_en,
        p.id AS prestamo_id,
        p.codigo AS prestamo_codigo,
        p.fecha_limite AS prestamo_fecha_limite,
        s.nombres AS estudiante_nombres,
        s.apellidos AS estudiante_apellidos,
        s.nombre AS estudiante_nombre
      FROM ejemplares e
      LEFT JOIN prestamos p ON p.ejemplar_id = e.id AND p.estado = 'activo'
      LEFT JOIN estudiantes s ON s.id = p.estudiante_id
      WHERE e.libro_id = ?
      ORDER BY e.id ASC
    `)
    .all(libroId);
}

export function obtenerEjemplarPorId(id) {
  return obtenerDb()
    .prepare(`
      SELECT id, libro_id, codigo, estado, creado_en, actualizado_en
      FROM ejemplares
      WHERE id = ?
    `)
    .get(id);
}

export function obtenerEjemplarConPrestamoActivo(id) {
  return obtenerDb()
    .prepare(`
      SELECT
        e.id,
        e.libro_id,
        e.codigo,
        e.estado,
        p.id AS prestamo_id,
        p.codigo AS prestamo_codigo
      FROM ejemplares e
      LEFT JOIN prestamos p ON p.ejemplar_id = e.id AND p.estado = 'activo'
      WHERE e.id = ?
    `)
    .get(id);
}

export function existeCodigoEjemplar(codigo, excluirId = null) {
  const fila = excluirId
    ? obtenerDb()
        .prepare('SELECT id FROM ejemplares WHERE codigo = ? COLLATE NOCASE AND id != ?')
        .get(codigo, excluirId)
    : obtenerDb()
        .prepare('SELECT id FROM ejemplares WHERE codigo = ? COLLATE NOCASE')
        .get(codigo);

  return Boolean(fila);
}

export function crearEjemplar({ libroId, codigo, estado }) {
  const resultado = obtenerDb()
    .prepare('INSERT INTO ejemplares (libro_id, codigo, estado) VALUES (?, ?, ?)')
    .run(libroId, codigo, estado);

  return Number(resultado.lastInsertRowid);
}

export function actualizarEjemplar(id, { codigo, estado }) {
  obtenerDb()
    .prepare(`
      UPDATE ejemplares
         SET codigo = ?, estado = ?, actualizado_en = datetime('now')
       WHERE id = ?
    `)
    .run(codigo, estado, id);
}

export function actualizarEstadoEjemplar(id, estado) {
  obtenerDb()
    .prepare("UPDATE ejemplares SET estado = ?, actualizado_en = datetime('now') WHERE id = ?")
    .run(estado, id);
}

export function eliminarEjemplar(id) {
  obtenerDb().prepare('DELETE FROM ejemplares WHERE id = ?').run(id);
}

export function contarEjemplaresDeLibro(libroId) {
  return obtenerDb()
    .prepare(`
      SELECT
        COUNT(CASE WHEN estado IN ${ESTADOS_VISIBLES} THEN 1 END) AS total,
        COALESCE(SUM(CASE WHEN estado = 'disponible' THEN 1 ELSE 0 END), 0) AS disponibles,
        COALESCE(SUM(CASE WHEN estado = 'prestado' THEN 1 ELSE 0 END), 0) AS prestados,
        COALESCE(SUM(CASE WHEN estado = 'mantenimiento' THEN 1 ELSE 0 END), 0) AS mantenimiento,
        COALESCE(SUM(CASE WHEN estado = 'baja' THEN 1 ELSE 0 END), 0) AS baja
      FROM ejemplares
      WHERE libro_id = ?
    `)
    .get(libroId);
}

export function ejemplarTienePrestamos(id) {
  return Boolean(
    obtenerDb().prepare('SELECT id FROM prestamos WHERE ejemplar_id = ? LIMIT 1').get(id)
  );
}

export function obtenerEjemplarDisponibleParaLibro(libroId) {
  return obtenerDb()
    .prepare(`
      SELECT id, libro_id, codigo, estado
      FROM ejemplares
      WHERE libro_id = ? AND estado = 'disponible'
      ORDER BY id ASC
      LIMIT 1
    `)
    .get(libroId);
}
