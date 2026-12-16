import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { obtenerDb } from '../src/database/conexion.js';
import { LIMITE_DOCUMENTO_BYTES, LIMITE_PORTADA_BYTES } from '../src/utils/archivos.js';
import {
  CEDULA_VALIDA,
  CEDULA_VALIDA_2,
  crearPdfMinimo,
  enviarArchivoAdmin,
  iniciarApp,
  iniciarSesionAdmin,
  pedirAdmin
} from './helpers.js';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32, 1)
]);

const WEBP = Buffer.concat([
  Buffer.from('RIFF', 'latin1'),
  Buffer.from([0x20, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'latin1'),
  Buffer.alloc(24, 2)
]);

const GIF = Buffer.concat([Buffer.from('GIF89a', 'latin1'), Buffer.alloc(24, 3)]);

function archivosDe(storageDir, subcarpeta) {
  const ruta = path.join(storageDir, subcarpeta);
  if (!fs.existsSync(ruta)) return [];
  return fs.readdirSync(ruta).filter((nombre) => nombre !== '.gitkeep');
}

async function preparar(t) {
  const app = await iniciarApp(t, { admin: true });
  const login = await iniciarSesionAdmin(app.baseUrl);
  assert.equal(login.respuesta.status, 200);
  const sesion = { cookie: login.cookie, csrfToken: login.csrfToken };
  return { ...app, sesion };
}

async function crearCategoria(baseUrl, sesion, datos = {}) {
  const { respuesta, cuerpo } = await pedirAdmin(baseUrl, sesion, '/api/admin/categorias', {
    method: 'POST',
    body: { nombre: 'Categoría de prueba', descripcion: 'Solo pruebas', ...datos }
  });
  assert.equal(respuesta.status, 201, JSON.stringify(cuerpo));
  return cuerpo.datos;
}

async function crearLibro(baseUrl, sesion, categoriaId, datos = {}) {
  const { respuesta, cuerpo } = await pedirAdmin(baseUrl, sesion, '/api/admin/libros', {
    method: 'POST',
    body: {
      codigo: 'LIB-001',
      titulo: 'Libro de prueba',
      autor: 'Autor de prueba',
      editorial: 'Editorial',
      anioPublicacion: 2020,
      descripcion: 'Descripción de prueba',
      categoriaId,
      ...datos
    }
  });
  assert.equal(respuesta.status, 201, JSON.stringify(cuerpo));
  return cuerpo.datos;
}

/* ------------------------------------------------------------------ */
/* Categorías                                                          */
/* ------------------------------------------------------------------ */

test('CRUD de categorías con validaciones y protección al eliminar', async (t) => {
  const { baseUrl, sesion } = await preparar(t);

  const creada = await crearCategoria(baseUrl, sesion, {
    nombre: 'Narrativa',
    descripcion: 'Novela y cuento'
  });
  assert.equal(creada.nombre, 'Narrativa');
  assert.equal(creada.descripcion, 'Novela y cuento');
  assert.equal(creada.cantidadLibros, 0);
  assert.equal(creada.cantidadLibrosActivos, 0);

  const duplicada = await pedirAdmin(baseUrl, sesion, '/api/admin/categorias', {
    method: 'POST',
    body: { nombre: '  narrativa  ' }
  });
  assert.equal(duplicada.respuesta.status, 409);
  assert.equal(duplicada.cuerpo.error.codigo, 'CATEGORIA_DUPLICADA');

  const invalida = await pedirAdmin(baseUrl, sesion, '/api/admin/categorias', {
    method: 'POST',
    body: { nombre: 'X' }
  });
  assert.equal(invalida.respuesta.status, 400);
  assert.equal(invalida.cuerpo.error.codigo, 'DATOS_INVALIDOS');

  const actualizada = await pedirAdmin(baseUrl, sesion, `/api/admin/categorias/${creada.id}`, {
    method: 'PUT',
    body: { nombre: 'Narrativa juvenil', descripcion: 'Nueva descripción' }
  });
  assert.equal(actualizada.respuesta.status, 200);
  assert.equal(actualizada.cuerpo.datos.nombre, 'Narrativa juvenil');

  const lista = await pedirAdmin(baseUrl, sesion, '/api/admin/categorias');
  assert.equal(lista.respuesta.status, 200);
  assert.equal(lista.cuerpo.datos.length, 1);

  const libro = await crearLibro(baseUrl, sesion, creada.id, { codigo: 'NAR-001' });
  assert.ok(libro.id);

  const enUso = await pedirAdmin(baseUrl, sesion, `/api/admin/categorias/${creada.id}`, {
    method: 'DELETE'
  });
  assert.equal(enUso.respuesta.status, 409);
  assert.equal(enUso.cuerpo.error.codigo, 'CATEGORIA_EN_USO');

  const otra = await crearCategoria(baseUrl, sesion, { nombre: 'Temporal' });
  const eliminarOtra = await pedirAdmin(baseUrl, sesion, `/api/admin/categorias/${otra.id}`, {
    method: 'DELETE'
  });
  assert.equal(eliminarOtra.respuesta.status, 200);
  assert.deepEqual(eliminarOtra.cuerpo.datos, { id: otra.id });

  const inexistente = await pedirAdmin(baseUrl, sesion, `/api/admin/categorias/${otra.id}`, {
    method: 'DELETE'
  });
  assert.equal(inexistente.respuesta.status, 404);
  assert.equal(inexistente.cuerpo.error.codigo, 'CATEGORIA_NO_ENCONTRADA');

  const historial = await pedirAdmin(baseUrl, sesion, '/api/admin/historial?tipo=categoria_creada');
  assert.equal(historial.respuesta.status, 200);
  assert.equal(historial.cuerpo.datos.length, 2);
  assert.equal(historial.cuerpo.datos[0].administrador.usuario, 'admin.prueba');
});

/* ------------------------------------------------------------------ */
/* Libros y ejemplares                                                 */
/* ------------------------------------------------------------------ */

test('CRUD de libros, baja lógica, restauración y borrado definitivo', async (t) => {
  const { baseUrl, sesion } = await preparar(t);
  const categoria = await crearCategoria(baseUrl, sesion);

  const libro = await crearLibro(baseUrl, sesion, categoria.id, {
    codigo: 'QUI-001',
    titulo: 'El Quijote',
    autor: 'Miguel de Cervantes',
    editorial: 'Espasa',
    anioPublicacion: 1605
  });
  assert.equal(libro.codigo, 'QUI-001');
  assert.equal(libro.activo, true);
  assert.equal(libro.portada, null);
  assert.equal(libro.documento, null);
  assert.deepEqual(libro.ejemplares, {
    total: 0,
    disponibles: 0,
    prestados: 0,
    mantenimiento: 0,
    baja: 0
  });
  assert.deepEqual(libro.ejemplaresLista, []);

  const duplicado = await pedirAdmin(baseUrl, sesion, '/api/admin/libros', {
    method: 'POST',
    body: {
      codigo: 'qui-001',
      titulo: 'Otro',
      autor: 'Otro',
      categoriaId: categoria.id
    }
  });
  assert.equal(duplicado.respuesta.status, 409);
  assert.equal(duplicado.cuerpo.error.codigo, 'CODIGO_DUPLICADO');

  const categoriaMala = await pedirAdmin(baseUrl, sesion, '/api/admin/libros', {
    method: 'POST',
    body: {
      codigo: 'QUI-002',
      titulo: 'Otro',
      autor: 'Otro',
      categoriaId: 999999
    }
  });
  assert.equal(categoriaMala.respuesta.status, 400);
  assert.equal(categoriaMala.cuerpo.error.codigo, 'CATEGORIA_INVALIDA');

  const anioMalo = await pedirAdmin(baseUrl, sesion, '/api/admin/libros', {
    method: 'POST',
    body: {
      codigo: 'QUI-003',
      titulo: 'Otro',
      autor: 'Otro',
      anioPublicacion: 3000,
      categoriaId: categoria.id
    }
  });
  assert.equal(anioMalo.respuesta.status, 400);
  assert.equal(anioMalo.cuerpo.error.codigo, 'DATOS_INVALIDOS');

  const publicoAntes = await fetch(`${baseUrl}/api/libros/${libro.id}`);
  assert.equal(publicoAntes.status, 200);

  const actualizado = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}`, {
    method: 'PUT',
    body: {
      codigo: 'QUI-001',
      titulo: 'El ingenioso hidalgo don Quijote',
      autor: 'Miguel de Cervantes',
      editorial: 'Espasa',
      anioPublicacion: 1605,
      descripcion: 'Edición actualizada',
      categoriaId: categoria.id
    }
  });
  assert.equal(actualizado.respuesta.status, 200);
  assert.equal(actualizado.cuerpo.datos.titulo, 'El ingenioso hidalgo don Quijote');
  assert.equal(actualizado.cuerpo.datos.descripcion, 'Edición actualizada');

  const baja = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/estado`, {
    method: 'PUT',
    body: { activo: false }
  });
  assert.equal(baja.respuesta.status, 200);
  assert.equal(baja.cuerpo.datos.activo, false);

  assert.equal((await fetch(`${baseUrl}/api/libros/${libro.id}`)).status, 404);
  const busquedaPublica = await (await fetch(`${baseUrl}/api/libros?q=quijote`)).json();
  assert.equal(busquedaPublica.paginacion.total, 0);

  const inactivos = await pedirAdmin(baseUrl, sesion, '/api/admin/libros?estado=inactivos');
  assert.equal(inactivos.cuerpo.datos.length, 1);
  assert.equal(inactivos.cuerpo.datos[0].id, libro.id);

  const estadoInvalido = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/estado`, {
    method: 'PUT',
    body: { activo: 'quizás' }
  });
  assert.equal(estadoInvalido.respuesta.status, 400);

  const ejemplarEnInactivo = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/ejemplares`,
    { method: 'POST', body: { codigo: 'QUI-001-E1' } }
  );
  assert.equal(ejemplarEnInactivo.respuesta.status, 409);
  assert.equal(ejemplarEnInactivo.cuerpo.error.codigo, 'LIBRO_INACTIVO');

  const restaurar = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/restaurar`, {
    method: 'POST'
  });
  assert.equal(restaurar.respuesta.status, 200);
  assert.equal(restaurar.cuerpo.datos.activo, true);
  assert.equal((await fetch(`${baseUrl}/api/libros/${libro.id}`)).status, 200);

  const ejemplar = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/ejemplares`, {
    method: 'POST',
    body: { codigo: 'QUI-001-E1' }
  });
  assert.equal(ejemplar.respuesta.status, 201);
  assert.equal(ejemplar.cuerpo.datos.estado, 'disponible');

  const eliminar = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}`, {
    method: 'DELETE'
  });
  assert.equal(eliminar.respuesta.status, 200);
  assert.equal(eliminar.cuerpo.datos.accion, 'eliminado');

  const db = obtenerDb();
  assert.equal(db.prepare('SELECT COUNT(*) AS total FROM libros WHERE id = ?').get(libro.id).total, 0);
  assert.equal(
    db.prepare('SELECT COUNT(*) AS total FROM ejemplares WHERE libro_id = ?').get(libro.id).total,
    0
  );

  const inexistente = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}`, {
    method: 'DELETE'
  });
  assert.equal(inexistente.respuesta.status, 404);
  assert.equal(inexistente.cuerpo.error.codigo, 'LIBRO_NO_ENCONTRADO');

  const historial = await pedirAdmin(baseUrl, sesion, '/api/admin/historial?tipo=libro_eliminado');
  assert.equal(historial.cuerpo.datos.length, 1);
  assert.equal(historial.cuerpo.datos[0].detalles.ejemplares, 1);
});

test('CRUD de ejemplares con códigos únicos y estados válidos', async (t) => {
  const { baseUrl, sesion } = await preparar(t);
  const categoria = await crearCategoria(baseUrl, sesion);
  const libro = await crearLibro(baseUrl, sesion, categoria.id);

  const primero = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/ejemplares`, {
    method: 'POST',
    body: { codigo: 'LIB-001-E1' }
  });
  assert.equal(primero.respuesta.status, 201);
  const ejemplar = primero.cuerpo.datos;
  assert.equal(ejemplar.codigo, 'LIB-001-E1');
  assert.equal(ejemplar.estado, 'disponible');
  assert.equal(ejemplar.disponible, true);
  assert.equal(ejemplar.prestamoActivo, null);

  const duplicado = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/ejemplares`, {
    method: 'POST',
    body: { codigo: 'lib-001-e1' }
  });
  assert.equal(duplicado.respuesta.status, 409);
  assert.equal(duplicado.cuerpo.error.codigo, 'CODIGO_DUPLICADO');

  for (const estadoInvalido of ['prestado', 'perdido', '']) {
    if (estadoInvalido === '') continue;
    const intento = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/ejemplares`, {
      method: 'POST',
      body: { codigo: `LIB-001-${estadoInvalido}`, estado: estadoInvalido }
    });
    assert.equal(intento.respuesta.status, 400, estadoInvalido);
    assert.equal(intento.cuerpo.error.codigo, 'ESTADO_INVALIDO', estadoInvalido);
  }

  const segundo = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/ejemplares`, {
    method: 'POST',
    body: { codigo: 'LIB-001-E2', estado: 'mantenimiento' }
  });
  assert.equal(segundo.respuesta.status, 201);
  assert.equal(segundo.cuerpo.datos.estado, 'mantenimiento');

  const actualizar = await pedirAdmin(baseUrl, sesion, `/api/admin/ejemplares/${ejemplar.id}`, {
    method: 'PUT',
    body: { codigo: 'LIB-001-E1B', estado: 'baja' }
  });
  assert.equal(actualizar.respuesta.status, 200);
  assert.equal(actualizar.cuerpo.datos.codigo, 'LIB-001-E1B');
  assert.equal(actualizar.cuerpo.datos.estado, 'baja');

  const estadoPrestado = await pedirAdmin(baseUrl, sesion, `/api/admin/ejemplares/${ejemplar.id}`, {
    method: 'PUT',
    body: { codigo: 'LIB-001-E1B', estado: 'prestado' }
  });
  assert.equal(estadoPrestado.respuesta.status, 400);
  assert.equal(estadoPrestado.cuerpo.error.codigo, 'ESTADO_INVALIDO');

  const lista = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/ejemplares`);
  assert.equal(lista.respuesta.status, 200);
  assert.equal(lista.cuerpo.datos.length, 2);

  // La consulta pública omite los ejemplares dados de baja.
  const publica = await (await fetch(`${baseUrl}/api/libros/${libro.id}/ejemplares`)).json();
  assert.equal(publica.datos.total, 1);
  assert.equal(publica.datos.disponibles, 0);
  assert.equal(publica.datos.ejemplares.length, 1);
  assert.deepEqual(publica.datos.ejemplares[0], {
    codigo: 'LIB-001-E2',
    estado: 'mantenimiento',
    disponible: false
  });

  const eliminar = await pedirAdmin(baseUrl, sesion, `/api/admin/ejemplares/${ejemplar.id}`, {
    method: 'DELETE'
  });
  assert.equal(eliminar.respuesta.status, 200);
  assert.deepEqual(eliminar.cuerpo.datos, { id: ejemplar.id });

  const inexistente = await pedirAdmin(baseUrl, sesion, `/api/admin/ejemplares/${ejemplar.id}`, {
    method: 'PUT',
    body: { codigo: 'LIB-001-E1B' }
  });
  assert.equal(inexistente.respuesta.status, 404);
  assert.equal(inexistente.cuerpo.error.codigo, 'EJEMPLAR_NO_ENCONTRADO');
});

/* ------------------------------------------------------------------ */
/* Portadas y documentos                                               */
/* ------------------------------------------------------------------ */

test('portada: magic bytes, reemplazo, descarga y eliminación de archivos', async (t) => {
  const { baseUrl, sesion, storageDir } = await preparar(t);
  const categoria = await crearCategoria(baseUrl, sesion);
  const libro = await crearLibro(baseUrl, sesion, categoria.id);

  const sinArchivo = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/portada`,
    {}
  );
  assert.equal(sinArchivo.respuesta.status, 400);
  assert.equal(sinArchivo.cuerpo.error.codigo, 'ARCHIVO_REQUERIDO');

  const falsa = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/portada`,
    {
      campo: 'portada',
      archivo: Buffer.from('esto no es una imagen válida'),
      tipo: 'image/png',
      nombre: 'falsa.png'
    }
  );
  assert.equal(falsa.respuesta.status, 400);
  assert.equal(falsa.cuerpo.error.codigo, 'ARCHIVO_INVALIDO');
  assert.deepEqual(archivosDe(storageDir, 'portadas'), []);

  const subida = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/portada`,
    { campo: 'portada', archivo: PNG, tipo: 'image/png', nombre: 'portada.png' }
  );
  assert.equal(subida.respuesta.status, 200, JSON.stringify(subida.cuerpo));
  assert.match(subida.cuerpo.datos.portada, new RegExp(`^/api/admin/libros/${libro.id}/portada\\?v=`));

  const archivosPrimera = archivosDe(storageDir, 'portadas');
  assert.equal(archivosPrimera.length, 1);
  assert.match(archivosPrimera[0], /^[0-9a-f-]{36}\.png$/);

  const publica = await fetch(`${baseUrl}/api/libros/${libro.id}/portada`);
  assert.equal(publica.status, 200);
  assert.match(publica.headers.get('content-type') ?? '', /^image\/png/);
  assert.equal(Buffer.compare(Buffer.from(await publica.arrayBuffer()), PNG), 0);

  const admin = await fetch(`${baseUrl}/api/admin/libros/${libro.id}/portada`, {
    headers: { Cookie: sesion.cookie }
  });
  assert.equal(admin.status, 200);
  assert.match(admin.headers.get('content-type') ?? '', /^image\/png/);
  assert.match(admin.headers.get('cache-control') ?? '', /no-store/);

  const reemplazo = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/portada`,
    { campo: 'portada', archivo: WEBP, tipo: 'image/png', nombre: 'nueva.png' }
  );
  assert.equal(reemplazo.respuesta.status, 200);
  const archivosSegunda = archivosDe(storageDir, 'portadas');
  assert.equal(archivosSegunda.length, 1);
  assert.notEqual(archivosSegunda[0], archivosPrimera[0]);
  assert.match(archivosSegunda[0], /\.webp$/);

  const gif = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/portada`,
    { campo: 'portada', archivo: GIF, tipo: 'image/gif', nombre: 'gif.gif' }
  );
  assert.equal(gif.respuesta.status, 200);
  assert.match(archivosDe(storageDir, 'portadas')[0], /\.gif$/);

  const eliminar = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/portada`, {
    method: 'DELETE'
  });
  assert.equal(eliminar.respuesta.status, 200);
  assert.equal(eliminar.cuerpo.datos.portada, null);
  assert.deepEqual(archivosDe(storageDir, 'portadas'), []);

  const sinPortada = await fetch(`${baseUrl}/api/admin/libros/${libro.id}/portada`, {
    headers: { Cookie: sesion.cookie }
  });
  assert.equal(sinPortada.status, 404);
  assert.equal((await sinPortada.json()).error.codigo, 'PORTADA_NO_ENCONTRADA');

  const eliminarOtraVez = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/portada`, {
    method: 'DELETE'
  });
  assert.equal(eliminarOtraVez.respuesta.status, 404);
});

test('portada: rechaza archivos que superan los 5 MB', async (t) => {
  const { baseUrl, sesion, storageDir } = await preparar(t);
  const categoria = await crearCategoria(baseUrl, sesion);
  const libro = await crearLibro(baseUrl, sesion, categoria.id);

  const grande = Buffer.concat([PNG, Buffer.alloc(LIMITE_PORTADA_BYTES)]);
  assert.ok(grande.length > LIMITE_PORTADA_BYTES);

  const respuesta = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/portada`,
    { campo: 'portada', archivo: grande, tipo: 'image/png', nombre: 'grande.png' }
  );
  assert.equal(respuesta.respuesta.status, 413);
  assert.equal(respuesta.cuerpo.error.codigo, 'ARCHIVO_DEMASIADO_GRANDE');
  assert.deepEqual(archivosDe(storageDir, 'portadas'), []);
});

test('documento digital: PDF válido, reemplazo, descarga protegida y límites', async (t) => {
  const { baseUrl, sesion, storageDir } = await preparar(t);
  const categoria = await crearCategoria(baseUrl, sesion);
  const libro = await crearLibro(baseUrl, sesion, categoria.id);
  const pdf = crearPdfMinimo('Biblioteca UEEA');

  const sinArchivo = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/documento`,
    {}
  );
  assert.equal(sinArchivo.respuesta.status, 400);
  assert.equal(sinArchivo.cuerpo.error.codigo, 'ARCHIVO_REQUERIDO');

  const falso = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/documento`,
    {
      campo: 'documento',
      archivo: Buffer.from('%PDF-1.4\nesto no termina bien'),
      tipo: 'application/pdf',
      nombre: 'falso.pdf'
    }
  );
  assert.equal(falso.respuesta.status, 400);
  assert.equal(falso.cuerpo.error.codigo, 'ARCHIVO_INVALIDO');

  const sinCabecera = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/documento`,
    {
      campo: 'documento',
      archivo: Buffer.from('hola mundo\n%%EOF\n'),
      tipo: 'application/pdf',
      nombre: 'falso.pdf'
    }
  );
  assert.equal(sinCabecera.respuesta.status, 400);
  assert.equal(sinCabecera.cuerpo.error.codigo, 'ARCHIVO_INVALIDO');
  assert.deepEqual(archivosDe(storageDir, 'documentos'), []);

  const subida = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/documento`,
    {
      campo: 'documento',
      archivo: pdf,
      tipo: 'application/pdf',
      nombre: 'Mi libro (versión final).pdf'
    }
  );
  assert.equal(subida.respuesta.status, 200, JSON.stringify(subida.cuerpo));
  assert.deepEqual(subida.cuerpo.datos.documento, {
    nombre: 'Mi libro (versión final).pdf',
    mime: 'application/pdf',
    tamano: pdf.length
  });

  const archivosPrimera = archivosDe(storageDir, 'documentos');
  assert.equal(archivosPrimera.length, 1);
  assert.match(archivosPrimera[0], /^[0-9a-f-]{36}\.pdf$/);

  const publico = await (await fetch(`${baseUrl}/api/libros/${libro.id}`)).json();
  assert.equal('documento' in publico.datos, false);
  assert.ok(!JSON.stringify(publico).toLowerCase().includes('documento'));

  const segundoPdf = crearPdfMinimo('Segunda versión');
  const reemplazo = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/documento`,
    {
      campo: 'documento',
      archivo: segundoPdf,
      tipo: 'application/pdf',
      nombre: '../../ruta/otro.pdf'
    }
  );
  assert.equal(reemplazo.respuesta.status, 200);
  assert.equal(reemplazo.cuerpo.datos.documento.nombre, 'otro.pdf');
  const archivosSegunda = archivosDe(storageDir, 'documentos');
  assert.equal(archivosSegunda.length, 1);
  assert.notEqual(archivosSegunda[0], archivosPrimera[0]);

  const eliminar = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/documento`, {
    method: 'DELETE'
  });
  assert.equal(eliminar.respuesta.status, 200);
  assert.equal(eliminar.cuerpo.datos.documento, null);
  assert.deepEqual(archivosDe(storageDir, 'documentos'), []);

  const otraVez = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/documento`, {
    method: 'DELETE'
  });
  assert.equal(otraVez.respuesta.status, 404);
  assert.equal(otraVez.cuerpo.error.codigo, 'DOCUMENTO_NO_ENCONTRADO');
});

test('documento digital: rechaza archivos que superan los 25 MB', async (t) => {
  const { baseUrl, sesion, storageDir } = await preparar(t);
  const categoria = await crearCategoria(baseUrl, sesion);
  const libro = await crearLibro(baseUrl, sesion, categoria.id);

  const cabecera = Buffer.from('%PDF-1.4\n');
  const cola = Buffer.from('\n%%EOF\n');
  const grande = Buffer.concat([
    cabecera,
    Buffer.alloc(LIMITE_DOCUMENTO_BYTES),
    cola
  ]);
  assert.ok(grande.length > LIMITE_DOCUMENTO_BYTES);

  const respuesta = await enviarArchivoAdmin(
    baseUrl,
    sesion,
    `/api/admin/libros/${libro.id}/documento`,
    { campo: 'documento', archivo: grande, tipo: 'application/pdf', nombre: 'grande.pdf' }
  );
  assert.equal(respuesta.respuesta.status, 413);
  assert.equal(respuesta.cuerpo.error.codigo, 'ARCHIVO_DEMASIADO_GRANDE');
  assert.deepEqual(archivosDe(storageDir, 'documentos'), []);
});

test('al eliminar un libro sin historial también se borran sus archivos', async (t) => {
  const { baseUrl, sesion, storageDir } = await preparar(t);
  const categoria = await crearCategoria(baseUrl, sesion);
  const libro = await crearLibro(baseUrl, sesion, categoria.id);

  await enviarArchivoAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/portada`, {
    campo: 'portada',
    archivo: PNG,
    tipo: 'image/png',
    nombre: 'portada.png'
  });
  await enviarArchivoAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/documento`, {
    campo: 'documento',
    archivo: crearPdfMinimo('Para borrar'),
    tipo: 'application/pdf',
    nombre: 'libro.pdf'
  });

  assert.equal(archivosDe(storageDir, 'portadas').length, 1);
  assert.equal(archivosDe(storageDir, 'documentos').length, 1);

  const eliminar = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}`, {
    method: 'DELETE'
  });
  assert.equal(eliminar.respuesta.status, 200);
  assert.deepEqual(archivosDe(storageDir, 'portadas'), []);
  assert.deepEqual(archivosDe(storageDir, 'documentos'), []);
});

/* ------------------------------------------------------------------ */
/* Estudiantes                                                         */
/* ------------------------------------------------------------------ */

test('CRUD de estudiantes con cédula ecuatoriana, cursos exactos y duplicados', async (t) => {
  const { baseUrl, sesion } = await preparar(t);

  const cursos = await (await fetch(`${baseUrl}/api/cursos`)).json();
  assert.deepEqual(cursos.datos, [
    '8.º de Educación General Básica',
    '9.º de Educación General Básica',
    '10.º de Educación General Básica',
    '1.º de Bachillerato',
    '2.º de Bachillerato',
    '3.º de Bachillerato'
  ]);

  const creado = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes', {
    method: 'POST',
    body: {
      cedula: CEDULA_VALIDA,
      nombres: 'Ana María',
      apellidos: 'Pérez López',
      curso: '1.º de Bachillerato'
    }
  });
  assert.equal(creado.respuesta.status, 201, JSON.stringify(creado.cuerpo));
  assert.equal(creado.cuerpo.datos.cedula, CEDULA_VALIDA);
  assert.equal(creado.cuerpo.datos.nombres, 'Ana María');
  assert.equal(creado.cuerpo.datos.apellidos, 'Pérez López');
  assert.equal(creado.cuerpo.datos.nombreCompleto, 'Ana María Pérez López');
  assert.equal(creado.cuerpo.datos.curso, '1.º de Bachillerato');
  assert.equal(creado.cuerpo.datos.prestamosActivos, 0);
  assert.equal(creado.cuerpo.datos.prestamosVencidos, 0);
  assert.deepEqual(creado.cuerpo.datos.prestamosActivosLista, []);
  const estudiante = creado.cuerpo.datos;

  const cedulaInvalida = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes', {
    method: 'POST',
    body: {
      cedula: '1234567890',
      nombres: 'Nombre',
      apellidos: 'Apellido',
      curso: '1.º de Bachillerato'
    }
  });
  assert.equal(cedulaInvalida.respuesta.status, 400);
  assert.equal(cedulaInvalida.cuerpo.error.codigo, 'CEDULA_INVALIDA');

  const cursoInvalido = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes', {
    method: 'POST',
    body: {
      cedula: CEDULA_VALIDA_2,
      nombres: 'Nombre',
      apellidos: 'Apellido',
      curso: '4.º de Bachillerato'
    }
  });
  assert.equal(cursoInvalido.respuesta.status, 400);
  assert.equal(cursoInvalido.cuerpo.error.codigo, 'CURSO_INVALIDO');

  const nombreInvalido = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes', {
    method: 'POST',
    body: {
      cedula: CEDULA_VALIDA_2,
      nombres: 'Nombre123',
      apellidos: 'Apellido',
      curso: '1.º de Bachillerato'
    }
  });
  assert.equal(nombreInvalido.respuesta.status, 400);
  assert.equal(nombreInvalido.cuerpo.error.codigo, 'DATOS_INVALIDOS');

  const duplicado = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes', {
    method: 'POST',
    body: {
      cedula: CEDULA_VALIDA,
      nombres: 'Otra',
      apellidos: 'Persona',
      curso: '2.º de Bachillerato'
    }
  });
  assert.equal(duplicado.respuesta.status, 409);
  assert.equal(duplicado.cuerpo.error.codigo, 'ESTUDIANTE_DUPLICADO');

  const segundo = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes', {
    method: 'POST',
    body: {
      cedula: CEDULA_VALIDA_2,
      nombres: 'Carlos',
      apellidos: 'Andrade',
      curso: '10.º de Educación General Básica'
    }
  });
  assert.equal(segundo.respuesta.status, 201);

  const actualizar = await pedirAdmin(baseUrl, sesion, `/api/admin/estudiantes/${estudiante.id}`, {
    method: 'PUT',
    body: {
      cedula: CEDULA_VALIDA,
      nombres: 'Ana María',
      apellidos: 'Pérez Mora',
      curso: '2.º de Bachillerato'
    }
  });
  assert.equal(actualizar.respuesta.status, 200);
  assert.equal(actualizar.cuerpo.datos.apellidos, 'Pérez Mora');
  assert.equal(actualizar.cuerpo.datos.curso, '2.º de Bachillerato');

  const cedulaDuplicada = await pedirAdmin(baseUrl, sesion, `/api/admin/estudiantes/${estudiante.id}`, {
    method: 'PUT',
    body: {
      cedula: CEDULA_VALIDA_2,
      nombres: 'Ana María',
      apellidos: 'Pérez Mora',
      curso: '2.º de Bachillerato'
    }
  });
  assert.equal(cedulaDuplicada.respuesta.status, 409);
  assert.equal(cedulaDuplicada.cuerpo.error.codigo, 'ESTUDIANTE_DUPLICADO');

  const lista = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes');
  assert.equal(lista.respuesta.status, 200);
  assert.equal(lista.cuerpo.datos.length, 2);
  assert.equal(lista.cuerpo.paginacion.total, 2);

  const porNombre = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes?q=carlos');
  assert.equal(porNombre.cuerpo.datos.length, 1);
  assert.equal(porNombre.cuerpo.datos[0].nombres, 'Carlos');

  const porCurso = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/estudiantes?curso=${encodeURIComponent('2.º de Bachillerato')}`
  );
  assert.equal(porCurso.cuerpo.datos.length, 1);
  assert.equal(porCurso.cuerpo.datos[0].cedula, CEDULA_VALIDA);

  const cursoInvalidoFiltro = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes?curso=otro');
  assert.equal(cursoInvalidoFiltro.respuesta.status, 400);
  assert.equal(cursoInvalidoFiltro.cuerpo.error.codigo, 'CURSO_INVALIDO');

  const detalle = await pedirAdmin(baseUrl, sesion, `/api/admin/estudiantes/${estudiante.id}`);
  assert.equal(detalle.respuesta.status, 200);
  assert.equal(detalle.cuerpo.datos.nombreCompleto, 'Ana María Pérez Mora');

  const eliminar = await pedirAdmin(baseUrl, sesion, `/api/admin/estudiantes/${estudiante.id}`, {
    method: 'DELETE'
  });
  assert.equal(eliminar.respuesta.status, 200);
  assert.deepEqual(eliminar.cuerpo.datos, { id: estudiante.id });

  const inexistente = await pedirAdmin(baseUrl, sesion, `/api/admin/estudiantes/${estudiante.id}`);
  assert.equal(inexistente.respuesta.status, 404);
  assert.equal(inexistente.cuerpo.error.codigo, 'ESTUDIANTE_NO_ENCONTRADO');
});
