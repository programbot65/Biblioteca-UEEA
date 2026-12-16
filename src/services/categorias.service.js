import {
  actualizarCategoria as actualizarCategoriaRepo,
  contarLibrosActivosEnCategoria,
  contarLibrosEnCategoria,
  crearCategoria as crearCategoriaRepo,
  eliminarCategoria as eliminarCategoriaRepo,
  listarCategoriasAdmin as listarCategoriasAdminRepo,
  listarCategoriasConTitulosActivos,
  obtenerCategoriaPorId,
  obtenerCategoriaPorNombreNormalizado
} from '../repositories/categorias.repo.js';
import { registrarMovimiento } from '../repositories/historial.repo.js';
import { ErrorHttp } from '../utils/errores.js';
import { normalizarTexto } from '../utils/texto.js';
import {
  validarIdPositivo,
  validarTextoOpcional,
  validarTextoRequerido
} from '../utils/validacion.js';

export function listarCategorias() {
  return listarCategoriasConTitulosActivos().map((fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    cantidadLibros: fila.cantidad_libros
  }));
}

function mapearCategoriaAdmin(fila) {
  return {
    id: fila.id,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    cantidadLibros: fila.cantidad_libros,
    cantidadLibrosActivos: fila.cantidad_libros_activos,
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en
  };
}

function validarIdCategoria(valor) {
  return validarIdPositivo(valor, { campo: 'categoría' });
}

function leerDatosCategoria(datos = {}) {
  if (datos === null || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Los datos de la categoría no son válidos.');
  }

  const nombre = validarTextoRequerido(datos.nombre, {
    campo: 'nombre de la categoría',
    min: 2,
    max: 80
  });

  const descripcion = validarTextoOpcional(datos.descripcion, {
    campo: 'descripción',
    max: 500,
    multilinea: true
  });

  return {
    nombre,
    nombreNormalizado: normalizarTexto(nombre),
    descripcion
  };
}

export function listarCategoriasAdmin() {
  return listarCategoriasAdminRepo().map(mapearCategoriaAdmin);
}

export function obtenerCategoriaAdmin(idCategoria) {
  const id = validarIdCategoria(idCategoria);
  const fila = obtenerCategoriaPorId(id);

  if (!fila) {
    throw new ErrorHttp(404, 'CATEGORIA_NO_ENCONTRADA', 'La categoría solicitada no existe.');
  }

  return {
    id: fila.id,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    cantidadLibros: contarLibrosEnCategoria(id),
    cantidadLibrosActivos: contarLibrosActivosEnCategoria(id),
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en
  };
}

export function crearCategoria(datos, administradorId = null) {
  const categoria = leerDatosCategoria(datos);
  const existente = obtenerCategoriaPorNombreNormalizado(categoria.nombreNormalizado);

  if (existente) {
    throw new ErrorHttp(409, 'CATEGORIA_DUPLICADA', 'Ya existe una categoría con ese nombre.');
  }

  const id = crearCategoriaRepo(categoria);

  registrarMovimiento({
    tipo: 'categoria_creada',
    descripcion: `Categoría "${categoria.nombre}" creada.`,
    administradorId
  });

  return obtenerCategoriaAdmin(id);
}

export function actualizarCategoria(idCategoria, datos, administradorId = null) {
  const id = validarIdCategoria(idCategoria);
  const actual = obtenerCategoriaPorId(id);

  if (!actual) {
    throw new ErrorHttp(404, 'CATEGORIA_NO_ENCONTRADA', 'La categoría solicitada no existe.');
  }

  const categoria = leerDatosCategoria(datos);
  const existente = obtenerCategoriaPorNombreNormalizado(categoria.nombreNormalizado);

  if (existente && existente.id !== id) {
    throw new ErrorHttp(409, 'CATEGORIA_DUPLICADA', 'Ya existe otra categoría con ese nombre.');
  }

  actualizarCategoriaRepo(id, categoria);

  registrarMovimiento({
    tipo: 'categoria_actualizada',
    descripcion: `Categoría "${categoria.nombre}" actualizada.`,
    administradorId,
    detalles: { nombreAnterior: actual.nombre }
  });

  return obtenerCategoriaAdmin(id);
}

export function eliminarCategoria(idCategoria, administradorId = null) {
  const id = validarIdCategoria(idCategoria);
  const actual = obtenerCategoriaPorId(id);

  if (!actual) {
    throw new ErrorHttp(404, 'CATEGORIA_NO_ENCONTRADA', 'La categoría solicitada no existe.');
  }

  const libros = contarLibrosEnCategoria(id);

  if (libros > 0) {
    throw new ErrorHttp(
      409,
      'CATEGORIA_EN_USO',
      'No se puede eliminar una categoría que tiene libros asociados. Cambia primero la categoría de esos libros.'
    );
  }

  eliminarCategoriaRepo(id);

  registrarMovimiento({
    tipo: 'categoria_eliminada',
    descripcion: `Categoría "${actual.nombre}" eliminada.`,
    administradorId
  });

  return { id };
}
