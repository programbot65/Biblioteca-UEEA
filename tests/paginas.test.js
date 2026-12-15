import test from 'node:test';
import assert from 'node:assert/strict';
import { iniciarApp } from './helpers.js';

test('la página de inicio responde con la interfaz pública definitiva', async (t) => {
  const { baseUrl } = await iniciarApp(t);
  const respuesta = await fetch(`${baseUrl}/`);
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.headers.get('content-type') ?? '', /text\/html/);
  assert.match(html, /Biblioteca UEEA/);
  assert.match(html, /Tu próxima gran historia/);
  assert.match(html, /data-cifra="titulos"/);
  assert.match(html, /action="\/pages\/catalogo"/);
  assert.match(html, /\/css\/inicio\.css/);
  assert.match(html, /\/js\/inicio\.js/);
  assert.doesNotMatch(html, /href="\/admin/);
  assert.doesNotMatch(html, /Leer libro/i);
});

test('el catálogo responde en la ruta pública sin extensión', async (t) => {
  const { baseUrl } = await iniciarApp(t);
  const respuesta = await fetch(`${baseUrl}/pages/catalogo`);
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.headers.get('content-type') ?? '', /text\/html/);
  assert.match(html, /Encuentra tu/);
  assert.match(html, /data-form-filtros/);
  assert.match(html, /id="filtro-q"/);
  assert.match(html, /data-filtro-categoria/);
  assert.match(html, /data-filtro-disponibilidad/);
  assert.match(html, /data-filtro-orden/);
  assert.match(html, /data-resultados/);
  assert.match(html, /plantilla-esqueleto/);
  assert.match(html, /\/css\/catalogo\.css/);
  assert.match(html, /\/js\/catalogo\.js/);
  assert.doesNotMatch(html, /href="\/admin/);
  assert.doesNotMatch(html, /Leer libro/i);
});

test('la ficha del libro responde y no ofrece lectura digital', async (t) => {
  const { baseUrl } = await iniciarApp(t);
  const respuesta = await fetch(`${baseUrl}/pages/detalle-libro.html`);
  const html = await respuesta.text();

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.headers.get('content-type') ?? '', /text\/html/);
  assert.match(html, /data-contenido/);
  assert.match(html, /data-disponibilidad/);
  assert.match(html, /data-portada/);
  assert.match(html, /\/css\/detalle\.css/);
  assert.match(html, /\/js\/detalle-libro\.js/);
  assert.match(html, /Volver al catálogo/);
  assert.doesNotMatch(html, /href="\/admin/);
  assert.doesNotMatch(html, /Leer libro/i);
  assert.doesNotMatch(html, /documentos|pdf/i);
});

test('los recursos visuales de la interfaz se sirven correctamente', async (t) => {
  const { baseUrl } = await iniciarApp(t);

  const css = await fetch(`${baseUrl}/css/global.css`);
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type') ?? '', /text\/css/);
  assert.match(await css.text(), /--primario:\s*#22d3ee/i);

  const js = await fetch(`${baseUrl}/js/comun.js`);
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type') ?? '', /javascript/);

  const logo = await fetch(`${baseUrl}/img/logo-biblioteca.svg`);
  assert.equal(logo.status, 200);
  assert.match(logo.headers.get('content-type') ?? '', /^image\/svg\+xml/);
});

test('las páginas no dependen de recursos externos ni de estilos en línea', async (t) => {
  const { baseUrl } = await iniciarApp(t);
  const rutas = ['/', '/pages/catalogo', '/pages/detalle-libro.html'];

  for (const ruta of rutas) {
    const html = await (await fetch(`${baseUrl}${ruta}`)).text();

    assert.doesNotMatch(html, /https?:\/\//, `${ruta} no debe usar CDN ni recursos externos.`);
    assert.doesNotMatch(html, /<style[\s>]/i, `${ruta} no debe incluir estilos en línea.`);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, `${ruta} no debe incluir scripts en línea.`);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, `${ruta} no debe usar manejadores en línea.`);
  }
});

test('una ruta API inexistente responde JSON 404', async (t) => {
  const { baseUrl } = await iniciarApp(t);
  const respuesta = await fetch(`${baseUrl}/api/no-existe`);
  const cuerpo = await respuesta.json();

  assert.equal(respuesta.status, 404);
  assert.equal(cuerpo.error.codigo, 'NO_ENCONTRADO');
});

test('una página inexistente responde 404', async (t) => {
  const { baseUrl } = await iniciarApp(t);
  const respuesta = await fetch(`${baseUrl}/pagina-que-no-existe`);
  const html = await respuesta.text();

  assert.equal(respuesta.status, 404);
  assert.match(respuesta.headers.get('content-type') ?? '', /text\/html/);
  assert.match(html, /Página no encontrada|Esta página no existe/);
  assert.match(html, /Volver al inicio/);
});
