import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOMBRE_COOKIE_SESION } from './config.js';
import { adminRoutes } from './routes/admin.routes.js';
import { lecturaRoutes } from './routes/lectura.routes.js';
import { publicasRoutes } from './routes/publicas.routes.js';
import { validarSesion } from './services/auth.service.js';
import { ErrorHttp } from './utils/errores.js';

const carpetaActual = path.dirname(fileURLToPath(import.meta.url));
const carpetaPublica = path.resolve(carpetaActual, '..', 'public');

function guardiaPaginasAdmin(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();

  const ruta = req.path;
  const esRecurso = /^\/(css|js|img)(\/|$)/.test(ruta);
  const esLogin = ruta === '/login' || ruta === '/login.html' || ruta === '/login/';

  if (esRecurso) return next();

  const sesion = validarSesion(req.cookies?.[NOMBRE_COOKIE_SESION]);

  if (esLogin) {
    if (sesion) return res.redirect(302, '/admin/');
    return next();
  }

  if (!sesion) return res.redirect(302, '/admin/login');
  return next();
}

export function crearApp() {
  const app = express();

  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'", 'data:', 'blob:'],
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
        version: '0.2.0',
        hora: new Date().toISOString()
      }
    });
  });

  app.use('/api/lectura', lecturaRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', publicasRoutes);

  app.use('/admin', guardiaPaginasAdmin);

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

    if (error.type === 'entity.too.large') {
      return res.status(413).json({
        error: {
          codigo: 'SOLICITUD_DEMASIADO_GRANDE',
          mensaje: 'El cuerpo de la solicitud es demasiado grande.'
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
