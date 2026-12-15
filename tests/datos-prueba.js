import { obtenerDb } from '../src/database/conexion.js';
import { normalizarTexto } from '../src/utils/texto.js';

/**
 * Datos exclusivos para bases temporales de prueba.
 * Todos los códigos empiezan con TEST- para que nunca se confundan con datos reales.
 */
export function sembrarDatosPrueba() {
  const db = obtenerDb();

  const insertarCategoria = db.prepare(`
    INSERT INTO categorias (nombre, nombre_normalizado, descripcion)
    VALUES (?, ?, ?)
  `);

  const insertarLibro = db.prepare(`
    INSERT INTO libros (
      codigo, titulo, titulo_normalizado, autor, autor_normalizado,
      editorial, anio_publicacion, descripcion, categoria_id, activo, creado_en
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertarEjemplar = db.prepare(`
    INSERT INTO ejemplares (libro_id, codigo, estado)
    VALUES (?, ?, ?)
  `);

  const insertarEstudiante = db.prepare(`
    INSERT INTO estudiantes (cedula, nombre, nombre_normalizado, curso, curso_normalizado)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertarPrestamo = db.prepare(`
    INSERT INTO prestamos (
      codigo, solicitud_id, estudiante_id, ejemplar_id,
      fecha_prestamo, fecha_limite, estado
    ) VALUES (?, ?, ?, ?, ?, ?, 'activo')
  `);

  const sembrar = db.transaction(() => {
    const categoriaLiteratura = insertarCategoria.run(
      'Literatura de prueba',
      normalizarTexto('Literatura de prueba'),
      'Categoría usada solo por las pruebas automáticas.'
    ).lastInsertRowid;

    const categoriaCiencia = insertarCategoria.run(
      'Ciencia de prueba',
      normalizarTexto('Ciencia de prueba'),
      null
    ).lastInsertRowid;

    const categoriaVacia = insertarCategoria.run(
      'Categoría vacía de prueba',
      normalizarTexto('Categoría vacía de prueba'),
      'No debe aparecer en el catálogo público.'
    ).lastInsertRowid;

    function crearLibro({
      codigo,
      titulo,
      autor,
      editorial,
      anio,
      descripcion,
      categoriaId,
      activo = 1,
      creadoEn
    }) {
      return insertarLibro.run(
        codigo,
        titulo,
        normalizarTexto(titulo),
        autor,
        normalizarTexto(autor),
        editorial,
        anio,
        descripcion,
        categoriaId,
        activo,
        creadoEn
      ).lastInsertRowid;
    }

    const libroAnoranzas = crearLibro({
      codigo: 'TEST-001',
      titulo: 'Añoranzas de prueba',
      autor: 'José Núñez',
      editorial: 'Editorial de Prueba',
      anio: 2020,
      descripcion: 'Libro de prueba con dos ejemplares: uno disponible y uno prestado.',
      categoriaId: categoriaLiteratura,
      creadoEn: '2026-12-01 10:00:00'
    });

    const libroProgramacion = crearLibro({
      codigo: 'TEST-002',
      titulo: 'Programación básica de prueba',
      autor: 'Ana Pérez',
      editorial: 'Editorial de Prueba',
      anio: 2021,
      descripcion: 'Libro de prueba con un ejemplar disponible y uno en mantenimiento.',
      categoriaId: categoriaCiencia,
      creadoEn: '2026-12-02 10:00:00'
    });

    const libroHistoria = crearLibro({
      codigo: 'TEST-003',
      titulo: 'Historia sin ejemplares de prueba',
      autor: 'Luis Andrade',
      editorial: null,
      anio: null,
      descripcion: 'Libro de prueba sin ejemplares registrados.',
      categoriaId: categoriaLiteratura,
      creadoEn: '2026-12-03 10:00:00'
    });

    const libroInactivo = crearLibro({
      codigo: 'TEST-004',
      titulo: 'Libro inactivo de prueba',
      autor: 'Autor Inactivo',
      editorial: null,
      anio: 2019,
      descripcion: 'Libro dado de baja lógica; no debe aparecer en el catálogo.',
      categoriaId: categoriaCiencia,
      activo: 0,
      creadoEn: '2026-12-04 10:00:00'
    });

    const ejemplarAnoranzasDisponible = insertarEjemplar.run(
      libroAnoranzas,
      'TEST-001-E1',
      'disponible'
    ).lastInsertRowid;

    const ejemplarAnoranzasPrestado = insertarEjemplar.run(
      libroAnoranzas,
      'TEST-001-E2',
      'prestado'
    ).lastInsertRowid;

    const ejemplarProgramacionDisponible = insertarEjemplar.run(
      libroProgramacion,
      'TEST-002-E1',
      'disponible'
    ).lastInsertRowid;

    const ejemplarProgramacionMantenimiento = insertarEjemplar.run(
      libroProgramacion,
      'TEST-002-E2',
      'mantenimiento'
    ).lastInsertRowid;

    const ejemplarInactivo = insertarEjemplar.run(
      libroInactivo,
      'TEST-004-E1',
      'disponible'
    ).lastInsertRowid;

    const estudiante = insertarEstudiante.run(
      'TEST-0000000000',
      'Estudiante de Prueba',
      normalizarTexto('Estudiante de Prueba'),
      'Curso de Prueba',
      normalizarTexto('Curso de Prueba')
    ).lastInsertRowid;

    const prestamo = insertarPrestamo.run(
      'TEST-PRESTAMO-001',
      'TEST-SOLICITUD-001',
      estudiante,
      ejemplarAnoranzasPrestado,
      '2026-12-01',
      '2026-12-08'
    ).lastInsertRowid;

    return {
      categorias: {
        literatura: categoriaLiteratura,
        ciencia: categoriaCiencia,
        vacia: categoriaVacia
      },
      libros: {
        anoranzas: libroAnoranzas,
        programacion: libroProgramacion,
        historia: libroHistoria,
        inactivo: libroInactivo
      },
      ejemplares: {
        anoranzasDisponible: ejemplarAnoranzasDisponible,
        anoranzasPrestado: ejemplarAnoranzasPrestado,
        programacionDisponible: ejemplarProgramacionDisponible,
        programacionMantenimiento: ejemplarProgramacionMantenimiento,
        inactivo: ejemplarInactivo
      },
      estudiante,
      prestamo
    };
  });

  return sembrar();
}
