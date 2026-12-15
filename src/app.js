import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicasRoutes } from './routes/publicas.routes.js';
import { ErrorHttp } from './utils/errores.js';

const carpetaActual = path.dirname(fileURLToPath(import.meta.url));
const carpetaPublica = path.resolve(carpetaActual, '..', 'public');

export function crearApp() {
  const app = express();

  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          workerSrc: ["'self'", 'blob:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: null
        }
      },
      crossOriginEmbedderPolicy: false
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/salud', (req, res) => {
    res.json({
      datos: {
        estado: 'ok',
        servicio: 'biblioteca-ueea',
        version: '0.1.0',
        hora: new Date().toISOString()
      }
    });
  });

  app.use('/api', publicasRoutes);

  app.use(express.static(carpetaPublica, { extensions: ['html'] }));

  app.use('/api', (req, res) => {
    res.status(404).json({
      error: {
        codigo: 'NO_ENCONTRADO',
        mensaje: 'La ruta solicitada no existe.'
      }
    });
  });

  app.use((req, res) => {
    res.status(404).sendFile(path.join(carpetaPublica, '404.html'));
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    if (error instanceof ErrorHttp) {
      return res.status(error.estado).json({
        error: {
          codigo: error.codigo,
          mensaje: error.mensaje
        }
      });
    }

    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: {
          codigo: 'JSON_INVALIDO',
          mensaje: 'El cuerpo de la solicitud no es válido.'
        }
      });
    }

    console.error('[error]', error);
    return res.status(500).json({
      error: {
        codigo: 'ERROR_INTERNO',
        mensaje: 'Ocurrió un error interno. Inténtalo nuevamente.'
      }
    });
  });

  return app;
}
