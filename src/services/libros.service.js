import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { listarEjemplaresPublicosPorLibro } from '../repositories/ejemplares.repo.js';
import {
  contarLibros,
  listarLibros as listarLibrosRepo,
  obtenerLibroPorId,
  obtenerPortadaPorId,
  obtenerResumenCatalogo
} from '../repositories/libros.repo.js';
import { obtenerReglasPublicas } from './configuracion.service.js';
import { ErrorHttp } from '../utils/errores.js';
import { normalizarTexto } from '../utils/texto.js';

const ORDENES = new Set(['titulo', 'autor', 'recientes']);
const DISPONIBILIDADES = new Set(['todas', 'disponibles']);
const LIMITE_POR_DEFECTO = 12;
const LIMITE_MAXIMO = 50;
const BUSQUEDA_MAXIMA = 100;
const EXTENSIONES_PORTADA = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);

function leerTexto(valor, nombre) {
  if (valor === undefined) return '';
  if (typeof valor !== 'string') {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      `El parámetro "${nombre}" debe enviarse una sola vez.`
    );
  }
  return valor.trim();
}

function leerEntero(valor, nombre, { porDefecto, minimo, maximo }) {
  if (valor === undefined || valor === '') return porDefecto;

  if (typeof valor !== 'string' || !/^\d+$/.test(valor)) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      `El parámetro "${nombre}" debe ser un número entero.`
    );
  }

  const numero = Number(valor);

  if (!Number.isSafeInteger(numero) || numero < minimo || numero > maximo) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      `El parámetro "${nombre}" debe estar entre ${minimo} y ${maximo}.`
    );
  }

  return numero;
}

function validarId(valor) {
  if (typeof valor !== 'string' || !/^\d+$/.test(valor)) {
    throw new ErrorHttp(400, 'ID_INVALIDO', 'El identificador del libro no es válido.');
  }

  const id = Number(valor);

  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ErrorHttp(400, 'ID_INVALIDO', 'El identificador del libro no es válido.');
  }

  return id;
}

function validarConsulta(consulta = {}) {
  const busqueda = leerTexto(consulta.q, 'q');

  if (busqueda.length > BUSQUEDA_MAXIMA) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      `La búsqueda no puede superar ${BUSQUEDA_MAXIMA} caracteres.`
    );
  }

  const categoriaId =
    consulta.categoria === undefined || consulta.categoria === ''
      ? null
      : leerEntero(consulta.categoria, 'categoria', {
          porDefecto: null,
          minimo: 1,
          maximo: 2147483647
        });

  const disponibilidad = leerTexto(consulta.disponibilidad, 'disponibilidad') || 'todas';

  if (!DISPONIBILIDADES.has(disponibilidad)) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      'El parámetro "disponibilidad" debe ser "todas" o "disponibles".'
    );
  }

  const orden = leerTexto(consulta.orden, 'orden') || 'titulo';

  if (!ORDENES.has(orden)) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      'El parámetro "orden" debe ser "titulo", "autor" o "recientes".'
    );
  }

  const pagina = leerEntero(consulta.pagina, 'pagina', {
    porDefecto: 1,
    minimo: 1,
    maximo: 100000
  });

  const limite = leerEntero(consulta.limite, 'limite', {
    porDefecto: LIMITE_POR_DEFECTO,
    minimo: 1,
    maximo: LIMITE_MAXIMO
  });

  return {
    busqueda: normalizarTexto(busqueda),
    categoriaId,
    soloDisponibles: disponibilidad === 'disponibles',
    orden,
    pagina,
    limite,
    offset: (pagina - 1) * limite
  };
}

function mapearLibro(fila) {
  return {
    id: fila.id,
    codigo: fila.codigo,
    titulo: fila.titulo,
    autor: fila.autor,
    editorial: fila.editorial,
    anioPublicacion: fila.anio_publicacion,
    categoria: {
      id: fila.categoria_id,
      nombre: fila.categoria_nombre
    },
    portada: `/api/libros/${fila.id}/portada`,
    ejemplaresTotales: fila.ejemplares_totales,
    ejemplaresDisponibles: fila.ejemplares_disponibles,
    disponible: fila.ejemplares_disponibles > 0
  };
}

export function obtenerInicio() {
  const resumen = obtenerResumenCatalogo();

  return {
    titulos: resumen.titulos,
    ejemplares: resumen.ejemplares,
    ejemplaresDisponibles: resumen.ejemplares_disponibles,
    categorias: resumen.categorias,
    reglas: obtenerReglasPublicas()
  };
}

export function listarLibros(consulta) {
  const filtros = validarConsulta(consulta);
  const filas = listarLibrosRepo(filtros);
  const total = contarLibros(filtros);
  const paginas = total === 0 ? 0 : Math.ceil(total / filtros.limite);

  return {
    datos: filas.map(mapearLibro),
    paginacion: {
      pagina: filtros.pagina,
      limite: filtros.limite,
      total,
      paginas,
      haySiguiente: filtros.pagina < paginas,
      hayAnterior: filtros.pagina > 1
    }
  };
}

export function obtenerLibro(idLibro) {
  const id = validarId(idLibro);
  const fila = obtenerLibroPorId(id);

  if (!fila) {
    throw new ErrorHttp(
      404,
      'LIBRO_NO_ENCONTRADO',
      'El libro solicitado no existe o no está disponible en el catálogo.'
    );
  }

  return {
    ...mapearLibro(fila),
    descripcion: fila.descripcion,
    isbn: fila.isbn,
    edicion: fila.edicion,
    paisCiudad: fila.pais_ciudad,
    cdd: fila.cdd,
    cut: fila.cut,
    categoria: {
      id: fila.categoria_id,
      nombre: fila.categoria_nombre,
      descripcion: fila.categoria_descripcion
    }
  };
}

/**
 * Consulta pública de ejemplares de un título activo.
 * No expone préstamos, estudiantes ni datos internos.
 */
export function obtenerEjemplaresPublicos(idLibro) {
  const id = validarId(idLibro);
  const libro = obtenerLibroPorId(id);

  if (!libro) {
    throw new ErrorHttp(
      404,
      'LIBRO_NO_ENCONTRADO',
      'El libro solicitado no existe o no está disponible en el catálogo.'
    );
  }

  const filas = listarEjemplaresPublicosPorLibro(id);

  return {
    total: filas.length,
    disponibles: filas.filter((fila) => fila.estado === 'disponible').length,
    ejemplares: filas.map((fila) => ({
      codigo: fila.codigo,
      estado: fila.estado,
      disponible: fila.estado === 'disponible'
    }))
  };
}

/**
 * Devuelve la ruta absoluta de una portada válida o null para usar la provisional.
 * portada_ruta se guarda relativa a storage/, por ejemplo: portadas/archivo.jpg.
 * Se rechazan rutas absolutas, escapes fuera de storage/portadas y extensiones no permitidas.
 */
export function obtenerPortada(idLibro) {
  const id = validarId(idLibro);
  const fila = obtenerPortadaPorId(id);

  if (!fila) {
    throw new ErrorHttp(
      404,
      'LIBRO_NO_ENCONTRADO',
      'El libro solicitado no existe o no está disponible en el catálogo.'
    );
  }

  if (!fila.portada_ruta || path.isAbsolute(fila.portada_ruta)) {
    return { rutaAbsoluta: null };
  }

  const carpetaStorage = path.resolve(config.storageDir);
  const carpetaPortadas = path.join(carpetaStorage, 'portadas');
  const rutaSolicitada = path.resolve(carpetaStorage, fila.portada_ruta);

  try {
    const raizReal = fs.realpathSync(carpetaPortadas);
    const rutaReal = fs.realpathSync(rutaSolicitada);
    const relativa = path.relative(raizReal, rutaReal);

    if (relativa.startsWith('..') || path.isAbsolute(relativa)) {
      return { rutaAbsoluta: null };
    }

    if (!EXTENSIONES_PORTADA.has(path.extname(rutaReal).toLowerCase())) {
      return { rutaAbsoluta: null };
    }

    if (!fs.statSync(rutaReal).isFile()) {
      return { rutaAbsoluta: null };
    }

    return { rutaAbsoluta: rutaReal };
  } catch {
    return { rutaAbsoluta: null };
  }
}
