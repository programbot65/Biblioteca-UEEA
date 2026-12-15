import { Router } from 'express';
import {
  categorias,
  inicio,
  libro,
  libros,
  portada
} from '../controllers/publicas.controller.js';

export const publicasRoutes = Router();

publicasRoutes.get('/inicio', inicio);
publicasRoutes.get('/categorias', categorias);
publicasRoutes.get('/libros', libros);
publicasRoutes.get('/libros/:id/portada', portada);
publicasRoutes.get('/libros/:id', libro);
