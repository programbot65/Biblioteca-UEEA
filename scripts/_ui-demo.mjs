/**
 * Script TEMPORAL de verificación visual.
 * Crea una base de demostración fuera de storage/biblioteca.db.
 * Se elimina al terminar la revisión de la interfaz.
 */
import fs from 'node:fs';
import { abrirDb, cerrarDb } from '../src/database/conexion.js';
import { inicializarBase } from '../src/database/inicializacion.js';
import { normalizarTexto } from '../src/utils/texto.js';

const rutaBase = process.env.DB_PATH;
const rutaStorage = process.env.STORAGE_DIR;

if (!rutaBase || !rutaStorage) {
  throw new Error('DB_PATH y STORAGE_DIR son obligatorios para la demostración.');
}

fs.mkdirSync(rutaStorage, { recursive: true });
abrirDb(rutaBase);
inicializarBase();

const db = abrirDb(rutaBase);

const categorias = [
  {
    nombre: 'Literatura',
    descripcion: 'Novela, poesía y clásicos para leer y releer.'
  },
  {
    nombre: 'Ciencia y tecnología',
    descripcion: 'Descubrimientos, naturaleza y el mundo que nos rodea.'
  },
  {
    nombre: 'Historia y sociedad',
    descripcion: 'Miradas al pasado y a las sociedades que construimos.'
  }
];

const libros = [
  ['UI-DEMO-001', 'Cien años de soledad', 'Gabriel García Márquez', 'Sudamericana', 1967, 'Una saga familiar que atraviesa generaciones en el mítico pueblo de Macondo.', 0, ['disponible', 'prestado']],
  ['UI-DEMO-002', 'El principito', 'Antoine de Saint-Exupéry', 'Salamandra', 1943, 'Una historia breve y luminosa sobre la amistad, la ternura y lo esencial.', 0, ['disponible', 'disponible', 'disponible']],
  ['UI-DEMO-003', 'Rayuela', 'Julio Cortázar', 'Alfaguara', 1963, 'Una novela que invita a elegir el orden de la lectura y a perderse en París.', 0, ['mantenimiento']],
  ['UI-DEMO-004', 'La casa de los espíritus', 'Isabel Allende', 'Plaza & Janés', 1982, 'La historia de una familia marcada por la memoria, los afectos y los cambios del siglo.', 0, ['disponible']],
  ['UI-DEMO-005', 'Breve historia del tiempo', 'Stephen Hawking', 'Crítica', 1988, 'Un recorrido accesible por el origen del universo, el tiempo y los agujeros negros.', 1, ['disponible', 'prestado']],
  ['UI-DEMO-006', 'Cosmos', 'Carl Sagan', 'Planeta', 1980, 'Un viaje por el universo y por la historia de la curiosidad humana.', 1, ['disponible']],
  ['UI-DEMO-007', 'El código de la vida', 'Walter Isaacson', 'Debate', 2021, 'La historia de los descubrimientos que transformaron la biología moderna.', 1, ['disponible', 'disponible']],
  ['UI-DEMO-008', 'Sapiens', 'Yuval Noah Harari', 'Debate', 2011, 'Una mirada amplia a la historia de la humanidad y a las ideas que la definieron.', 2, ['disponible', 'prestado']],
  ['UI-DEMO-009', 'La historia del arte', 'E. H. Gombrich', 'Phaidon', 1950, 'Un clásico para comprender las obras, los artistas y las épocas del arte.', 2, ['disponible']],
  ['UI-DEMO-010', '1984', 'George Orwell', 'Debolsillo', 1949, 'Una novela sobre la vigilancia, el poder y la libertad de pensar.', 0, ['disponible', 'prestado']],
  ['UI-DEMO-011', 'Fahrenheit 451', 'Ray Bradbury', 'Minotauro', 1953, 'Una distopía sobre los libros, la memoria y el derecho a imaginar.', 0, ['disponible']],
  ['UI-DEMO-012', 'El nombre de la rosa', 'Umberto Eco', 'Lumen', 1980, 'Un misterio medieval entre bibliotecas, secretos y conocimiento prohibido.', 0, ['disponible', 'mantenimiento']],
  ['UI-DEMO-013', 'Una breve historia de casi todo', 'Bill Bryson', 'RBA', 2003, 'Un recorrido ameno por la ciencia y por las grandes preguntas de la vida.', 1, ['disponible']],
  ['UI-DEMO-014', 'Mujeres que corren con los lobos', 'Clarissa Pinkola Estés', 'Ediciones B', 1992, 'Relatos y reflexiones sobre la intuición, la creatividad y la voz propia.', 2, ['disponible', 'disponible']],
  ['UI-DEMO-015', 'El arte de la guerra', 'Sun Tzu', 'Alianza Editorial', 1999, 'Un tratado clásico sobre estrategia, liderazgo y toma de decisiones.', 2, ['disponible']],
  ['UI-DEMO-016', 'Don Quijote de la Mancha', 'Miguel de Cervantes', 'Real Academia Española', 1605, 'La gran novela de la literatura en español: aventura, humor y sueños.', 0, ['disponible', 'prestado', 'prestado']],
  ['UI-DEMO-017', 'La Odisea', 'Homero', 'Gredos', 1993, 'El viaje de Ulises, una epopeya sobre la astucia, el regreso y la hospitalidad.', 2, ['disponible']],
  ['UI-DEMO-018', 'El universo elegante', 'Brian Greene', 'Crítica', 1999, 'Una introducción a las teorías que buscan explicar la estructura del cosmos.', 1, ['disponible', 'prestado']]
];

const insertarCategoria = db.prepare(`
  INSERT INTO categorias (nombre, nombre_normalizado, descripcion)
  VALUES (?, ?, ?)
`);

const insertarLibro = db.prepare(`
  INSERT INTO libros (
    codigo, titulo, titulo_normalizado, autor, autor_normalizado,
    editorial, anio_publicacion, descripcion, categoria_id, activo, creado_en
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
`);

const insertarEjemplar = db.prepare(`
  INSERT INTO ejemplares (libro_id, codigo, estado)
  VALUES (?, ?, ?)
`);

const sembrar = db.transaction(() => {
  const idsCategorias = categorias.map(
    (categoria) =>
      insertarCategoria.run(
        categoria.nombre,
        normalizarTexto(categoria.nombre),
        categoria.descripcion
      ).lastInsertRowid
  );

  libros.forEach((libro, indice) => {
    const [codigo, titulo, autor, editorial, anio, descripcion, categoriaIndice, estados] = libro;
    const creadoEn = `2026-11-${String(Math.max(1, 30 - indice)).padStart(2, '0')} 10:00:00`;

    const idLibro = insertarLibro.run(
      codigo,
      titulo,
      normalizarTexto(titulo),
      autor,
      normalizarTexto(autor),
      editorial,
      anio,
      descripcion,
      idsCategorias[categoriaIndice],
      creadoEn
    ).lastInsertRowid;

    estados.forEach((estado, numero) => {
      insertarEjemplar.run(idLibro, `${codigo}-E${numero + 1}`, estado);
    });
  });
});

sembrar();
cerrarDb();
console.log('Base de demostración creada en:', rutaBase);
