import {
  buscarAccesoPorTokenHash,
  registrarUltimoAcceso,
  revocarAccesoPorPrestamoId
} from '../repositories/accesos.repo.js';
import { obtenerPrestamoPorId } from '../repositories/prestamos.repo.js';
import {
  CARPETA_DOCUMENTOS,
  resolverArchivoEnCarpeta,
  sanitizarNombreArchivo
} from '../utils/archivos.js';
import { ErrorHttp } from '../utils/errores.js';
import { diasEntre, fechaHoyISO } from '../utils/fechas.js';
import { hashToken } from '../utils/seguridad.js';
import { validarIdPositivo } from '../utils/validacion.js';

function autorizarLectura(idPrestamoBruto, token) {
  const idPrestamo = validarIdPositivo(idPrestamoBruto, {
    campo: 'préstamo',
    codigo: 'ID_INVALIDO'
  });

  if (typeof token !== 'string' || token.trim().length < 20 || token.length > 200) {
    throw new ErrorHttp(
      401,
      'LECTURA_NO_AUTORIZADA',
      'Se requiere un enlace de lectura válido para acceder al libro.'
    );
  }

  const acceso = buscarAccesoPorTokenHash(hashToken(token.trim()));

  if (!acceso || acceso.prestamo_id !== idPrestamo) {
    throw new ErrorHttp(
      403,
      'LECTURA_NO_AUTORIZADA',
      'El enlace de lectura no es válido para este préstamo.'
    );
  }

  const fila = obtenerPrestamoPorId(idPrestamo);

  if (!fila) {
    throw new ErrorHttp(404, 'PRESTAMO_NO_ENCONTRADO', 'El préstamo no existe.');
  }

  const hoy = fechaHoyISO();

  if (fila.estado !== 'activo') {
    revocarAccesoPorPrestamoId(fila.id);
    throw new ErrorHttp(
      403,
      'LECTURA_BLOQUEADA',
      'El acceso a la lectura finalizó porque el préstamo fue devuelto.'
    );
  }

  if (fila.fecha_limite < hoy) {
    revocarAccesoPorPrestamoId(fila.id);
    throw new ErrorHttp(
      403,
      'LECTURA_BLOQUEADA',
      'El acceso a la lectura finalizó porque el préstamo está vencido.'
    );
  }

  if (acceso.revocado_en) {
    throw new ErrorHttp(
      403,
      'LECTURA_BLOQUEADA',
      'El acceso a la lectura fue revocado. Consulta tu préstamo para obtener un enlace nuevo.'
    );
  }

  if (!fila.libro_activo) {
    throw new ErrorHttp(
      403,
      'LECTURA_BLOQUEADA',
      'El libro no está disponible para lectura digital en este momento.'
    );
  }

  if (!fila.documento_ruta) {
    throw new ErrorHttp(
      404,
      'DOCUMENTO_NO_DISPONIBLE',
      'Este libro no tiene un documento digital disponible.'
    );
  }

  const rutaAbsoluta = resolverArchivoEnCarpeta(CARPETA_DOCUMENTOS, fila.documento_ruta);

  if (!rutaAbsoluta) {
    throw new ErrorHttp(
      404,
      'DOCUMENTO_NO_DISPONIBLE',
      'El documento digital no está disponible.'
    );
  }

  return {
    acceso,
    fila,
    rutaAbsoluta,
    nombre: sanitizarNombreArchivo(fila.documento_nombre),
    hoy
  };
}

export function obtenerMetadatosLectura(idPrestamo, token) {
  const { acceso, fila, nombre, hoy } = autorizarLectura(idPrestamo, token);
  registrarUltimoAcceso(acceso.id);

  return {
    datos: {
      prestamo: {
        id: fila.id,
        codigo: fila.codigo,
        fechaPrestamo: fila.fecha_prestamo,
        fechaLimite: fila.fecha_limite,
        diasRestantes: diasEntre(hoy, fila.fecha_limite)
      },
      libro: {
        id: fila.libro_id,
        codigo: fila.libro_codigo,
        titulo: fila.libro_titulo,
        autor: fila.libro_autor
      },
      documento: {
        nombre,
        mime: 'application/pdf',
        tamano: fila.documento_tamano
      }
    }
  };
}

export function obtenerDocumentoLectura(idPrestamo, token) {
  const { acceso, rutaAbsoluta, nombre } = autorizarLectura(idPrestamo, token);
  registrarUltimoAcceso(acceso.id);

  return {
    rutaAbsoluta,
    nombre,
    mime: 'application/pdf'
  };
}
