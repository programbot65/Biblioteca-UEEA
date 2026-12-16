import {
  actualizarCategoria,
  crearCategoria,
  eliminarCategoria,
  listarCategoriasAdmin
} from '../services/categorias.service.js';
import {
  actualizarConfiguracion,
  obtenerConfiguracionAdmin,
  validarConfiguracion
} from '../services/configuracion.service.js';
import {
  actualizarEstudiante,
  crearEstudiante,
  eliminarEstudiante,
  listarEstudiantes,
  obtenerEstudiante
} from '../services/estudiantes.service.js';
import { obtenerHistorial } from '../services/historial.service.js';
import {
  actualizarEjemplar,
  actualizarLibro,
  cambiarEstadoLibro,
  crearEjemplar,
  crearLibro,
  eliminarDocumentoLibro,
  eliminarEjemplar,
  eliminarLibro,
  eliminarPortadaLibro,
  listarEjemplaresDeLibro,
  listarLibrosAdmin,
  obtenerLibroAdmin,
  obtenerPortadaLibroAdmin,
  subirDocumentoLibro,
  subirPortadaLibro
} from '../services/libros-admin.service.js';
import {
  crearPrestamoAdmin,
  devolverPrestamo,
  listarPrestamosAdmin,
  obtenerPrestamoAdmin,
  renovarPrestamoAdmin
} from '../services/prestamos.service.js';
import { obtenerResumenAdmin } from '../services/resumen-admin.service.js';

function idAdmin(req) {
  return req.sesionAdmin?.administrador?.id ?? null;
}

/* ---------- Resumen ---------- */

export function resumen(req, res) {
  res.json({ datos: obtenerResumenAdmin() });
}

/* ---------- Categorías ---------- */

export function categoriasListar(req, res) {
  res.json({ datos: listarCategoriasAdmin() });
}

export function categoriasCrear(req, res) {
  res.status(201).json({ datos: crearCategoria(req.body ?? {}, idAdmin(req)) });
}

export function categoriasActualizar(req, res) {
  res.json({ datos: actualizarCategoria(req.params.id, req.body ?? {}, idAdmin(req)) });
}

export function categoriasEliminar(req, res) {
  res.json({ datos: eliminarCategoria(req.params.id, idAdmin(req)) });
}

/* ---------- Libros ---------- */

export function librosListar(req, res) {
  res.json(listarLibrosAdmin(req.query));
}

export function librosObtener(req, res) {
  res.json({ datos: obtenerLibroAdmin(req.params.id) });
}

export function librosCrear(req, res) {
  res.status(201).json({ datos: crearLibro(req.body ?? {}, idAdmin(req)) });
}

export function librosActualizar(req, res) {
  res.json({ datos: actualizarLibro(req.params.id, req.body ?? {}, idAdmin(req)) });
}

export function librosCambiarEstado(req, res) {
  res.json({ datos: cambiarEstadoLibro(req.params.id, req.body ?? {}, idAdmin(req)) });
}

export function librosRestaurar(req, res) {
  res.json({ datos: cambiarEstadoLibro(req.params.id, { activo: true }, idAdmin(req)) });
}

export function librosEliminar(req, res) {
  res.json({ datos: eliminarLibro(req.params.id, idAdmin(req)) });
}

export function librosPortadaObtener(req, res, next) {
  let rutaAbsoluta;

  try {
    ({ rutaAbsoluta } = obtenerPortadaLibroAdmin(req.params.id));
  } catch (error) {
    return next(error);
  }

  res.setHeader('Cache-Control', 'no-store, private');

  return res.sendFile(
    rutaAbsoluta,
    { cacheControl: false, etag: false, lastModified: false },
    (error) => {
      if (!error) return;
      if (res.headersSent) {
        res.destroy();
        return;
      }
      next(error);
    }
  );
}

export function librosPortadaSubir(req, res) {
  res.json({
    datos: subirPortadaLibro(req.params.id, req.file, idAdmin(req))
  });
}

export function librosPortadaEliminar(req, res) {
  res.json({ datos: eliminarPortadaLibro(req.params.id, idAdmin(req)) });
}

export function librosDocumentoSubir(req, res) {
  res.json({
    datos: subirDocumentoLibro(req.params.id, req.file, idAdmin(req))
  });
}

export function librosDocumentoEliminar(req, res) {
  res.json({ datos: eliminarDocumentoLibro(req.params.id, idAdmin(req)) });
}

/* ---------- Ejemplares ---------- */

export function ejemplaresListar(req, res) {
  res.json({ datos: listarEjemplaresDeLibro(req.params.id) });
}

export function ejemplaresCrear(req, res) {
  res.status(201).json({
    datos: crearEjemplar(req.params.id, req.body ?? {}, idAdmin(req))
  });
}

export function ejemplaresActualizar(req, res) {
  res.json({ datos: actualizarEjemplar(req.params.id, req.body ?? {}, idAdmin(req)) });
}

export function ejemplaresEliminar(req, res) {
  res.json({ datos: eliminarEjemplar(req.params.id, idAdmin(req)) });
}

/* ---------- Estudiantes ---------- */

export function estudiantesListar(req, res) {
  res.json(listarEstudiantes(req.query));
}

export function estudiantesObtener(req, res) {
  res.json({ datos: obtenerEstudiante(req.params.id) });
}

export function estudiantesCrear(req, res) {
  res.status(201).json({ datos: crearEstudiante(req.body ?? {}, idAdmin(req)) });
}

export function estudiantesActualizar(req, res) {
  res.json({ datos: actualizarEstudiante(req.params.id, req.body ?? {}, idAdmin(req)) });
}

export function estudiantesEliminar(req, res) {
  res.json({ datos: eliminarEstudiante(req.params.id, idAdmin(req)) });
}

/* ---------- Préstamos ---------- */

export function prestamosListar(req, res) {
  res.json(listarPrestamosAdmin(req.query));
}

export function prestamosObtener(req, res) {
  res.json({ datos: obtenerPrestamoAdmin(req.params.id) });
}

export function prestamosCrear(req, res) {
  res.status(201).json(crearPrestamoAdmin(req.body ?? {}, idAdmin(req)));
}

export function prestamosDevolver(req, res) {
  res.json(devolverPrestamo(req.params.id, req.body ?? {}, idAdmin(req)));
}

export function prestamosRenovar(req, res) {
  res.json(renovarPrestamoAdmin(req.params.id, idAdmin(req)));
}

/* ---------- Configuración ---------- */

export function configuracionObtener(req, res) {
  res.json({ datos: obtenerConfiguracionAdmin() });
}

export function configuracionActualizar(req, res) {
  const datos = req.body ?? {};
  validarConfiguracion(datos);
  res.json({ datos: actualizarConfiguracion(datos, idAdmin(req)) });
}

/* ---------- Historial ---------- */

export function historialListar(req, res) {
  res.json(obtenerHistorial(req.query));
}
