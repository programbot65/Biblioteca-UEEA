import {
  obtenerDocumentoLectura,
  obtenerMetadatosLectura
} from '../services/lectura.service.js';
import { ErrorHttp } from '../utils/errores.js';

function leerToken(req) {
  return req.get('x-lectura-token') ?? '';
}

export function metadatos(req, res) {
  res.json(obtenerMetadatosLectura(req.params.prestamo, leerToken(req)));
}

export function documento(req, res, next) {
  let recurso;

  try {
    recurso = obtenerDocumentoLectura(req.params.prestamo, leerToken(req));
  } catch (error) {
    return next(error);
  }

  const nombreAscii =
    recurso.nombre.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_') || 'documento.pdf';

  res.setHeader('Content-Type', recurso.mime);
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${nombreAscii}"; filename*=UTF-8''${encodeURIComponent(recurso.nombre)}`
  );
  res.setHeader('Cache-Control', 'no-store, private, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  return res.sendFile(
    recurso.rutaAbsoluta,
    {
      cacheControl: false,
      etag: false,
      lastModified: false,
      headers: {
        'Content-Type': recurso.mime,
        'Cache-Control': 'no-store, private, max-age=0'
      }
    },
    (error) => {
      if (!error) return;

      if (res.headersSent) {
        res.destroy();
        return;
      }

      next(
        error.code === 'ENOENT'
          ? new ErrorHttp(404, 'DOCUMENTO_NO_DISPONIBLE', 'El documento digital no está disponible.')
          : error
      );
    }
  );
}
