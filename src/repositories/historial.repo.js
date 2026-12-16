import { obtenerDb } from '../database/conexion.js';
import { escaparLike } from '../utils/texto.js';

export const TIPOS_HISTORIAL = Object.freeze([
  'prestamo_creado',
  'prestamo_renovado',
  'prestamo_devuelto',
  'lectura_habilitada',
  'libro_creado',
  'libro_actualizado',
  'libro_desactivado',
  'libro_restaurado',
  'libro_eliminado',
  'portada_actualizada',
  'portada_eliminada',
  'documento_actualizado',
  'documento_eliminado',
  'ejemplar_creado',
  'ejemplar_actualizado',
  'ejemplar_eliminado',
  'categoria_creada',
  'categoria_actualizada',
  'categoria_eliminada',
  'estudiante_creado',
  'estudiante_actualizado',
  'estudiante_eliminado',
  'configuracion_actualizada',
  'sesion_iniciada',
  'administrador_creado',
  'administrador_actualizado'
]);

export function registrarMovimiento({
  tipo,
  descripcion,
  administradorId = null,
  estudianteId = null,
  libroId = null,
  ejemplarId = null,
  prestamoId = null,
  detalles = null
}) {
  const resultado = obtenerDb()
    .prepare(`
      INSERT INTO historial_movimientos (
        tipo, descripcion, administrador_id, estudiante_id,
        libro_id, ejemplar_id, prestamo_id, detalles
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      tipo,
      descripcion,
      administradorId,
      estudianteId,
      libroId,
      ejemplarId,
      prestamoId,
      detalles === null || detalles === undefined ? null : JSON.stringify(detalles)
    );

  return Number(resultado.lastInsertRowid);
}

function construirFiltros({ tipo, busqueda }) {
  const condiciones = [];
  const parametros = [];

  if (tipo) {
    condiciones.push('h.tipo = ?');
    parametros.push(tipo);
  }

  if (busqueda) {
    const patron = `%${escaparLike(busqueda)}%`;
    condiciones.push("h.descripcion LIKE ? ESCAPE '\\'");
    parametros.push(patron);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  return { where, parametros };
}

export function listarHistorial({ tipo, busqueda, limite, offset }) {
  const { where, parametros } = construirFiltros({ tipo, busqueda });

  return obtenerDb()
    .prepare(`
      SELECT
        h.id,
        h.tipo,
        h.descripcion,
        h.detalles,
        h.estudiante_id,
        h.libro_id,
        h.ejemplar_id,
        h.prestamo_id,
        h.creado_en,
        a.id AS administrador_id,
        a.usuario AS administrador_usuario,
        a.nombre AS administrador_nombre
      FROM historial_movimientos h
      LEFT JOIN administradores a ON a.id = h.administrador_id
      ${where}
      ORDER BY h.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...parametros, limite, offset);
}

export function contarHistorial({ tipo, busqueda }) {
  const { where, parametros } = construirFiltros({ tipo, busqueda });

  return obtenerDb()
    .prepare(`SELECT COUNT(*) AS total FROM historial_movimientos h ${where}`)
    .get(...parametros).total;
}
