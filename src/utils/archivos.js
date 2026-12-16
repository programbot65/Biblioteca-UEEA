import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { ErrorHttp } from './errores.js';

export const CARPETA_PORTADAS = 'portadas';
export const CARPETA_DOCUMENTOS = 'documentos';
export const LIMITE_PORTADA_BYTES = 5 * 1024 * 1024;
export const LIMITE_DOCUMENTO_BYTES = 25 * 1024 * 1024;

const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function esAscii(buffer, inicio, texto) {
  return buffer.subarray(inicio, inicio + texto.length).toString('latin1') === texto;
}

/**
 * Detecta el tipo real de una imagen por sus bytes iniciales (magic bytes).
 * Nunca confía en el nombre ni en el Content-Type enviados por el cliente.
 */
export function detectarImagen(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { extension: '.jpg', mime: 'image/jpeg' };
  }

  if (buffer.subarray(0, 8).equals(FIRMA_PNG)) {
    return { extension: '.png', mime: 'image/png' };
  }

  if (esAscii(buffer, 0, 'GIF87a') || esAscii(buffer, 0, 'GIF89a')) {
    return { extension: '.gif', mime: 'image/gif' };
  }

  if (esAscii(buffer, 0, 'RIFF') && esAscii(buffer, 8, 'WEBP')) {
    return { extension: '.webp', mime: 'image/webp' };
  }

  if (esAscii(buffer, 4, 'ftyp')) {
    const marca = buffer.subarray(8, 12).toString('latin1');
    if (marca === 'avif' || marca === 'avis') {
      return { extension: '.avif', mime: 'image/avif' };
    }
  }

  return null;
}

/**
 * Valida que el contenido sea un PDF real: cabecera %PDF- y marca %%EOF.
 */
export function esPdfValido(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return false;

  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') return false;

  const cola = buffer.subarray(Math.max(0, buffer.length - 2048)).toString('latin1');
  return cola.includes('%%EOF');
}

/**
 * Busboy (multer) interpreta los bytes UTF-8 del nombre del archivo como latin1.
 * Se revierte esa conversión cuando el resultado es UTF-8 válido para conservar
 * tildes y eñes en el nombre original mostrado en el panel.
 */
export function decodificarNombreOriginal(nombre) {
  if (typeof nombre !== 'string' || !/[\u0080-\u00ff]/.test(nombre)) return nombre;
  if (/[^\u0000-\u00ff]/.test(nombre)) return nombre;

  const convertido = Buffer.from(nombre, 'latin1').toString('utf8');
  return convertido.includes('\uFFFD') ? nombre : convertido;
}

export function sanitizarNombreArchivo(nombre, porDefecto = 'documento.pdf') {
  const base = path.basename(String(nombre ?? '')).replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ');

  let limpio = base
    .replace(/\s+/g, ' ')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);

  if (!limpio) limpio = porDefecto;
  if (!/\.pdf$/i.test(limpio)) limpio = `${limpio.slice(0, 116)}.pdf`;

  return limpio;
}

function rutaCarpeta(carpeta) {
  if (config.storageDir === ':memory:') {
    throw new ErrorHttp(500, 'ALMACENAMIENTO_NO_DISPONIBLE', 'El almacenamiento de archivos no está disponible.');
  }
  return path.resolve(config.storageDir, carpeta);
}

export function guardarArchivo(carpeta, buffer, extension) {
  const directorio = rutaCarpeta(carpeta);
  fs.mkdirSync(directorio, { recursive: true });

  const nombre = `${crypto.randomUUID()}${extension}`;
  const rutaAbsoluta = path.join(directorio, nombre);

  fs.writeFileSync(rutaAbsoluta, buffer, { flag: 'wx' });
  return `${carpeta}/${nombre}`;
}

/**
 * Resuelve una ruta relativa guardada en la base a una ruta absoluta real.
 * Devuelve null si la ruta es absoluta, sale de la carpeta permitida,
 * no existe o no es un archivo regular.
 */
export function resolverArchivoEnCarpeta(carpeta, rutaRelativa) {
  if (typeof rutaRelativa !== 'string' || !rutaRelativa.trim()) return null;
  if (rutaRelativa.includes('\0') || path.isAbsolute(rutaRelativa)) return null;
  if (config.storageDir === ':memory:') return null;

  try {
    const raizReal = fs.realpathSync(rutaCarpeta(carpeta));
    const solicitada = path.resolve(config.storageDir, rutaRelativa);
    const relativaPrevia = path.relative(raizReal, solicitada);
    if (relativaPrevia.startsWith('..') || path.isAbsolute(relativaPrevia)) return null;

    const real = fs.realpathSync(solicitada);
    const relativaFinal = path.relative(raizReal, real);
    if (relativaFinal.startsWith('..') || path.isAbsolute(relativaFinal)) return null;

    const estadistica = fs.statSync(real);
    if (!estadistica.isFile()) return null;

    return real;
  } catch {
    return null;
  }
}

export function eliminarArchivoEnCarpeta(carpeta, rutaRelativa) {
  if (typeof rutaRelativa !== 'string' || !rutaRelativa.trim()) return;

  try {
    const raiz = rutaCarpeta(carpeta);
    const solicitada = path.resolve(config.storageDir, rutaRelativa);
    const relativa = path.relative(raiz, solicitada);
    if (!relativa || relativa.startsWith('..') || path.isAbsolute(relativa)) return;
    fs.rmSync(solicitada, { force: true });
  } catch {
    // Si el archivo ya no existe o no se puede borrar, no se interrumpe la operación.
  }
}

function crearMiddlewareSubida(campo, limiteBytes, mensajeTamano) {
  const cargar = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: limiteBytes,
      files: 1,
      fields: 10,
      fieldSize: 4096
    }
  }).single(campo);

  return (req, res, next) => {
    cargar(req, res, (error) => {
      if (!error) {
        if (req.file) {
          req.file.originalname = decodificarNombreOriginal(req.file.originalname);
        }
        return next();
      }

      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
          return next(new ErrorHttp(413, 'ARCHIVO_DEMASIADO_GRANDE', mensajeTamano));
        }
        if (error.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(
            new ErrorHttp(
              400,
              'ARCHIVO_INVALIDO',
              `El archivo debe enviarse en el campo "${campo}" y solo se permite uno.`
            )
          );
        }
        return next(
          new ErrorHttp(400, 'ARCHIVO_INVALIDO', 'No se pudo procesar el archivo enviado.')
        );
      }

      return next(error);
    });
  };
}

export const subirPortada = crearMiddlewareSubida(
  'portada',
  LIMITE_PORTADA_BYTES,
  'La portada no puede superar los 5 MB.'
);

export const subirDocumento = crearMiddlewareSubida(
  'documento',
  LIMITE_DOCUMENTO_BYTES,
  'El documento no puede superar los 25 MB.'
);
