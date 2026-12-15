import { listarCategoriasConTitulosActivos } from '../repositories/categorias.repo.js';

export function listarCategorias() {
  return listarCategoriasConTitulosActivos().map((fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    cantidadLibros: fila.cantidad_libros
  }));
}
