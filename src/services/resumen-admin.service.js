import { obtenerDb } from '../database/conexion.js';
import { resumenPrestamos } from '../repositories/prestamos.repo.js';
import { fechaHoyISO } from '../utils/fechas.js';
import { obtenerReglasPublicas } from './configuracion.service.js';

const ESTADOS_ACTIVOS = "('disponible', 'prestado', 'mantenimiento')";

export function obtenerResumenAdmin() {
  const db = obtenerDb();
  const hoy = fechaHoyISO();

  const catalogo = db
    .prepare(`
      SELECT
        (SELECT COUNT(*) FROM libros WHERE activo = 1) AS libros_activos,
        (SELECT COUNT(*) FROM libros) AS libros_totales,
        (SELECT COUNT(*) FROM libros WHERE activo = 1 AND documento_ruta IS NOT NULL) AS documentos_digitales,
        (SELECT COUNT(*) FROM libros WHERE activo = 1 AND portada_ruta IS NOT NULL) AS portadas_registradas,
        (SELECT COUNT(*) FROM categorias) AS categorias,
        (SELECT COUNT(*) FROM estudiantes) AS estudiantes,
        (SELECT COUNT(*)
           FROM ejemplares e
           JOIN libros l ON l.id = e.libro_id
          WHERE l.activo = 1 AND e.estado IN ${ESTADOS_ACTIVOS}) AS ejemplares_totales,
        (SELECT COUNT(*)
           FROM ejemplares e
           JOIN libros l ON l.id = e.libro_id
          WHERE l.activo = 1 AND e.estado = 'disponible') AS ejemplares_disponibles,
        (SELECT COUNT(*)
           FROM ejemplares e
           JOIN libros l ON l.id = e.libro_id
          WHERE l.activo = 1 AND e.estado = 'prestado') AS ejemplares_prestados,
        (SELECT COUNT(*)
           FROM ejemplares e
           JOIN libros l ON l.id = e.libro_id
          WHERE l.activo = 1 AND e.estado = 'mantenimiento') AS ejemplares_mantenimiento
    `)
    .get();

  const prestamos = resumenPrestamos(hoy);

  return {
    librosActivos: catalogo.libros_activos,
    librosTotales: catalogo.libros_totales,
    documentosDigitales: catalogo.documentos_digitales,
    portadasRegistradas: catalogo.portadas_registradas,
    categorias: catalogo.categorias,
    estudiantes: catalogo.estudiantes,
    ejemplaresTotales: catalogo.ejemplares_totales,
    ejemplaresDisponibles: catalogo.ejemplares_disponibles,
    ejemplaresPrestados: catalogo.ejemplares_prestados,
    ejemplaresMantenimiento: catalogo.ejemplares_mantenimiento,
    prestamos: {
      total: prestamos.total,
      activos: prestamos.activos,
      vigentes: prestamos.vigentes,
      vencidos: prestamos.vencidos,
      devueltos: prestamos.devueltos
    },
    reglas: obtenerReglasPublicas(),
    fecha: hoy
  };
}
