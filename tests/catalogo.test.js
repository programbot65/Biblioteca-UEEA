import test from 'node:test';
import assert from 'node:assert/strict';
import { obtenerDb } from '../src/database/conexion.js';
import { iniciarApp } from './helpers.js';

async function pedirJson(baseUrl, ruta) {
  const respuesta = await fetch(`${baseUrl}${ruta}`);
  const cuerpo = await respuesta.json();
  return { respuesta, cuerpo };
}

test('GET /api/inicio devuelve cifras reales y reglas públicas', async (t) => {
  const { baseUrl } = await iniciarApp(t, { sembrar: true });
  const { respuesta, cuerpo } = await pedirJson(baseUrl, '/api/inicio');

  assert.equal(respuesta.status, 200);
  assert.deepEqual(cuerpo.datos, {
    titulos: 3,
    ejemplares: 4,
    ejemplaresDisponibles: 2,
    categorias: 2,
    reglas: {
      maxLibrosPorEstudiante: 3,
      diasPrestamo: 7,
      renovacionPermitida: true,
      maxRenovaciones: 1,
      diasRenovacion: 7,
      bloquearVencidos: true
    }
  });
});

test('GET /api/categorias cuenta solo títulos activos y omite categorías vacías', async (t) => {
  const { baseUrl } = await iniciarApp(t, { sembrar: true });
  const { respuesta, cuerpo } = await pedirJson(baseUrl, '/api/categorias');

  assert.equal(respuesta.status, 200);
  assert.equal(cuerpo.datos.length, 2);
  assert.deepEqual(
    cuerpo.datos.map((categoria) => categoria.nombre),
    ['Ciencia de prueba', 'Literatura de prueba']
  );
  assert.equal(
    cuerpo.datos.find((categoria) => categoria.nombre === 'Ciencia de prueba').cantidadLibros,
    1
  );
  assert.equal(
    cuerpo.datos.find((categoria) => categoria.nombre === 'Literatura de prueba').cantidadLibros,
    2
  );
  assert.ok(!cuerpo.datos.some((categoria) => categoria.nombre === 'Categoría vacía de prueba'));
});

test('GET /api/libros lista solo libros activos con disponibilidad real', async (t) => {
  const { baseUrl, datos } = await iniciarApp(t, { sembrar: true });
  const { respuesta, cuerpo } = await pedirJson(baseUrl, '/api/libros');

  assert.equal(respuesta.status, 200);
  assert.equal(cuerpo.paginacion.total, 3);
  assert.equal(cuerpo.datos.length, 3);
  assert.deepEqual(
    cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-001', 'TEST-003', 'TEST-002']
  );
  assert.ok(!cuerpo.datos.some((libro) => libro.codigo === 'TEST-004'));

  const anoranzas = cuerpo.datos.find((libro) => libro.codigo === 'TEST-001');
  assert.deepEqual(anoranzas.categoria, {
    id: datos.categorias.literatura,
    nombre: 'Literatura de prueba'
  });
  assert.equal(anoranzas.ejemplaresTotales, 2);
  assert.equal(anoranzas.ejemplaresDisponibles, 1);
  assert.equal(anoranzas.disponible, true);
  assert.equal(anoranzas.portada, `/api/libros/${anoranzas.id}/portada`);

  const programacion = cuerpo.datos.find((libro) => libro.codigo === 'TEST-002');
  assert.equal(programacion.ejemplaresTotales, 2);
  assert.equal(programacion.ejemplaresDisponibles, 1);
  assert.equal(programacion.disponible, true);

  const historia = cuerpo.datos.find((libro) => libro.codigo === 'TEST-003');
  assert.equal(historia.ejemplaresTotales, 0);
  assert.equal(historia.ejemplaresDisponibles, 0);
  assert.equal(historia.disponible, false);
});

test('GET /api/libros busca por título, autor y código sin distinguir tildes ni mayúsculas', async (t) => {
  const { baseUrl } = await iniciarApp(t, { sembrar: true });

  const casos = [
    ['anoranzas', 'TEST-001'],
    ['ANORANZAS', 'TEST-001'],
    ['nunez', 'TEST-001'],
    ['JOSÉ', 'TEST-001'],
    ['programacion', 'TEST-002'],
    ['TEST-002', 'TEST-002'],
    ['test-002', 'TEST-002'],
    ['002', 'TEST-002']
  ];

  for (const [consulta, codigoEsperado] of casos) {
    const { respuesta, cuerpo } = await pedirJson(
      baseUrl,
      `/api/libros?q=${encodeURIComponent(consulta)}`
    );

    assert.equal(respuesta.status, 200, `q=${consulta}`);
    assert.equal(cuerpo.paginacion.total, 1, `q=${consulta}`);
    assert.equal(cuerpo.datos[0].codigo, codigoEsperado, `q=${consulta}`);
  }

  const comodin = await pedirJson(baseUrl, '/api/libros?q=%25');
  assert.equal(comodin.respuesta.status, 200);
  assert.equal(comodin.cuerpo.paginacion.total, 0);
});

test('GET /api/libros filtra por categoría y disponibilidad', async (t) => {
  const { baseUrl, datos } = await iniciarApp(t, { sembrar: true });

  const literatura = await pedirJson(
    baseUrl,
    `/api/libros?categoria=${datos.categorias.literatura}`
  );
  assert.equal(literatura.cuerpo.paginacion.total, 2);
  assert.deepEqual(
    literatura.cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-001', 'TEST-003']
  );

  const categoriaVacia = await pedirJson(
    baseUrl,
    `/api/libros?categoria=${datos.categorias.vacia}`
  );
  assert.equal(categoriaVacia.cuerpo.paginacion.total, 0);

  const disponibles = await pedirJson(baseUrl, '/api/libros?disponibilidad=disponibles');
  assert.equal(disponibles.cuerpo.paginacion.total, 2);
  assert.deepEqual(
    disponibles.cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-001', 'TEST-002']
  );

  const combinado = await pedirJson(
    baseUrl,
    `/api/libros?categoria=${datos.categorias.literatura}&disponibilidad=disponibles`
  );
  assert.equal(combinado.cuerpo.paginacion.total, 1);
  assert.equal(combinado.cuerpo.datos[0].codigo, 'TEST-001');

  const todas = await pedirJson(baseUrl, '/api/libros?disponibilidad=todas');
  assert.equal(todas.cuerpo.paginacion.total, 3);
});

test('GET /api/libros pagina y ordena de forma estable', async (t) => {
  const { baseUrl } = await iniciarApp(t, { sembrar: true });

  const primera = await pedirJson(baseUrl, '/api/libros?limite=2&pagina=1');
  assert.deepEqual(
    primera.cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-001', 'TEST-003']
  );
  assert.deepEqual(primera.cuerpo.paginacion, {
    pagina: 1,
    limite: 2,
    total: 3,
    paginas: 2,
    haySiguiente: true,
    hayAnterior: false
  });

  const segunda = await pedirJson(baseUrl, '/api/libros?limite=2&pagina=2');
  assert.deepEqual(
    segunda.cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-002']
  );
  assert.equal(segunda.cuerpo.paginacion.haySiguiente, false);
  assert.equal(segunda.cuerpo.paginacion.hayAnterior, true);

  const fueraDeRango = await pedirJson(baseUrl, '/api/libros?limite=2&pagina=3');
  assert.equal(fueraDeRango.cuerpo.datos.length, 0);
  assert.equal(fueraDeRango.cuerpo.paginacion.total, 3);

  const porAutor = await pedirJson(baseUrl, '/api/libros?orden=autor');
  assert.deepEqual(
    porAutor.cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-002', 'TEST-001', 'TEST-003']
  );

  const recientes = await pedirJson(baseUrl, '/api/libros?orden=recientes');
  assert.deepEqual(
    recientes.cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-003', 'TEST-002', 'TEST-001']
  );
});

test('GET /api/libros rechaza parámetros inválidos con JSON 400', async (t) => {
  const { baseUrl } = await iniciarApp(t, { sembrar: true });

  const rutasInvalidas = [
    '/api/libros?pagina=0',
    '/api/libros?pagina=abc',
    '/api/libros?limite=0',
    '/api/libros?limite=51',
    '/api/libros?disponibilidad=quiza',
    '/api/libros?orden=precio',
    '/api/libros?categoria=abc',
    '/api/libros?categoria=0',
    `/api/libros?q=${'a'.repeat(101)}`
  ];

  for (const ruta of rutasInvalidas) {
    const { respuesta, cuerpo } = await pedirJson(baseUrl, ruta);
    assert.equal(respuesta.status, 400, ruta);
    assert.equal(cuerpo.error.codigo, 'PARAMETRO_INVALIDO', ruta);
  }
});

test('GET /api/libros/:id devuelve la ficha pública del libro', async (t) => {
  const { baseUrl, datos } = await iniciarApp(t, { sembrar: true });
  const { respuesta, cuerpo } = await pedirJson(
    baseUrl,
    `/api/libros/${datos.libros.anoranzas}`
  );

  assert.equal(respuesta.status, 200);
  assert.deepEqual(cuerpo.datos, {
    id: datos.libros.anoranzas,
    codigo: 'TEST-001',
    titulo: 'Añoranzas de prueba',
    autor: 'José Núñez',
    editorial: 'Editorial de Prueba',
    anioPublicacion: 2020,
    categoria: {
      id: datos.categorias.literatura,
      nombre: 'Literatura de prueba',
      descripcion: 'Categoría usada solo por las pruebas automáticas.'
    },
    portada: `/api/libros/${datos.libros.anoranzas}/portada`,
    ejemplaresTotales: 2,
    ejemplaresDisponibles: 1,
    disponible: true,
    descripcion: 'Libro de prueba con dos ejemplares: uno disponible y uno prestado.',
    isbn: null,
    edicion: null,
    paisCiudad: null,
    cdd: null,
    cut: null
  });
});

test('GET /api/libros/:id responde 404 para libros inexistentes o inactivos', async (t) => {
  const { baseUrl, datos } = await iniciarApp(t, { sembrar: true });

  const inexistente = await pedirJson(baseUrl, '/api/libros/999999');
  assert.equal(inexistente.respuesta.status, 404);
  assert.equal(inexistente.cuerpo.error.codigo, 'LIBRO_NO_ENCONTRADO');

  const inactivo = await pedirJson(baseUrl, `/api/libros/${datos.libros.inactivo}`);
  assert.equal(inactivo.respuesta.status, 404);
  assert.equal(inactivo.cuerpo.error.codigo, 'LIBRO_NO_ENCONTRADO');

  for (const idInvalido of ['abc', '0', '-1', '1.5']) {
    const invalido = await pedirJson(baseUrl, `/api/libros/${idInvalido}`);
    assert.equal(invalido.respuesta.status, 400, idInvalido);
    assert.equal(invalido.cuerpo.error.codigo, 'ID_INVALIDO', idInvalido);
  }
});

test('GET /api/libros/:id/portada entrega la portada provisional o responde 404', async (t) => {
  const { baseUrl, datos } = await iniciarApp(t, { sembrar: true });

  const provisional = await fetch(`${baseUrl}/api/libros/${datos.libros.anoranzas}/portada`);
  const svg = await provisional.text();

  assert.equal(provisional.status, 200);
  assert.match(provisional.headers.get('content-type'), /^image\/svg\+xml/);
  assert.match(svg, /<svg/);
  assert.match(svg, /Portada no disponible/);

  const inexistente = await pedirJson(baseUrl, '/api/libros/999999/portada');
  assert.equal(inexistente.respuesta.status, 404);
  assert.equal(inexistente.cuerpo.error.codigo, 'LIBRO_NO_ENCONTRADO');

  const inactivo = await pedirJson(baseUrl, `/api/libros/${datos.libros.inactivo}/portada`);
  assert.equal(inactivo.respuesta.status, 404);

  const malformado = await pedirJson(baseUrl, '/api/libros/abc/portada');
  assert.equal(malformado.respuesta.status, 400);
  assert.equal(malformado.cuerpo.error.codigo, 'ID_INVALIDO');
});

test('GET /api/libros/:id/portada ignora rutas fuera de storage/portadas', async (t) => {
  const { baseUrl, datos } = await iniciarApp(t, { sembrar: true });

  obtenerDb()
    .prepare('UPDATE libros SET portada_ruta = ? WHERE id = ?')
    .run('portadas/../biblioteca.db', datos.libros.anoranzas);

  const respuesta = await fetch(`${baseUrl}/api/libros/${datos.libros.anoranzas}/portada`);
  const cuerpo = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.headers.get('content-type'), /^image\/svg\+xml/);
  assert.match(cuerpo, /Portada no disponible/);
  assert.doesNotMatch(cuerpo, /SQLite format 3/);
});

test('las respuestas públicas no exponen cédulas, préstamos ni documentos', async (t) => {
  const { baseUrl, datos } = await iniciarApp(t, { sembrar: true });

  const rutas = [
    '/api/inicio',
    '/api/categorias',
    '/api/libros',
    `/api/libros/${datos.libros.anoranzas}`
  ];

  const prohibidos = [
    'cedula',
    'test-0000000000',
    'test-prestamo-001',
    'test-solicitud-001',
    'documento',
    'portadaruta',
    'documentoruta',
    'password',
    '"estudiante"',
    '"estudiantes"',
    '"prestamo"',
    '"prestamos"'
  ];

  for (const ruta of rutas) {
    const { respuesta, cuerpo } = await pedirJson(baseUrl, ruta);
    assert.equal(respuesta.status, 200, ruta);

    const texto = JSON.stringify(cuerpo).toLowerCase();

    for (const prohibido of prohibidos) {
      assert.ok(
        !texto.includes(prohibido),
        `La ruta ${ruta} no debe contener "${prohibido}".`
      );
    }
  }
});

test('la API pública responde con datos vacíos cuando el catálogo no tiene libros', async (t) => {
  const { baseUrl } = await iniciarApp(t);

  const inicio = await pedirJson(baseUrl, '/api/inicio');
  assert.deepEqual(inicio.cuerpo.datos, {
    titulos: 0,
    ejemplares: 0,
    ejemplaresDisponibles: 0,
    categorias: 0,
    reglas: {
      maxLibrosPorEstudiante: 3,
      diasPrestamo: 7,
      renovacionPermitida: true,
      maxRenovaciones: 1,
      diasRenovacion: 7,
      bloquearVencidos: true
    }
  });

  const categorias = await pedirJson(baseUrl, '/api/categorias');
  assert.deepEqual(categorias.cuerpo.datos, []);

  const libros = await pedirJson(baseUrl, '/api/libros');
  assert.deepEqual(libros.cuerpo.datos, []);
  assert.deepEqual(libros.cuerpo.paginacion, {
    pagina: 1,
    limite: 12,
    total: 0,
    paginas: 0,
    haySiguiente: false,
    hayAnterior: false
  });
});
