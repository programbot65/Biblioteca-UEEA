import test from 'node:test';
import assert from 'node:assert/strict';
import { obtenerDb } from '../src/database/conexion.js';
import { hashToken } from '../src/utils/seguridad.js';
import {
  ADMIN_PRUEBA,
  iniciarApp,
  iniciarSesionAdmin,
  pedirAdmin
} from './helpers.js';

test('POST /api/admin/login crea una sesión segura con cookie HttpOnly y token CSRF', async (t) => {
  const { baseUrl } = await iniciarApp(t, { admin: true });
  const resultado = await iniciarSesionAdmin(baseUrl);

  assert.equal(resultado.respuesta.status, 200);
  assert.equal(resultado.administrador.usuario, ADMIN_PRUEBA.usuario);
  assert.equal(resultado.administrador.nombre, ADMIN_PRUEBA.nombre);
  assert.ok(resultado.csrfToken && resultado.csrfToken.length >= 20);
  assert.ok(Number.isFinite(Date.parse(resultado.cuerpo.datos.expiraEn)));
  assert.ok(Date.parse(resultado.cuerpo.datos.expiraEn) > Date.now());

  const cookies = resultado.respuesta.headers.getSetCookie();
  const cookieSesion = cookies.find((valor) => valor.startsWith('ueea_admin_sesion='));
  assert.ok(cookieSesion, 'Debe emitir la cookie de sesión.');
  assert.match(cookieSesion, /HttpOnly/i);
  assert.match(cookieSesion, /SameSite=Strict/i);
  assert.match(cookieSesion, /Path=\//i);

  const tokenCookie = resultado.cookie.split('=')[1];
  assert.ok(tokenCookie.length >= 32);

  // La base guarda el hash del token y de la contraseña, nunca el valor en claro.
  const sesion = obtenerDb()
    .prepare('SELECT token_hash, csrf_token FROM sesiones_admin ORDER BY id DESC LIMIT 1')
    .get();
  assert.equal(sesion.token_hash, hashToken(tokenCookie));
  assert.notEqual(sesion.token_hash, tokenCookie);
  assert.equal(sesion.csrf_token, resultado.csrfToken);

  const admin = obtenerDb()
    .prepare('SELECT password_hash FROM administradores WHERE usuario = ?')
    .get(ADMIN_PRUEBA.usuario);
  assert.match(admin.password_hash, /^scrypt\$/);
  assert.ok(!admin.password_hash.includes(ADMIN_PRUEBA.password));

  const sesionActual = await pedirAdmin(baseUrl, resultado, '/api/admin/sesion');
  assert.equal(sesionActual.respuesta.status, 200);
  assert.equal(sesionActual.cuerpo.datos.administrador.usuario, ADMIN_PRUEBA.usuario);
  assert.equal(sesionActual.cuerpo.datos.csrfToken, resultado.csrfToken);
});

test('el login rechaza credenciales incorrectas sin revelar si el usuario existe', async (t) => {
  const { baseUrl } = await iniciarApp(t, { admin: true });

  const incorrecta = await iniciarSesionAdmin(baseUrl, {
    usuario: ADMIN_PRUEBA.usuario,
    password: 'ClaveEquivocada2026'
  });
  assert.equal(incorrecta.respuesta.status, 401);
  assert.equal(incorrecta.cuerpo.error.codigo, 'CREDENCIALES_INVALIDAS');
  assert.equal(incorrecta.cookie, null);

  const inexistente = await iniciarSesionAdmin(baseUrl, {
    usuario: 'no.existe',
    password: 'ClaveEquivocada2026'
  });
  assert.equal(inexistente.respuesta.status, 401);
  assert.equal(inexistente.cuerpo.error.codigo, 'CREDENCIALES_INVALIDAS');
  assert.equal(inexistente.cuerpo.error.mensaje, incorrecta.cuerpo.error.mensaje);
  assert.equal(inexistente.cookie, null);

  const vacio = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: baseUrl },
    body: JSON.stringify({ usuario: '', password: '' })
  });
  assert.equal(vacio.status, 400);
  assert.equal((await vacio.json()).error.codigo, 'DATOS_INVALIDOS');
});

test('el login bloquea temporalmente tras cinco intentos fallidos', async (t) => {
  const { baseUrl } = await iniciarApp(t, { admin: true });
  const credencialesMalas = { usuario: ADMIN_PRUEBA.usuario, password: 'Incorrecta2026' };

  for (let intento = 0; intento < 5; intento += 1) {
    const fallo = await iniciarSesionAdmin(baseUrl, credencialesMalas);
    assert.equal(fallo.respuesta.status, 401, `Intento ${intento + 1}`);
  }

  const bloqueado = await iniciarSesionAdmin(baseUrl, credencialesMalas);
  assert.equal(bloqueado.respuesta.status, 429);
  assert.equal(bloqueado.cuerpo.error.codigo, 'DEMASIADOS_INTENTOS');

  // Incluso con la contraseña correcta sigue bloqueado durante la ventana.
  const conClaveCorrecta = await iniciarSesionAdmin(baseUrl);
  assert.equal(conClaveCorrecta.respuesta.status, 429);
  assert.equal(conClaveCorrecta.cuerpo.error.codigo, 'DEMASIADOS_INTENTOS');
});

test('las rutas administrativas exigen sesión válida', async (t) => {
  const { baseUrl } = await iniciarApp(t, { admin: true });

  const resumen = await fetch(`${baseUrl}/api/admin/resumen`);
  assert.equal(resumen.status, 401);
  assert.equal((await resumen.json()).error.codigo, 'NO_AUTENTICADO');

  const crear = await fetch(`${baseUrl}/api/admin/categorias`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: baseUrl },
    body: JSON.stringify({ nombre: 'Sin sesión' })
  });
  assert.equal(crear.status, 401);
  assert.equal((await crear.json()).error.codigo, 'NO_AUTENTICADO');

  const cookieFalsa = await fetch(`${baseUrl}/api/admin/resumen`, {
    headers: { Cookie: 'ueea_admin_sesion=token-inventado-que-no-existe-1234567890' }
  });
  assert.equal(cookieFalsa.status, 401);

  // Los recursos estáticos del panel sí son públicos.
  const css = await fetch(`${baseUrl}/admin/css/admin.css`);
  assert.equal(css.status, 200);
});

test('las mutaciones administrativas exigen token CSRF y origen permitido', async (t) => {
  const { baseUrl } = await iniciarApp(t, { admin: true });
  const sesion = await iniciarSesionAdmin(baseUrl);
  assert.equal(sesion.respuesta.status, 200);

  const sinCsrf = await fetch(`${baseUrl}/api/admin/categorias`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: baseUrl,
      Cookie: sesion.cookie
    },
    body: JSON.stringify({ nombre: 'Narrativa' })
  });
  assert.equal(sinCsrf.status, 403);
  assert.equal((await sinCsrf.json()).error.codigo, 'CSRF_INVALIDO');

  const csrfErroneo = await fetch(`${baseUrl}/api/admin/categorias`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: baseUrl,
      Cookie: sesion.cookie,
      'X-CSRF-Token': 'token-csrf-invalido'
    },
    body: JSON.stringify({ nombre: 'Narrativa' })
  });
  assert.equal(csrfErroneo.status, 403);
  assert.equal((await csrfErroneo.json()).error.codigo, 'CSRF_INVALIDO');

  const origenAjeno = await fetch(`${baseUrl}/api/admin/categorias`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://malicioso.example',
      Cookie: sesion.cookie,
      'X-CSRF-Token': sesion.csrfToken
    },
    body: JSON.stringify({ nombre: 'Narrativa' })
  });
  assert.equal(origenAjeno.status, 403);
  assert.equal((await origenAjeno.json()).error.codigo, 'ORIGEN_INVALIDO');

  const sitioCruzado = await fetch(`${baseUrl}/api/admin/categorias`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Sec-Fetch-Site': 'cross-site',
      Cookie: sesion.cookie,
      'X-CSRF-Token': sesion.csrfToken
    },
    body: JSON.stringify({ nombre: 'Narrativa' })
  });
  assert.equal(sitioCruzado.status, 403);
  assert.equal((await sitioCruzado.json()).error.codigo, 'ORIGEN_INVALIDO');

  // Las lecturas no requieren CSRF.
  const lectura = await pedirAdmin(baseUrl, sesion, '/api/admin/resumen');
  assert.equal(lectura.respuesta.status, 200);

  // Una mutación con cookie, CSRF y mismo origen sí se procesa.
  const valida = await pedirAdmin(baseUrl, sesion, '/api/admin/categorias', {
    method: 'POST',
    body: { nombre: 'Narrativa' }
  });
  assert.equal(valida.respuesta.status, 201);
  assert.equal(valida.cuerpo.datos.nombre, 'Narrativa');
});

test('POST /api/admin/logout cierra la sesión e invalida la cookie', async (t) => {
  const { baseUrl } = await iniciarApp(t, { admin: true });
  const sesion = await iniciarSesionAdmin(baseUrl);

  const logout = await pedirAdmin(baseUrl, sesion, '/api/admin/logout', { method: 'POST' });
  assert.equal(logout.respuesta.status, 200);
  assert.equal(logout.cuerpo.datos.cerrado, true);

  const setCookie = logout.respuesta.headers.getSetCookie().join(';');
  assert.match(setCookie, /ueea_admin_sesion=;/);

  const despues = await pedirAdmin(baseUrl, sesion, '/api/admin/sesion');
  assert.equal(despues.respuesta.status, 401);
  assert.equal(despues.cuerpo.error.codigo, 'NO_AUTENTICADO');

  assert.equal(obtenerDb().prepare('SELECT COUNT(*) AS total FROM sesiones_admin').get().total, 0);
});

test('una sesión expirada deja de ser válida', async (t) => {
  const { baseUrl } = await iniciarApp(t, { admin: true });
  const sesion = await iniciarSesionAdmin(baseUrl);

  obtenerDb()
    .prepare("UPDATE sesiones_admin SET expira_en = '2020-01-01T00:00:00.000Z'")
    .run();

  const actual = await pedirAdmin(baseUrl, sesion, '/api/admin/sesion');
  assert.equal(actual.respuesta.status, 401);
  assert.equal(actual.cuerpo.error.codigo, 'NO_AUTENTICADO');
});

test('el guardia de /admin redirige según el estado de la sesión', async (t) => {
  const { baseUrl } = await iniciarApp(t, { admin: true });

  for (const ruta of ['/admin', '/admin/', '/admin/index.html']) {
    const respuesta = await fetch(`${baseUrl}${ruta}`, { redirect: 'manual' });
    assert.equal(respuesta.status, 302, ruta);
    assert.equal(respuesta.headers.get('location'), '/admin/login', ruta);
  }

  const loginPagina = await fetch(`${baseUrl}/admin/login`, { redirect: 'manual' });
  assert.equal(loginPagina.status, 200);
  assert.match(loginPagina.headers.get('content-type') ?? '', /text\/html/);

  const sesion = await iniciarSesionAdmin(baseUrl);
  const loginConSesion = await fetch(`${baseUrl}/admin/login`, {
    redirect: 'manual',
    headers: { Cookie: sesion.cookie }
  });
  assert.equal(loginConSesion.status, 302);
  assert.equal(loginConSesion.headers.get('location'), '/admin/');

  const panel = await fetch(`${baseUrl}/admin/`, {
    redirect: 'manual',
    headers: { Cookie: sesion.cookie }
  });
  assert.equal(panel.status, 200);
  assert.match(panel.headers.get('content-type') ?? '', /text\/html/);
});
