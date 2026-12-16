import test from 'node:test';
import assert from 'node:assert/strict';
import { iniciarApp, iniciarSesionAdmin, pedirAdmin } from './helpers.js';

async function pedirJson(baseUrl, ruta) {
  const respuesta = await fetch(`${baseUrl}${ruta}`);
  const cuerpo = await respuesta.json();
  return { respuesta, cuerpo };
}

test('GET /api/libros busca por nombre de categoría sin distinguir tildes ni mayúsculas', async (t) => {
  const { baseUrl, datos } = await iniciarApp(t, { sembrar: true });

  const casos = [
    ['ciencia', ['TEST-002']],
    ['CIENCIA', ['TEST-002']],
    ['Ciencia de prueba', ['TEST-002']],
    ['literatura', ['TEST-001', 'TEST-003']],
    ['LITERATURA', ['TEST-001', 'TEST-003']],
    ['literatura de prueba', ['TEST-001', 'TEST-003']]
  ];

  for (const [consulta, codigosEsperados] of casos) {
    const { respuesta, cuerpo } = await pedirJson(
      baseUrl,
      `/api/libros?q=${encodeURIComponent(consulta)}`
    );

    assert.equal(respuesta.status, 200, `q=${consulta}`);
    assert.equal(cuerpo.paginacion.total, codigosEsperados.length, `q=${consulta}`);
    assert.equal(cuerpo.datos.length, codigosEsperados.length, `q=${consulta}`);
    assert.deepEqual(
      cuerpo.datos.map((libro) => libro.codigo),
      codigosEsperados,
      `q=${consulta}`
    );
    assert.equal(cuerpo.paginacion.pagina, 1, `q=${consulta}`);
    assert.equal(cuerpo.paginacion.limite, 12, `q=${consulta}`);
  }

  // La paginación y el total son coherentes al buscar por categoría.
  const paginada = await pedirJson(baseUrl, '/api/libros?q=literatura&limite=1&pagina=1');
  assert.equal(paginada.respuesta.status, 200);
  assert.equal(paginada.cuerpo.paginacion.total, 2);
  assert.equal(paginada.cuerpo.paginacion.paginas, 2);
  assert.equal(paginada.cuerpo.paginacion.haySiguiente, true);
  assert.equal(paginada.cuerpo.paginacion.hayAnterior, false);
  assert.deepEqual(
    paginada.cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-001']
  );

  const segunda = await pedirJson(baseUrl, '/api/libros?q=literatura&limite=1&pagina=2');
  assert.equal(segunda.cuerpo.paginacion.total, 2);
  assert.equal(segunda.cuerpo.paginacion.hayAnterior, true);
  assert.equal(segunda.cuerpo.paginacion.haySiguiente, false);
  assert.deepEqual(
    segunda.cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-003']
  );

  // Combinación con disponibilidad: TEST-003 no tiene ejemplares.
  const disponibles = await pedirJson(
    baseUrl,
    '/api/libros?q=literatura&disponibilidad=disponibles'
  );
  assert.equal(disponibles.cuerpo.paginacion.total, 1);
  assert.equal(disponibles.cuerpo.datos[0].codigo, 'TEST-001');

  // La categoría vacía no aparece porque no tiene títulos activos.
  const vacia = await pedirJson(baseUrl, '/api/libros?q=vac%C3%ADa');
  assert.equal(vacia.cuerpo.paginacion.total, 0);

  // La búsqueda por categoría no altera los filtros por categoría existentes.
  const porCategoria = await pedirJson(
    baseUrl,
    `/api/libros?categoria=${datos.categorias.literatura}`
  );
  assert.equal(porCategoria.cuerpo.paginacion.total, 2);
  assert.deepEqual(
    porCategoria.cuerpo.datos.map((libro) => libro.codigo),
    ['TEST-001', 'TEST-003']
  );

  // Los comodines siguen escapados también al buscar por categoría.
  const comodin = await pedirJson(baseUrl, '/api/libros?q=ciencia%25');
  assert.equal(comodin.cuerpo.paginacion.total, 0);
});

test('GET /api/libros busca por categorías con tildes y conserva la búsqueda por título, autor y código', async (t) => {
  const { baseUrl, datos } = await iniciarApp(t, { sembrar: true, admin: true });
  const login = await iniciarSesionAdmin(baseUrl);
  assert.equal(login.respuesta.status, 200);
  const sesion = { cookie: login.cookie, csrfToken: login.csrfToken };

  const categoria = await pedirAdmin(baseUrl, sesion, '/api/admin/categorias', {
    method: 'POST',
    body: { nombre: 'Educación y valores' }
  });
  assert.equal(categoria.respuesta.status, 201, JSON.stringify(categoria.cuerpo));

  const libro = await pedirAdmin(baseUrl, sesion, '/api/admin/libros', {
    method: 'POST',
    body: {
      codigo: 'CAT-001',
      titulo: 'Ciudadanía activa',
      autor: 'María Paz',
      categoriaId: categoria.cuerpo.datos.id,
      editorial: 'Editorial',
      anioPublicacion: 2023
    }
  });
  assert.equal(libro.respuesta.status, 201, JSON.stringify(libro.cuerpo));

  for (const consulta of ['educacion', 'EDUCACION', 'Educación', 'valores']) {
    const { respuesta, cuerpo } = await pedirJson(
      baseUrl,
      `/api/libros?q=${encodeURIComponent(consulta)}`
    );
    assert.equal(respuesta.status, 200, `q=${consulta}`);
    assert.equal(cuerpo.paginacion.total, 1, `q=${consulta}`);
    assert.equal(cuerpo.datos[0].codigo, 'CAT-001', `q=${consulta}`);
  }

  // Búsqueda existente por título, autor y código.
  const existentes = [
    ['anoranzas', 'TEST-001'],
    ['nunez', 'TEST-001'],
    ['JOSÉ', 'TEST-001'],
    ['programacion', 'TEST-002'],
    ['TEST-002', 'TEST-002'],
    ['test-002', 'TEST-002'],
    ['CAT-001', 'CAT-001'],
    ['maria paz', 'CAT-001']
  ];

  for (const [consulta, codigoEsperado] of existentes) {
    const { respuesta, cuerpo } = await pedirJson(
      baseUrl,
      `/api/libros?q=${encodeURIComponent(consulta)}`
    );
    assert.equal(respuesta.status, 200, `q=${consulta}`);
    assert.equal(cuerpo.paginacion.total, 1, `q=${consulta}`);
    assert.equal(cuerpo.datos[0].codigo, codigoEsperado, `q=${consulta}`);
  }

  // Búsqueda vacía sigue listando todos los libros activos.
  const todos = await pedirJson(baseUrl, '/api/libros');
  assert.equal(todos.cuerpo.paginacion.total, 4);
  assert.ok(todos.cuerpo.datos.some((item) => item.codigo === 'CAT-001'));

  // Categoría con libros activos ahora aparece en /api/categorias.
  const categorias = await pedirJson(baseUrl, '/api/categorias');
  assert.ok(
    categorias.cuerpo.datos.some(
      (item) => item.nombre === 'Educación y valores' && item.cantidadLibros === 1
    )
  );
  assert.ok(datos.categorias.literatura);
});
