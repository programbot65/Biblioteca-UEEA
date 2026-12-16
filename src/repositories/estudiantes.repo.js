import { obtenerDb } from '../database/conexion.js';
import { escaparLike } from '../utils/texto.js';

function construirFiltros({ busqueda, cursoNormalizado }) {
  const condiciones = [];
  const parametros = [];

  if (busqueda) {
    const patron = `%${escaparLike(busqueda)}%`;
    condiciones.push(`(
      e.cedula LIKE ? ESCAPE '\\'
      OR e.nombre_normalizado LIKE ? ESCAPE '\\'
    )`);
    parametros.push(patron, patron);
  }

  if (cursoNormalizado) {
    condiciones.push('e.curso_normalizado = ?');
    parametros.push(cursoNormalizado);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  return { where, parametros };
}

export function listarEstudiantes({ busqueda, cursoNormalizado, hoy, limite, offset }) {
  const { where, parametros } = construirFiltros({ busqueda, cursoNormalizado });

  return obtenerDb()
    .prepare(`
      SELECT
        e.id,
        e.cedula,
        e.nombres,
        e.apellidos,
        e.nombre,
        e.curso,
        e.creado_en,
        e.actualizado_en,
        COUNT(p.id) AS prestamos_activos,
        COALESCE(SUM(CASE WHEN p.fecha_limite < ? THEN 1 ELSE 0 END), 0) AS prestamos_vencidos
      FROM estudiantes e
      LEFT JOIN prestamos p ON p.estudiante_id = e.id AND p.estado = 'activo'
      ${where}
      GROUP BY e.id
      ORDER BY e.nombre_normalizado ASC, e.id ASC
      LIMIT ? OFFSET ?
    `)
    .all(hoy, ...parametros, limite, offset);
}

export function contarEstudiantes({ busqueda, cursoNormalizado }) {
  const { where, parametros } = construirFiltros({ busqueda, cursoNormalizado });

  return obtenerDb()
    .prepare(`SELECT COUNT(*) AS total FROM estudiantes e ${where}`)
    .get(...parametros).total;
}

export function obtenerEstudiantePorId(id) {
  return obtenerDb()
    .prepare(`
      SELECT id, cedula, nombres, apellidos, nombre, nombre_normalizado,
             curso, curso_normalizado, creado_en, actualizado_en
      FROM estudiantes
      WHERE id = ?
    `)
    .get(id);
}

export function obtenerEstudiantePorCedula(cedula) {
  return obtenerDb()
    .prepare(`
      SELECT id, cedula, nombres, apellidos, nombre, nombre_normalizado,
             curso, curso_normalizado, creado_en, actualizado_en
      FROM estudiantes
      WHERE cedula = ?
    `)
    .get(cedula);
}

export function existeCedula(cedula, excluirId = null) {
  const fila = excluirId
    ? obtenerDb()
        .prepare('SELECT id FROM estudiantes WHERE cedula = ? AND id != ?')
        .get(cedula, excluirId)
    : obtenerDb().prepare('SELECT id FROM estudiantes WHERE cedula = ?').get(cedula);

  return Boolean(fila);
}

export function crearEstudiante({
  cedula,
  nombres,
  apellidos,
  nombre,
  nombreNormalizado,
  curso,
  cursoNormalizado
}) {
  const resultado = obtenerDb()
    .prepare(`
      INSERT INTO estudiantes (
        cedula, nombres, apellidos, nombre, nombre_normalizado, curso, curso_normalizado
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(cedula, nombres, apellidos, nombre, nombreNormalizado, curso, cursoNormalizado);

  return Number(resultado.lastInsertRowid);
}

export function actualizarEstudiante(
  id,
  { cedula, nombres, apellidos, nombre, nombreNormalizado, curso, cursoNormalizado }
) {
  obtenerDb()
    .prepare(`
      UPDATE estudiantes
         SET cedula = ?,
             nombres = ?,
             apellidos = ?,
             nombre = ?,
             nombre_normalizado = ?,
             curso = ?,
             curso_normalizado = ?,
             actualizado_en = datetime('now')
       WHERE id = ?
    `)
    .run(
      cedula,
      nombres,
      apellidos,
      nombre,
      nombreNormalizado,
      curso,
      cursoNormalizado,
      id
    );
}

export function eliminarEstudiante(id) {
  obtenerDb().prepare('DELETE FROM estudiantes WHERE id = ?').run(id);
}

export function estudianteTienePrestamos(id) {
  return Boolean(
    obtenerDb().prepare('SELECT id FROM prestamos WHERE estudiante_id = ? LIMIT 1').get(id)
  );
}

export function estudianteTienePrestamosActivos(id) {
  return Boolean(
    obtenerDb()
      .prepare("SELECT id FROM prestamos WHERE estudiante_id = ? AND estado = 'activo' LIMIT 1")
      .get(id)
  );
}
