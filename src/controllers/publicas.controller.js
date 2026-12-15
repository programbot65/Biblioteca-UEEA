import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listarCategorias } from '../services/categorias.service.js';
import {
  listarLibros,
  obtenerInicio,
  obtenerLibro,
  obtenerPortada
} from '../services/libros.service.js';

const carpetaActual = path.dirname(fileURLToPath(import.meta.url));
const rutaPortadaProvisional = path.resolve(
  carpetaActual,
  '..',
  '..',
  'public',
  'img',
  'portada-provisional.svg'
);

export function inicio(req, res) {
  res.json({ datos: obtenerInicio() });
}

export function categorias(req, res) {
  res.json({ datos: listarCategorias() });
}

export function libros(req, res) {
  res.json(listarLibros(req.query));
}

export function libro(req, res) {
  res.json({ datos: obtenerLibro(req.params.id) });
}

export function portada(req, res, next) {
  try {
    const { rutaAbsoluta } = obtenerPortada(req.params.id);
    const archivo = rutaAbsoluta ?? rutaPortadaProvisional;

    res.sendFile(
      archivo,
      {
        headers: {
          'Cache-Control': rutaAbsoluta ? 'public, max-age=86400' : 'public, max-age=3600'
        }
      },
      (error) => {
        if (error) next(error);
      }
    );
  } catch (error) {
    next(error);
  }
}
