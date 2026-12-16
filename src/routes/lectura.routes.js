import { Router } from 'express';
import { documento, metadatos } from '../controllers/lectura.controller.js';

export const lecturaRoutes = Router();

lecturaRoutes.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, private');
  next();
});

lecturaRoutes.get('/:prestamo', metadatos);
lecturaRoutes.get('/:prestamo/documento', documento);
