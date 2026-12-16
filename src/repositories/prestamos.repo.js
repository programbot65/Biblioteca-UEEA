import { obtenerDb } from '../database/conexion.js';
import { escaparLike } from '../utils/texto.js';

const SELECT_PRESTAMO = `
  SELECT
    p.id,
    p.codigo,
    p.solicitud_id,
    p.estudiante_id,
    p.ejemplar_id,
    p.fecha_prestamo,
    p.fecha_limite,
    p.estado,
    p.renovaciones,
    p.renovado_en,
    p.creado_en,
    p.actualizado_en,
    e.cedula AS estudiante_cedula,
    e.nombres AS estudiante_nombres,
    e.apellidos AS estudiante_apellidos,
    e.nombre AS estudiante_nombre,
    e.curso AS estudiante_curso,
    ej.codigo AS ejemplar_codigo,
    ej.estado AS ejemplar_estado,
    l.id AS libro_id,
    l.codigo AS libro_codigo,
    l.titulo AS libro_titulo,
    l.autor AS libro_autor,
    l.activo AS libro_activo,
    l.documento_ruta,
    l.documento_nombre,
    l.documento_mime,
    l.documento_tamano,
    d.fecha AS devolucion_fecha,
    d.observaciones AS devolucion_observaciones,
    d.registrado_por AS devolucion_registrado_por,
    acc.revocado_en AS acceso_revocado_en
  FROM prestamos p
  JOIN estudiantes e ON e.id = p.estudiante_id
  JOIN ejemplares ej ON ej.id = p.ejemplar_id
  JOIN libros l ON l.id = ej.libro_id
  LEFT JOIN devoluciones d ON d.prestamo_id = p.id
  LEFT JOIN accesos_lectura acc ON acc.prestamo_id = p.id
`;

export function obtenerPrestamoPorId(id) {
  return obtenerDb().prepare(`${SELECT_PRESTAMO} WHERE p.id = ?`).get(id);
}

export function buscarPrestamoPorCodigoYCedula(codigo, cedula) {
  return obtenerDb()
    .prepare(`${SELECT_PRESTAMO} WHERE p.codigo = ? COLLATE NOCASE AND e.cedula = ?`)
    .get(codigo, cedula);
}

export function buscarPrestamoPorSolicitudId(solicitudId) {
  return obtenerDb()
    .prepare(`${SELECT_PRESTAMO} WHERE p.solicitud_id = ?`)
    .get(solicitudId);
}

export function obtenerPrestamoActivoPorEstudianteYLibro(estudianteId, libroId) {
  return obtenerDb()
    .prepare(`
      SELECT p.id, p.codigo, p.fecha_limite, p.estado, ej.codigo AS ejemplar_codigo
      FROM prestamos p
      JOIN ejemplares ej ON ej.id = p.ejemplar_id
      WHERE p.estudiante_id = ? AND ej.libro_id = ? AND p.estado = 'activo'
      LIMIT 1
    `)
    .get(estudianteId, libroId);
}

export function contarPrestamosActivosPorEstudiante(estudianteId) {
  return obtenerDb()
    .prepare("SELECT COUNT(*) AS total FROM prestamos WHERE estudiante_id = ? AND estado = 'activo'")
    .get(estudianteId).total;
}

export function contarPrestamosVencidosPorEstudiante(estudianteId, hoy) {
  return obtenerDb()
    .prepare(`
      SELECT COUNT(*) AS total
      FROM prestamos
      WHERE estudiante_id = ? AND estado = 'activo' AND fecha_limite < ?
    `)
    .get(estudianteId, hoy).total;
}

export function listarPrestamosActivosDeEstudiante(estudianteId) {
  return obtenerDb()
    .prepare(`${SELECT_PRESTAMO} WHERE p.estudiante_id = ? AND p.estado = 'activo' ORDER BY p.fecha_limite ASC, p.id ASC`)
    .all(estudianteId);
}

export function existeCodigoPrestamo(codigo) {
  return Boolean(
    obtenerDb().prepare('SELECT id FROM prestamos WHERE codigo = ?').get(codigo)
  );
}

export function crearPrestamo({
  codigo,
  solicitudId = null,
  estudianteId,
  ejemplarId,
  fechaPrestamo,
  fechaLimite
}) {
  const resultado = obtenerDb()
    .prepare(`
      INSERT INTO prestamos (
        codigo, solicitud_id, estudiante_id, ejemplar_id,
        fecha_prestamo, fecha_limite, estado, renovaciones
      ) VALUES (?, ?, ?, ?, ?, ?, 'activo', 0)
    `)
    .run(codigo, solicitudId, estudianteId, ejemplarId, fechaPrestamo, fechaLimite);

  return Number(resultado.lastInsertRowid);
}

export function actualizarRenovacion(id, { fechaLimite, renovaciones, renovadoEn }) {
  obtenerDb()
    .prepare(`
      UPDATE prestamos
         SET fecha_limite = ?, renovaciones = ?, renovado_en = ?, actualizado_en = datetime('now')
       WHERE id = ?
    `)
    .run(fechaLimite, renovaciones, renovadoEn, id);
}

export function marcarPrestamoDevuelto(id) {
  obtenerDb()
    .prepare("UPDATE prestamos SET estado = 'devuelto', actualizado_en = datetime('now') WHERE id = ?")
    .run(id);
}

export function registrarDevolucion({
  prestamoId,
  fecha,
  observaciones = null,
  registradoPor = null
}) {
  const resultado = obtenerDb()
    .prepare(`
      INSERT INTO devoluciones (prestamo_id, fecha, observaciones, registrado_por)
      VALUES (?, ?, ?, ?)
    `)
    .run(prestamoId, fecha, observaciones, registradoPor);

  return Number(resultado.lastInsertRowid);
}

export function obtenerDevolucionPorPrestamoId(prestamoId) {
  return obtenerDb()
    .prepare(`
      SELECT d.id, d.prestamo_id, d.fecha, d.observaciones, d.registrado_por, d.creado_en,
             a.usuario AS registrado_por_usuario
      FROM devoluciones d
      LEFT JOIN administradores a ON a.id = d.registrado_por
      WHERE d.prestamo_id = ?
    `)
    .get(prestamoId);
}

function construirFiltrosAdmin({ estado, busqueda, hoy }) {
  const condiciones = [];
  const parametros = [];

  if (estado === 'activos') {
    condiciones.push("p.estado = 'activo'");
  } else if (estado === 'vigentes') {
    condiciones.push("p.estado = 'activo' AND p.fecha_limite >= ?");
    parametros.push(hoy);
  } else if (estado === 'vencidos') {
    condiciones.push("p.estado = 'activo' AND p.fecha_limite < ?");
    parametros.push(hoy);
  } else if (estado === 'devueltos') {
    condiciones.push("p.estado = 'devuelto'");
  }

  if (busqueda) {
    const patron = `%${escaparLike(busqueda)}%`;
    condiciones.push(`(
      p.codigo LIKE ? ESCAPE '\\'
      OR e.cedula LIKE ? ESCAPE '\\'
      OR e.nombre_normalizado LIKE ? ESCAPE '\\'
      OR l.titulo_normalizado LIKE ? ESCAPE '\\'
      OR ej.codigo LIKE ? ESCAPE '\\'
    )`);
    parametros.push(patron, patron, patron, patron, patron);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  return { where, parametros };
}

export function listarPrestamosAdmin({ estado, busqueda, hoy, limite, offset }) {
  const { where, parametros } = construirFiltrosAdmin({ estado, busqueda, hoy });

  return obtenerDb()
    .prepare(`
      ${SELECT_PRESTAMO}
      ${where}
      ORDER BY CASE p.estado WHEN 'activo' THEN 0 ELSE 1 END ASC,
               p.fecha_limite ASC,
               p.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...parametros, limite, offset);
}

export function contarPrestamosAdmin({ estado, busqueda, hoy }) {
  const { where, parametros } = construirFiltrosAdmin({ estado, busqueda, hoy });

  return obtenerDb()
    .prepare(`
      SELECT COUNT(*) AS total
      FROM prestamos p
      JOIN estudiantes e ON e.id = p.estudiante_id
      JOIN ejemplares ej ON ej.id = p.ejemplar_id
      JOIN libros l ON l.id = ej.libro_id
      ${where}
    `)
    .get(...parametros).total;
}

export function resumenPrestamos(hoy) {
  return obtenerDb()
    .prepare(`
      SELECT
        (SELECT COUNT(*) FROM prestamos) AS total,
        (SELECT COUNT(*) FROM prestamos WHERE estado = 'activo') AS activos,
        (SELECT COUNT(*) FROM prestamos WHERE estado = 'activo' AND fecha_limite < ?) AS vencidos,
        (SELECT COUNT(*) FROM prestamos WHERE estado = 'devuelto') AS devueltos,
        (SELECT COUNT(*) FROM prestamos WHERE estado = 'activo' AND fecha_limite >= ?) AS vigentes
    `)
    .get(hoy, hoy);
}
