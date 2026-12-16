import { Router } from 'express';
import {
  categoriasActualizar,
  categoriasCrear,
  categoriasEliminar,
  categoriasListar,
  configuracionActualizar,
  configuracionObtener,
  ejemplaresActualizar,
  ejemplaresCrear,
  ejemplaresEliminar,
  ejemplaresListar,
  estudiantesActualizar,
  estudiantesCrear,
  estudiantesEliminar,
  estudiantesListar,
  estudiantesObtener,
  historialListar,
  librosActualizar,
  librosCambiarEstado,
  librosCrear,
  librosDocumentoEliminar,
  librosDocumentoSubir,
  librosEliminar,
  librosListar,
  librosObtener,
  librosPortadaEliminar,
  librosPortadaObtener,
  librosPortadaSubir,
  librosRestaurar,
  prestamosCrear,
  prestamosDevolver,
  prestamosListar,
  prestamosObtener,
  prestamosRenovar,
  resumen
} from '../controllers/admin.controller.js';
import { login, logout, sesion } from '../controllers/auth.controller.js';
import {
  requerirSesion,
  validarOrigen,
  verificarCsrf
} from '../middlewares/auth.middleware.js';
import { subirDocumento, subirPortada } from '../utils/archivos.js';

export const adminRoutes = Router();

adminRoutes.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

adminRoutes.use(validarOrigen);

// Ruta pública del panel: inicio de sesión.
adminRoutes.post('/login', login);

// A partir de aquí todas las rutas exigen sesión y token CSRF en métodos mutantes.
adminRoutes.use(requerirSesion);
adminRoutes.use(verificarCsrf);

adminRoutes.post('/logout', logout);
adminRoutes.get('/sesion', sesion);
adminRoutes.get('/resumen', resumen);

adminRoutes.get('/categorias', categoriasListar);
adminRoutes.post('/categorias', categoriasCrear);
adminRoutes.put('/categorias/:id', categoriasActualizar);
adminRoutes.delete('/categorias/:id', categoriasEliminar);

adminRoutes.get('/libros', librosListar);
adminRoutes.post('/libros', librosCrear);
adminRoutes.get('/libros/:id', librosObtener);
adminRoutes.put('/libros/:id', librosActualizar);
adminRoutes.delete('/libros/:id', librosEliminar);
adminRoutes.put('/libros/:id/estado', librosCambiarEstado);
adminRoutes.post('/libros/:id/restaurar', librosRestaurar);
adminRoutes.get('/libros/:id/portada', librosPortadaObtener);
adminRoutes.post('/libros/:id/portada', subirPortada, librosPortadaSubir);
adminRoutes.delete('/libros/:id/portada', librosPortadaEliminar);
adminRoutes.post('/libros/:id/documento', subirDocumento, librosDocumentoSubir);
adminRoutes.delete('/libros/:id/documento', librosDocumentoEliminar);
adminRoutes.get('/libros/:id/ejemplares', ejemplaresListar);
adminRoutes.post('/libros/:id/ejemplares', ejemplaresCrear);

adminRoutes.put('/ejemplares/:id', ejemplaresActualizar);
adminRoutes.delete('/ejemplares/:id', ejemplaresEliminar);

adminRoutes.get('/estudiantes', estudiantesListar);
adminRoutes.post('/estudiantes', estudiantesCrear);
adminRoutes.get('/estudiantes/:id', estudiantesObtener);
adminRoutes.put('/estudiantes/:id', estudiantesActualizar);
adminRoutes.delete('/estudiantes/:id', estudiantesEliminar);

adminRoutes.get('/prestamos', prestamosListar);
adminRoutes.post('/prestamos', prestamosCrear);
adminRoutes.get('/prestamos/:id', prestamosObtener);
adminRoutes.post('/prestamos/:id/devolver', prestamosDevolver);
adminRoutes.post('/prestamos/:id/renovar', prestamosRenovar);

adminRoutes.get('/configuracion', configuracionObtener);
adminRoutes.put('/configuracion', configuracionActualizar);

adminRoutes.get('/historial', historialListar);
