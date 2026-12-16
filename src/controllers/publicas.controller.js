import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listarCategorias } from '../services/categorias.service.js';
import {
  listarLibros,
  obtenerEjemplaresPublicos,
  obtenerInicio,
  obtenerLibro,
  obtenerPortada
} from '../services/libros.service.js';
import {
  consultarPrestamo as consultarPrestamoServicio,
  renovarPrestamoPublico,
  solicitarPrestamo as solicitarPrestamoServicio
} from '../services/prestamos.service.js';
import { CURSOS } from '../utils/validacion.js';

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

export function cursos(req, res) {
  res.json({ datos: CURSOS });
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

export function ejemplaresLibro(req, res) {
  res.json({ datos: obtenerEjemplaresPublicos(req.params.id) });
}

export function portada(req, res, next) {
  try {
    const { rutaAbsoluta } = obtenerPortada(req.params.id);
    const archivo = rutaAbsoluta ?? rutaPortadaProvisional;

    res.sendFile(
      archivo,
      {
        headers: {
          'Cache-Control': 'no-cache'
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

export function solicitarPrestamo(req, res) {
  const resultado = solicitarPrestamoServicio(req.body ?? {});

  res.status(resultado.datos.repetido ? 200 : 201).json(resultado);
}

export function consultarPrestamo(req, res) {
  res.json(consultarPrestamoServicio(req.query));
}

export function renovarPrestamo(req, res) {
  res.json(renovarPrestamoPublico(req.body ?? {}));
}
