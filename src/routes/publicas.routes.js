import { Router } from 'express';
import {
  categorias,
  consultarPrestamo,
  cursos,
  ejemplaresLibro,
  inicio,
  libro,
  libros,
  portada,
  renovarPrestamo,
  solicitarPrestamo
} from '../controllers/publicas.controller.js';

export const publicasRoutes = Router();

publicasRoutes.get('/inicio', inicio);
publicasRoutes.get('/cursos', cursos);
publicasRoutes.get('/categorias', categorias);
publicasRoutes.get('/libros', libros);
publicasRoutes.get('/libros/:id/ejemplares', ejemplaresLibro);
publicasRoutes.get('/libros/:id/portada', portada);
publicasRoutes.get('/libros/:id', libro);
publicasRoutes.post('/prestamos', solicitarPrestamo);
publicasRoutes.get('/prestamos/consulta', consultarPrestamo);
publicasRoutes.post('/prestamos/renovar', renovarPrestamo);
