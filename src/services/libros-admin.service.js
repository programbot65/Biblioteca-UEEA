import { obtenerDb } from '../database/conexion.js';
import {
  actualizarActivoLibro,
  actualizarDocumentoLibro,
  actualizarLibro as actualizarLibroRepo,
  actualizarPortadaLibro,
  contarLibrosAdmin,
  crearLibro as crearLibroRepo,
  eliminarLibro as eliminarLibroRepo,
  existeCodigoLibro,
  libroTienePrestamos,
  libroTienePrestamosActivos,
  listarLibrosAdmin as listarLibrosAdminRepo,
  obtenerEjemplaresDeLibroParaBorrar,
  obtenerLibroAdminPorId
} from '../repositories/libros.repo.js';
import {
  actualizarEjemplar as actualizarEjemplarRepo,
  crearEjemplar as crearEjemplarRepo,
  ejemplarTienePrestamos,
  eliminarEjemplar as eliminarEjemplarRepo,
  existeCodigoEjemplar,
  listarEjemplaresAdminPorLibro,
  obtenerEjemplarConPrestamoActivo
} from '../repositories/ejemplares.repo.js';
import { obtenerCategoriaPorId } from '../repositories/categorias.repo.js';
import { registrarMovimiento } from '../repositories/historial.repo.js';
import {
  CARPETA_DOCUMENTOS,
  CARPETA_PORTADAS,
  detectarImagen,
  eliminarArchivoEnCarpeta,
  esPdfValido,
  guardarArchivo,
  resolverArchivoEnCarpeta,
  sanitizarNombreArchivo
} from '../utils/archivos.js';
import {
  construirPaginacion,
  leerEnteroConsulta,
  leerPaginacion,
  leerTextoConsulta
} from '../utils/consulta.js';
import { ErrorHttp } from '../utils/errores.js';
import { fechaHoyISO } from '../utils/fechas.js';
import { normalizarTexto } from '../utils/texto.js';
import {
  validarBooleano,
  validarCodigo,
  validarEntero,
  validarIdPositivo,
  validarTextoOpcional,
  validarTextoRequerido
} from '../utils/validacion.js';

const ESTADOS_LIBRO = new Set(['todos', 'activos', 'inactivos']);
const ESTADOS_EJEMPLAR = new Set(['disponible', 'mantenimiento', 'baja']);

function mapearDocumento(fila) {
  if (!fila.documento_ruta) return null;

  return {
    nombre: fila.documento_nombre,
    mime: fila.documento_mime,
    tamano: fila.documento_tamano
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
    descripcion: fila.descripcion,
    isbn: fila.isbn,
    edicion: fila.edicion,
    paisCiudad: fila.pais_ciudad,
    cdd: fila.cdd,
    cut: fila.cut,
    categoria: {
      id: fila.categoria_id,
      nombre: fila.categoria_nombre
    },
    activo: Boolean(fila.activo),
    portada: fila.portada_ruta
      ? `/api/admin/libros/${fila.id}/portada?v=${encodeURIComponent(fila.actualizado_en ?? '')}`
      : null,
    documento: mapearDocumento(fila),
    ejemplares: {
      total: fila.ejemplares_totales,
      disponibles: fila.ejemplares_disponibles,
      prestados: fila.ejemplares_prestados,
      mantenimiento: fila.ejemplares_mantenimiento,
      baja: fila.ejemplares_baja
    },
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en
  };
}

function mapearEjemplar(fila, hoy) {
  const prestamoActivo = fila.prestamo_id
    ? {
        id: fila.prestamo_id,
        codigo: fila.prestamo_codigo,
        fechaLimite: fila.prestamo_fecha_limite,
        vencido: fila.prestamo_fecha_limite < hoy,
        estudiante: {
          nombres: fila.estudiante_nombres ?? '',
          apellidos: fila.estudiante_apellidos ?? '',
          nombreCompleto:
            [fila.estudiante_nombres, fila.estudiante_apellidos].filter(Boolean).join(' ') ||
            fila.estudiante_nombre ||
            ''
        }
      }
    : null;

  return {
    id: fila.id,
    codigo: fila.codigo,
    estado: fila.estado,
    disponible: fila.estado === 'disponible',
    prestamoActivo,
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en
  };
}

function validarIdLibro(valor) {
  return validarIdPositivo(valor, { campo: 'libro' });
}

function validarIdEjemplar(valor) {
  return validarIdPositivo(valor, { campo: 'ejemplar' });
}

function buscarLibroAdmin(id) {
  const fila = obtenerLibroAdminPorId(id);

  if (!fila) {
    throw new ErrorHttp(404, 'LIBRO_NO_ENCONTRADO', 'El libro solicitado no existe.');
  }

  return fila;
}

function leerEstadoLibro(valor) {
  const estado = typeof valor === 'string' && valor.trim() ? valor.trim() : 'todos';

  if (!ESTADOS_LIBRO.has(estado)) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      'El parámetro "estado" debe ser "todos", "activos" o "inactivos".'
    );
  }

  return estado;
}

export function listarLibrosAdmin(consulta = {}) {
  const busqueda = normalizarTexto(leerTextoConsulta(consulta.q, 'q', 100));
  const categoriaId = leerEnteroConsulta(consulta.categoria, 'categoria', {
    porDefecto: null,
    minimo: 1,
    maximo: 2147483647
  });
  const estado = leerEstadoLibro(consulta.estado);
  const { pagina, limite, offset } = leerPaginacion(consulta);
  const filtros = { busqueda, categoriaId, estado, limite, offset };
  const filas = listarLibrosAdminRepo(filtros);
  const total = contarLibrosAdmin(filtros);

  return {
    datos: filas.map(mapearLibro),
    paginacion: construirPaginacion({ pagina, limite, total })
  };
}

export function obtenerLibroAdmin(idLibro) {
  const id = validarIdLibro(idLibro);
  const fila = buscarLibroAdmin(id);
  const hoy = fechaHoyISO();

  return {
    ...mapearLibro(fila),
    ejemplaresLista: listarEjemplaresAdminPorLibro(id).map((ejemplar) =>
      mapearEjemplar(ejemplar, hoy)
    )
  };
}

function validarCategoria(categoriaId) {
  const id = validarIdPositivo(categoriaId, {
    campo: 'categoría',
    codigo: 'CATEGORIA_INVALIDA'
  });

  if (!obtenerCategoriaPorId(id)) {
    throw new ErrorHttp(400, 'CATEGORIA_INVALIDA', 'La categoría seleccionada no existe.');
  }

  return id;
}

function leerDatosLibro(datos = {}) {
  if (datos === null || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Los datos del libro no son válidos.');
  }

  const codigo = validarCodigo(datos.codigo, {
    campo: 'código del libro',
    min: 2,
    max: 40
  });
  const titulo = validarTextoRequerido(datos.titulo, {
    campo: 'título',
    min: 1,
    max: 200
  });
  const autor = validarTextoRequerido(datos.autor, {
    campo: 'autor',
    min: 1,
    max: 150
  });
  const editorial = validarTextoOpcional(datos.editorial, {
    campo: 'editorial',
    max: 120
  });
  const descripcion = validarTextoOpcional(datos.descripcion, {
    campo: 'descripción',
    max: 3000,
    multilinea: true
  });
  const isbn = validarTextoOpcional(datos.isbn, { campo: 'ISBN', max: 20 });
  const edicion = validarTextoOpcional(datos.edicion, { campo: 'edición', max: 40 });
  const paisCiudad = validarTextoOpcional(datos.paisCiudad, { campo: 'país o ciudad', max: 120 });
  const cdd = validarTextoOpcional(datos.cdd, { campo: 'clasificación CDD', max: 40 });
  const cut = validarTextoOpcional(datos.cut, { campo: 'código CUT', max: 40 });

  let anioPublicacion = null;

  if (datos.anioPublicacion !== undefined && datos.anioPublicacion !== null && datos.anioPublicacion !== '') {
    anioPublicacion = validarEntero(datos.anioPublicacion, {
      campo: 'año de publicación',
      min: 1000,
      max: 2100
    });
  }

  return {
    codigo,
    titulo,
    tituloNormalizado: normalizarTexto(titulo),
    autor,
    autorNormalizado: normalizarTexto(autor),
    editorial,
    anioPublicacion,
    descripcion,
    isbn,
    edicion,
    paisCiudad,
    cdd,
    cut,
    categoriaId: validarCategoria(datos.categoriaId)
  };
}

export function crearLibro(datos, administradorId = null) {
  const libro = leerDatosLibro(datos);

  if (existeCodigoLibro(libro.codigo)) {
    throw new ErrorHttp(409, 'CODIGO_DUPLICADO', 'Ya existe un libro con ese código.');
  }

  const id = crearLibroRepo(libro);

  registrarMovimiento({
    tipo: 'libro_creado',
    descripcion: `Libro "${libro.titulo}" (${libro.codigo}) registrado.`,
    administradorId,
    libroId: id
  });

  return obtenerLibroAdmin(id);
}

export function actualizarLibro(idLibro, datos, administradorId = null) {
  const id = validarIdLibro(idLibro);
  const actual = buscarLibroAdmin(id);
  const libro = leerDatosLibro(datos);

  if (existeCodigoLibro(libro.codigo, id)) {
    throw new ErrorHttp(409, 'CODIGO_DUPLICADO', 'Ya existe otro libro con ese código.');
  }

  actualizarLibroRepo(id, libro);

  registrarMovimiento({
    tipo: 'libro_actualizado',
    descripcion: `Libro "${libro.titulo}" (${libro.codigo}) actualizado.`,
    administradorId,
    libroId: id,
    detalles: { codigoAnterior: actual.codigo }
  });

  return obtenerLibroAdmin(id);
}

export function cambiarEstadoLibro(idLibro, datos = {}, administradorId = null) {
  const id = validarIdLibro(idLibro);
  const actual = buscarLibroAdmin(id);
  const activo = validarBooleano(datos.activo, { campo: 'activo' });

  if (Boolean(actual.activo) === activo) {
    return obtenerLibroAdmin(id);
  }

  if (!activo && libroTienePrestamosActivos(id)) {
    throw new ErrorHttp(
      409,
      'LIBRO_CON_PRESTAMOS_ACTIVOS',
      'No se puede dar de baja un libro que tiene préstamos activos.'
    );
  }

  actualizarActivoLibro(id, activo);

  registrarMovimiento({
    tipo: activo ? 'libro_restaurado' : 'libro_desactivado',
    descripcion: `Libro "${actual.titulo}" (${actual.codigo}) ${activo ? 'restaurado' : 'dado de baja'}.`,
    administradorId,
    libroId: id
  });

  return obtenerLibroAdmin(id);
}

export function eliminarLibro(idLibro, administradorId = null) {
  const id = validarIdLibro(idLibro);
  const actual = buscarLibroAdmin(id);

  if (libroTienePrestamosActivos(id)) {
    throw new ErrorHttp(
      409,
      'LIBRO_CON_PRESTAMOS_ACTIVOS',
      'No se puede eliminar un libro que tiene préstamos activos.'
    );
  }

  if (libroTienePrestamos(id)) {
    if (actual.activo) {
      actualizarActivoLibro(id, false);
      registrarMovimiento({
        tipo: 'libro_desactivado',
        descripcion: `Libro "${actual.titulo}" (${actual.codigo}) dado de baja porque conserva historial de préstamos.`,
        administradorId,
        libroId: id,
        detalles: { motivo: 'historial' }
      });
    }

    return { id, accion: 'desactivado' };
  }

  const ejemplares = obtenerEjemplaresDeLibroParaBorrar(id);
  const db = obtenerDb();

  const borrar = db.transaction(() => {
    for (const ejemplar of ejemplares) {
      eliminarEjemplarRepo(ejemplar.id);
    }
    eliminarLibroRepo(id);
  });

  borrar();

  eliminarArchivoEnCarpeta(CARPETA_PORTADAS, actual.portada_ruta);
  eliminarArchivoEnCarpeta(CARPETA_DOCUMENTOS, actual.documento_ruta);

  registrarMovimiento({
    tipo: 'libro_eliminado',
    descripcion: `Libro "${actual.titulo}" (${actual.codigo}) eliminado definitivamente.`,
    administradorId,
    detalles: { codigo: actual.codigo, titulo: actual.titulo, ejemplares: ejemplares.length }
  });

  return { id, accion: 'eliminado' };
}

/* ------------------------------------------------------------------ */
/* Portada                                                             */
/* ------------------------------------------------------------------ */

export function subirPortadaLibro(idLibro, archivo, administradorId = null) {
  const id = validarIdLibro(idLibro);
  const actual = buscarLibroAdmin(id);

  if (!archivo || !Buffer.isBuffer(archivo.buffer)) {
    throw new ErrorHttp(400, 'ARCHIVO_REQUERIDO', 'Selecciona una imagen para la portada.');
  }

  const tipo = detectarImagen(archivo.buffer);

  if (!tipo) {
    throw new ErrorHttp(
      400,
      'ARCHIVO_INVALIDO',
      'La portada debe ser una imagen válida en formato JPG, PNG, WebP, GIF o AVIF.'
    );
  }

  const ruta = guardarArchivo(CARPETA_PORTADAS, archivo.buffer, tipo.extension);

  try {
    actualizarPortadaLibro(id, ruta);
  } catch (error) {
    eliminarArchivoEnCarpeta(CARPETA_PORTADAS, ruta);
    throw error;
  }

  eliminarArchivoEnCarpeta(CARPETA_PORTADAS, actual.portada_ruta);

  registrarMovimiento({
    tipo: 'portada_actualizada',
    descripcion: `Portada actualizada para "${actual.titulo}" (${actual.codigo}).`,
    administradorId,
    libroId: id,
    detalles: { mime: tipo.mime, tamano: archivo.size ?? archivo.buffer.length }
  });

  return obtenerLibroAdmin(id);
}

export function obtenerPortadaLibroAdmin(idLibro) {
  const id = validarIdLibro(idLibro);
  const fila = buscarLibroAdmin(id);

  if (!fila.portada_ruta) {
    throw new ErrorHttp(404, 'PORTADA_NO_ENCONTRADA', 'Este libro no tiene una portada registrada.');
  }

  const rutaAbsoluta = resolverArchivoEnCarpeta(CARPETA_PORTADAS, fila.portada_ruta);

  if (!rutaAbsoluta) {
    throw new ErrorHttp(404, 'PORTADA_NO_ENCONTRADA', 'La portada del libro no está disponible.');
  }

  return { rutaAbsoluta };
}

export function eliminarPortadaLibro(idLibro, administradorId = null) {
  const id = validarIdLibro(idLibro);
  const actual = buscarLibroAdmin(id);

  if (!actual.portada_ruta) {
    throw new ErrorHttp(404, 'PORTADA_NO_ENCONTRADA', 'Este libro no tiene una portada registrada.');
  }

  actualizarPortadaLibro(id, null);
  eliminarArchivoEnCarpeta(CARPETA_PORTADAS, actual.portada_ruta);

  registrarMovimiento({
    tipo: 'portada_eliminada',
    descripcion: `Portada eliminada de "${actual.titulo}" (${actual.codigo}).`,
    administradorId,
    libroId: id
  });

  return obtenerLibroAdmin(id);
}

/* ------------------------------------------------------------------ */
/* Documento digital                                                   */
/* ------------------------------------------------------------------ */

export function subirDocumentoLibro(idLibro, archivo, administradorId = null) {
  const id = validarIdLibro(idLibro);
  const actual = buscarLibroAdmin(id);

  if (!archivo || !Buffer.isBuffer(archivo.buffer)) {
    throw new ErrorHttp(400, 'ARCHIVO_REQUERIDO', 'Selecciona un archivo PDF.');
  }

  if (!esPdfValido(archivo.buffer)) {
    throw new ErrorHttp(
      400,
      'ARCHIVO_INVALIDO',
      'El documento debe ser un archivo PDF válido.'
    );
  }

  const ruta = guardarArchivo(CARPETA_DOCUMENTOS, archivo.buffer, '.pdf');
  const nombre = sanitizarNombreArchivo(archivo.originalname);

  try {
    actualizarDocumentoLibro(id, {
      ruta,
      nombre,
      mime: 'application/pdf',
      tamano: archivo.size ?? archivo.buffer.length
    });
  } catch (error) {
    eliminarArchivoEnCarpeta(CARPETA_DOCUMENTOS, ruta);
    throw error;
  }

  eliminarArchivoEnCarpeta(CARPETA_DOCUMENTOS, actual.documento_ruta);

  registrarMovimiento({
    tipo: 'documento_actualizado',
    descripcion: `Documento digital actualizado para "${actual.titulo}" (${actual.codigo}).`,
    administradorId,
    libroId: id,
    detalles: { nombre, tamano: archivo.size ?? archivo.buffer.length }
  });

  return obtenerLibroAdmin(id);
}

export function eliminarDocumentoLibro(idLibro, administradorId = null) {
  const id = validarIdLibro(idLibro);
  const actual = buscarLibroAdmin(id);

  if (!actual.documento_ruta) {
    throw new ErrorHttp(
      404,
      'DOCUMENTO_NO_ENCONTRADO',
      'Este libro no tiene un documento digital registrado.'
    );
  }

  actualizarDocumentoLibro(id, { ruta: null, nombre: null, mime: null, tamano: null });
  eliminarArchivoEnCarpeta(CARPETA_DOCUMENTOS, actual.documento_ruta);

  registrarMovimiento({
    tipo: 'documento_eliminado',
    descripcion: `Documento digital eliminado de "${actual.titulo}" (${actual.codigo}).`,
    administradorId,
    libroId: id
  });

  return obtenerLibroAdmin(id);
}

/* ------------------------------------------------------------------ */
/* Ejemplares                                                          */
/* ------------------------------------------------------------------ */

export function listarEjemplaresDeLibro(idLibro) {
  const id = validarIdLibro(idLibro);
  buscarLibroAdmin(id);
  const hoy = fechaHoyISO();

  return listarEjemplaresAdminPorLibro(id).map((fila) => mapearEjemplar(fila, hoy));
}

function validarEstadoEjemplar(valor) {
  if (valor === 'prestado') {
    throw new ErrorHttp(
      400,
      'ESTADO_INVALIDO',
      'El estado "prestado" solo lo asigna el sistema al registrar un préstamo.'
    );
  }

  if (typeof valor !== 'string' || !ESTADOS_EJEMPLAR.has(valor)) {
    throw new ErrorHttp(
      400,
      'ESTADO_INVALIDO',
      'El estado del ejemplar debe ser "disponible", "mantenimiento" o "baja".'
    );
  }

  return valor;
}

export function crearEjemplar(idLibro, datos = {}, administradorId = null) {
  const libroId = validarIdLibro(idLibro);
  const libro = buscarLibroAdmin(libroId);

  if (!libro.activo) {
    throw new ErrorHttp(
      409,
      'LIBRO_INACTIVO',
      'El libro está dado de baja. Restáuralo antes de agregar ejemplares.'
    );
  }

  const codigo = validarCodigo(datos.codigo, {
    campo: 'código del ejemplar',
    min: 2,
    max: 40
  });

  if (existeCodigoEjemplar(codigo)) {
    throw new ErrorHttp(409, 'CODIGO_DUPLICADO', 'Ya existe un ejemplar con ese código.');
  }

  const estado =
    datos.estado === undefined || datos.estado === null || datos.estado === ''
      ? 'disponible'
      : validarEstadoEjemplar(datos.estado);

  const id = crearEjemplarRepo({ libroId, codigo, estado });

  registrarMovimiento({
    tipo: 'ejemplar_creado',
    descripcion: `Ejemplar ${codigo} agregado a "${libro.titulo}".`,
    administradorId,
    libroId,
    ejemplarId: id
  });

  return listarEjemplaresDeLibro(libroId).find((ejemplar) => ejemplar.id === id);
}

export function actualizarEjemplar(idEjemplar, datos = {}, administradorId = null) {
  const id = validarIdEjemplar(idEjemplar);
  const actual = obtenerEjemplarConPrestamoActivo(id);

  if (!actual) {
    throw new ErrorHttp(404, 'EJEMPLAR_NO_ENCONTRADO', 'El ejemplar solicitado no existe.');
  }

  const libro = buscarLibroAdmin(actual.libro_id);
  const codigo = validarCodigo(datos.codigo ?? actual.codigo, {
    campo: 'código del ejemplar',
    min: 2,
    max: 40
  });

  if (existeCodigoEjemplar(codigo, id)) {
    throw new ErrorHttp(409, 'CODIGO_DUPLICADO', 'Ya existe otro ejemplar con ese código.');
  }

  const estado =
    datos.estado === undefined || datos.estado === null || datos.estado === ''
      ? actual.estado
      : validarEstadoEjemplar(datos.estado);

  if (actual.prestamo_id && estado !== actual.estado) {
    throw new ErrorHttp(
      409,
      'EJEMPLAR_PRESTADO',
      'No se puede cambiar el estado de un ejemplar con un préstamo activo.'
    );
  }

  actualizarEjemplarRepo(id, { codigo, estado });

  registrarMovimiento({
    tipo: 'ejemplar_actualizado',
    descripcion: `Ejemplar ${codigo} de "${libro.titulo}" actualizado.`,
    administradorId,
    libroId: libro.id,
    ejemplarId: id,
    detalles: { estadoAnterior: actual.estado, estado }
  });

  return listarEjemplaresDeLibro(libro.id).find((ejemplar) => ejemplar.id === id);
}

export function eliminarEjemplar(idEjemplar, administradorId = null) {
  const id = validarIdEjemplar(idEjemplar);
  const actual = obtenerEjemplarConPrestamoActivo(id);

  if (!actual) {
    throw new ErrorHttp(404, 'EJEMPLAR_NO_ENCONTRADO', 'El ejemplar solicitado no existe.');
  }

  if (actual.prestamo_id) {
    throw new ErrorHttp(
      409,
      'EJEMPLAR_PRESTADO',
      'No se puede eliminar un ejemplar con un préstamo activo.'
    );
  }

  const libro = buscarLibroAdmin(actual.libro_id);

  if (ejemplarTienePrestamos(id)) {
    throw new ErrorHttp(
      409,
      'EJEMPLAR_CON_HISTORIAL',
      'No se puede eliminar un ejemplar con préstamos registrados. Cámbialo a estado de baja.'
    );
  }

  eliminarEjemplarRepo(id);

  registrarMovimiento({
    tipo: 'ejemplar_eliminado',
    descripcion: `Ejemplar ${actual.codigo} eliminado de "${libro.titulo}".`,
    administradorId,
    libroId: libro.id
  });

  return { id };
}
