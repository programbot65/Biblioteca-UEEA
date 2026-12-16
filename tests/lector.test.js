import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { obtenerDb } from '../src/database/conexion.js';
import { fechaHoyISO, sumarDias } from '../src/utils/fechas.js';
import { hashToken } from '../src/utils/seguridad.js';
import {
  CEDULA_VALIDA,
  CEDULA_VALIDA_2,
  CEDULA_VALIDA_3,
  crearPdfMinimo,
  enviarArchivoAdmin,
  iniciarApp,
  iniciarSesionAdmin,
  pedirAdmin
} from './helpers.js';

const CURSO = '2.º de Bachillerato';

async function preparar(t) {
  const app = await iniciarApp(t, { admin: true });
  const login = await iniciarSesionAdmin(app.baseUrl);
  assert.equal(login.respuesta.status, 200);
  const sesion = { cookie: login.cookie, csrfToken: login.csrfToken };

  const categoria = await pedirAdmin(app.baseUrl, sesion, '/api/admin/categorias', {
    method: 'POST',
    body: { nombre: 'Categoría de lectura' }
  });
  assert.equal(categoria.respuesta.status, 201, JSON.stringify(categoria.cuerpo));

  return { ...app, sesion, categoriaId: categoria.cuerpo.datos.id };
}

async function crearLibro(baseUrl, sesion, categoriaId, opciones = {}) {
  const {
    codigo = 'LEC-001',
    titulo = 'Libro digital de prueba',
    autor = 'Autora de prueba',
    ejemplares = ['LEC-001-E1'],
    documento = null,
    nombreDocumento = 'libro.pdf'
  } = opciones;

  const creado = await pedirAdmin(baseUrl, sesion, '/api/admin/libros', {
    method: 'POST',
    body: { codigo, titulo, autor, categoriaId, editorial: 'Editorial', anioPublicacion: 2022 }
  });
  assert.equal(creado.respuesta.status, 201, JSON.stringify(creado.cuerpo));

  for (const codigoEjemplar of ejemplares) {
    const ejemplar = await pedirAdmin(
      baseUrl,
      sesion,
      `/api/admin/libros/${creado.cuerpo.datos.id}/ejemplares`,
      { method: 'POST', body: { codigo: codigoEjemplar } }
    );
    assert.equal(ejemplar.respuesta.status, 201, JSON.stringify(ejemplar.cuerpo));
  }

  if (documento) {
    const subida = await enviarArchivoAdmin(
      baseUrl,
      sesion,
      `/api/admin/libros/${creado.cuerpo.datos.id}/documento`,
      { campo: 'documento', archivo: documento, tipo: 'application/pdf', nombre: nombreDocumento }
    );
    assert.equal(subida.respuesta.status, 200, JSON.stringify(subida.cuerpo));
  }

  return creado.cuerpo.datos;
}

async function solicitarPrestamo(baseUrl, libroId, extra = {}) {
  const cuerpo = {
    solicitudId: crypto.randomUUID(),
    cedula: CEDULA_VALIDA,
    nombres: 'Lucía',
    apellidos: 'Mora',
    curso: CURSO,
    libroId,
    ...extra
  };

  const respuesta = await fetch(`${baseUrl}/api/prestamos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(cuerpo)
  });
  const datos = await respuesta.json();
  return { respuesta, cuerpo: datos, solicitud: cuerpo };
}

async function pedirLectura(baseUrl, idPrestamo, token, sufijo = '') {
  const headers = { Accept: 'application/json' };
  if (token !== undefined) headers['X-Lectura-Token'] = token;

  const respuesta = await fetch(`${baseUrl}/api/lectura/${idPrestamo}${sufijo}`, { headers });

  let cuerpo = null;
  if ((respuesta.headers.get('content-type') ?? '').includes('application/json')) {
    try {
      cuerpo = await respuesta.json();
    } catch {
      cuerpo = null;
    }
  }

  return { respuesta, cuerpo };
}

async function prepararPrestamoConDocumento(t, opciones = {}) {
  const contexto = await preparar(t);
  const pdf = opciones.pdf ?? crearPdfMinimo('Lectura protegida');
  const libro = await crearLibro(contexto.baseUrl, contexto.sesion, contexto.categoriaId, {
    codigo: opciones.codigo ?? 'LEC-001',
    titulo: opciones.titulo ?? 'Libro digital de prueba',
    autor: opciones.autor ?? 'Autora de prueba',
    ejemplares: opciones.ejemplares ?? ['LEC-001-E1'],
    documento: pdf,
    nombreDocumento: opciones.nombreDocumento ?? 'libro.pdf'
  });

  const solicitud = await solicitarPrestamo(contexto.baseUrl, libro.id);
  assert.equal(solicitud.respuesta.status, 201, JSON.stringify(solicitud.cuerpo));
  assert.equal(solicitud.cuerpo.datos.lectura.disponible, true);

  return {
    ...contexto,
    pdf,
    libro,
    prestamo: solicitud.cuerpo.datos.prestamo,
    token: solicitud.cuerpo.datos.lectura.token,
    url: solicitud.cuerpo.datos.lectura.url,
    solicitud: solicitud.solicitud
  };
}

/* ------------------------------------------------------------------ */
/* Acceso autorizado y documento protegido                             */
/* ------------------------------------------------------------------ */

test('lector: el token válido entrega metadatos y el PDF protegido sin caché', async (t) => {
  const { baseUrl, pdf, libro, prestamo, token, url } = await prepararPrestamoConDocumento(t);
  const hoy = fechaHoyISO();

  assert.equal(url, `/pages/lector?prestamo=${prestamo.id}#token=${token}`);
  assert.ok(token.length >= 32);

  const metadatos = await pedirLectura(baseUrl, prestamo.id, token);
  assert.equal(metadatos.respuesta.status, 200, JSON.stringify(metadatos.cuerpo));
  assert.match(metadatos.respuesta.headers.get('cache-control') ?? '', /no-store/);
  assert.deepEqual(metadatos.cuerpo.datos, {
    prestamo: {
      id: prestamo.id,
      codigo: prestamo.codigo,
      fechaPrestamo: hoy,
      fechaLimite: sumarDias(hoy, 7),
      diasRestantes: 7
    },
    libro: {
      id: libro.id,
      codigo: 'LEC-001',
      titulo: 'Libro digital de prueba',
      autor: 'Autora de prueba'
    },
    documento: {
      nombre: 'libro.pdf',
      mime: 'application/pdf',
      tamano: pdf.length
    }
  });

  const acceso = obtenerDb()
    .prepare('SELECT token_hash, ultimo_acceso FROM accesos_lectura WHERE prestamo_id = ?')
    .get(prestamo.id);
  assert.equal(acceso.token_hash, hashToken(token));
  assert.ok(acceso.ultimo_acceso, 'Debe registrar el último acceso a la lectura.');

  const documento = await fetch(`${baseUrl}/api/lectura/${prestamo.id}/documento`, {
    headers: { 'X-Lectura-Token': token }
  });
  const bytes = Buffer.from(await documento.arrayBuffer());

  assert.equal(documento.status, 200);
  assert.match(documento.headers.get('content-type') ?? '', /^application\/pdf/);
  assert.match(documento.headers.get('content-disposition') ?? '', /^inline;\s/);
  assert.match(documento.headers.get('content-disposition') ?? '', /filename="libro\.pdf"/);
  assert.equal(documento.headers.get('cache-control'), 'no-store, private, max-age=0');
  assert.equal(documento.headers.get('pragma'), 'no-cache');
  assert.equal(documento.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(bytes.length, pdf.length);
  assert.ok(bytes.equals(pdf), 'El documento entregado debe coincidir con el PDF almacenado.');

  // El documento no es accesible por una ruta estática ni sin token.
  const sinToken = await pedirLectura(baseUrl, prestamo.id, undefined, '/documento');
  assert.equal(sinToken.respuesta.status, 401);
  assert.equal(sinToken.cuerpo.error.codigo, 'LECTURA_NO_AUTORIZADA');
  assert.match(sinToken.respuesta.headers.get('cache-control') ?? '', /no-store/);
});

test('lector: rechaza tokens ausentes, inválidos, ajenos o préstamos inexistentes', async (t) => {
  const { baseUrl, prestamo, token } = await prepararPrestamoConDocumento(t);

  const sinToken = await pedirLectura(baseUrl, prestamo.id, undefined);
  assert.equal(sinToken.respuesta.status, 401);
  assert.equal(sinToken.cuerpo.error.codigo, 'LECTURA_NO_AUTORIZADA');

  const tokenVacio = await pedirLectura(baseUrl, prestamo.id, '');
  assert.equal(tokenVacio.respuesta.status, 401);
  assert.equal(tokenVacio.cuerpo.error.codigo, 'LECTURA_NO_AUTORIZADA');

  const tokenCorto = await pedirLectura(baseUrl, prestamo.id, 'abc123');
  assert.equal(tokenCorto.respuesta.status, 401);
  assert.equal(tokenCorto.cuerpo.error.codigo, 'LECTURA_NO_AUTORIZADA');

  const tokenLargo = await pedirLectura(baseUrl, prestamo.id, 'x'.repeat(201));
  assert.equal(tokenLargo.respuesta.status, 401);
  assert.equal(tokenLargo.cuerpo.error.codigo, 'LECTURA_NO_AUTORIZADA');

  const tokenAleatorio = crypto.randomBytes(32).toString('hex');
  for (const sufijo of ['', '/documento']) {
    const ajeno = await pedirLectura(baseUrl, prestamo.id, tokenAleatorio, sufijo);
    assert.equal(ajeno.respuesta.status, 403, sufijo);
    assert.equal(ajeno.cuerpo.error.codigo, 'LECTURA_NO_AUTORIZADA', sufijo);
  }

  const idInvalido = await pedirLectura(baseUrl, 'abc', token);
  assert.equal(idInvalido.respuesta.status, 400);
  assert.equal(idInvalido.cuerpo.error.codigo, 'ID_INVALIDO');

  const idCero = await pedirLectura(baseUrl, 0, token);
  assert.equal(idCero.respuesta.status, 400);
  assert.equal(idCero.cuerpo.error.codigo, 'ID_INVALIDO');

  // Token válido de un préstamo no sirve para consultar otro identificador.
  for (const sufijo of ['', '/documento']) {
    const otroId = await pedirLectura(baseUrl, 999999, token, sufijo);
    assert.equal(otroId.respuesta.status, 403, sufijo);
    assert.equal(otroId.cuerpo.error.codigo, 'LECTURA_NO_AUTORIZADA', sufijo);
  }

  // El documento no se sirve como archivo estático.
  const estatico = await fetch(`${baseUrl}/storage/documentos/${path.basename(token)}.pdf`);
  assert.equal(estatico.status, 404);
});

/* ------------------------------------------------------------------ */
/* Rotación del token                                                  */
/* ------------------------------------------------------------------ */

test('lector: la consulta pública rota el token y la solicitud repetida no emite uno nuevo', async (t) => {
  const { baseUrl, prestamo, token: tokenInicial, solicitud } = await prepararPrestamoConDocumento(t);

  const consulta = await fetch(
    `${baseUrl}/api/prestamos/consulta?${new URLSearchParams({
      cedula: CEDULA_VALIDA,
      codigo: prestamo.codigo
    })}`
  );
  const cuerpoConsulta = await consulta.json();
  assert.equal(consulta.status, 200, JSON.stringify(cuerpoConsulta));
  assert.equal(cuerpoConsulta.datos.lectura.disponible, true);

  const tokenNuevo = cuerpoConsulta.datos.lectura.token;
  assert.ok(tokenNuevo.length >= 32);
  assert.notEqual(tokenNuevo, tokenInicial);

  // El token anterior deja de servir y el nuevo autoriza.
  const viejo = await pedirLectura(baseUrl, prestamo.id, tokenInicial);
  assert.equal(viejo.respuesta.status, 403);
  assert.equal(viejo.cuerpo.error.codigo, 'LECTURA_NO_AUTORIZADA');

  const nuevo = await pedirLectura(baseUrl, prestamo.id, tokenNuevo);
  assert.equal(nuevo.respuesta.status, 200, JSON.stringify(nuevo.cuerpo));

  const acceso = obtenerDb()
    .prepare('SELECT token_hash, ultimo_acceso, revocado_en FROM accesos_lectura WHERE prestamo_id = ?')
    .get(prestamo.id);
  assert.equal(acceso.token_hash, hashToken(tokenNuevo));
  assert.notEqual(acceso.token_hash, tokenNuevo);
  assert.equal(acceso.revocado_en, null);
  assert.ok(acceso.ultimo_acceso, 'La consulta al nuevo token debe registrar el acceso.');

  // Reenviar la misma solicitud (doble clic) no rota ni expone el token.
  const repetida = await solicitarPrestamo(baseUrl, solicitud.libroId, {
    solicitudId: solicitud.solicitudId
  });
  assert.equal(repetida.respuesta.status, 200, JSON.stringify(repetida.cuerpo));
  assert.equal(repetida.cuerpo.datos.repetido, true);
  assert.deepEqual(repetida.cuerpo.datos.lectura, {
    disponible: false,
    motivo: 'SOLICITUD_REPETIDA'
  });
  assert.equal(repetida.cuerpo.datos.lectura.token, undefined);

  const sigueValido = await pedirLectura(baseUrl, prestamo.id, tokenNuevo);
  assert.equal(sigueValido.respuesta.status, 200);
  assert.equal(
    obtenerDb()
      .prepare('SELECT token_hash FROM accesos_lectura WHERE prestamo_id = ?')
      .get(prestamo.id).token_hash,
    hashToken(tokenNuevo)
  );
});

/* ------------------------------------------------------------------ */
/* Bloqueos: devolución, vencimiento, libro inactivo y documento       */
/* ------------------------------------------------------------------ */

test('lector: bloquea el acceso al devolver, vencer o desactivar el libro', async (t) => {
  const contexto = await preparar(t);
  const { baseUrl, sesion } = contexto;

  async function crearPrestamoDigital({ codigo, titulo, cedula, nombres, apellidos }) {
    const libro = await crearLibro(baseUrl, sesion, contexto.categoriaId, {
      codigo,
      titulo,
      ejemplares: [`${codigo}-E1`],
      documento: crearPdfMinimo(titulo)
    });

    const solicitud = await solicitarPrestamo(baseUrl, libro.id, {
      cedula,
      nombres,
      apellidos
    });
    assert.equal(solicitud.respuesta.status, 201, JSON.stringify(solicitud.cuerpo));

    return {
      libro,
      prestamo: solicitud.cuerpo.datos.prestamo,
      token: solicitud.cuerpo.datos.lectura.token
    };
  }

  async function consultarPublico(cedula, codigo) {
    const respuesta = await fetch(
      `${baseUrl}/api/prestamos/consulta?${new URLSearchParams({ cedula, codigo })}`
    );
    return { respuesta, cuerpo: await respuesta.json() };
  }

  // 1) Devolución: revoca el acceso y bloquea metadatos y documento.
  const devuelto = await crearPrestamoDigital({
    codigo: 'LEC-010',
    titulo: 'Para devolver',
    cedula: CEDULA_VALIDA,
    nombres: 'Lucía',
    apellidos: 'Mora'
  });

  const devolucion = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/prestamos/${devuelto.prestamo.id}/devolver`,
    { method: 'POST', body: {} }
  );
  assert.equal(devolucion.respuesta.status, 200, JSON.stringify(devolucion.cuerpo));

  for (const sufijo of ['', '/documento']) {
    const bloqueado = await pedirLectura(baseUrl, devuelto.prestamo.id, devuelto.token, sufijo);
    assert.equal(bloqueado.respuesta.status, 403, sufijo);
    assert.equal(bloqueado.cuerpo.error.codigo, 'LECTURA_BLOQUEADA', sufijo);
    assert.match(bloqueado.cuerpo.error.mensaje, /devuelto/i);
  }

  const accesoDevuelto = obtenerDb()
    .prepare('SELECT revocado_en FROM accesos_lectura WHERE prestamo_id = ?')
    .get(devuelto.prestamo.id);
  assert.ok(accesoDevuelto.revocado_en, 'La devolución debe marcar el acceso como revocado.');

  const consultaDevuelto = await consultarPublico(CEDULA_VALIDA, devuelto.prestamo.codigo);
  assert.equal(consultaDevuelto.respuesta.status, 200);
  assert.deepEqual(consultaDevuelto.cuerpo.datos.lectura, {
    disponible: false,
    motivo: 'DEVUELTO'
  });

  // 2) Vencimiento: aunque siga activo, el acceso queda bloqueado y revocado.
  const vencido = await crearPrestamoDigital({
    codigo: 'LEC-011',
    titulo: 'Para vencer',
    cedula: CEDULA_VALIDA,
    nombres: 'Lucía',
    apellidos: 'Mora'
  });
  obtenerDb()
    .prepare("UPDATE prestamos SET fecha_prestamo = '2019-12-25', fecha_limite = '2020-01-01' WHERE id = ?")
    .run(vencido.prestamo.id);

  for (const sufijo of ['', '/documento']) {
    const bloqueado = await pedirLectura(baseUrl, vencido.prestamo.id, vencido.token, sufijo);
    assert.equal(bloqueado.respuesta.status, 403, sufijo);
    assert.equal(bloqueado.cuerpo.error.codigo, 'LECTURA_BLOQUEADA', sufijo);
    assert.match(bloqueado.cuerpo.error.mensaje, /vencido/i);
  }

  const accesoVencido = obtenerDb()
    .prepare('SELECT revocado_en FROM accesos_lectura WHERE prestamo_id = ?')
    .get(vencido.prestamo.id);
  assert.ok(accesoVencido.revocado_en, 'El vencimiento debe marcar el acceso como revocado.');

  const consultaVencido = await consultarPublico(CEDULA_VALIDA, vencido.prestamo.codigo);
  assert.equal(consultaVencido.respuesta.status, 200);
  assert.deepEqual(consultaVencido.cuerpo.datos.lectura, {
    disponible: false,
    motivo: 'VENCIDO'
  });

  // 3) Libro inactivo: bloquea la lectura sin necesidad de revocar el token.
  const inactivo = await crearPrestamoDigital({
    codigo: 'LEC-012',
    titulo: 'Libro que se desactiva',
    cedula: CEDULA_VALIDA_2,
    nombres: 'Elena',
    apellidos: 'Vera'
  });
  obtenerDb().prepare('UPDATE libros SET activo = 0 WHERE id = ?').run(inactivo.libro.id);

  for (const sufijo of ['', '/documento']) {
    const bloqueado = await pedirLectura(baseUrl, inactivo.prestamo.id, inactivo.token, sufijo);
    assert.equal(bloqueado.respuesta.status, 403, sufijo);
    assert.equal(bloqueado.cuerpo.error.codigo, 'LECTURA_BLOQUEADA', sufijo);
    assert.match(bloqueado.cuerpo.error.mensaje, /no está disponible para lectura digital/i);
  }

  const consultaInactivo = await consultarPublico(CEDULA_VALIDA_2, inactivo.prestamo.codigo);
  assert.equal(consultaInactivo.respuesta.status, 200);
  assert.deepEqual(consultaInactivo.cuerpo.datos.lectura, {
    disponible: false,
    motivo: 'LIBRO_NO_DISPONIBLE'
  });

  // 4) Un préstamo vigente de otro estudiante sigue funcionando con normalidad.
  const vigente = await crearPrestamoDigital({
    codigo: 'LEC-013',
    titulo: 'Sigue vigente',
    cedula: CEDULA_VALIDA_3,
    nombres: 'Iván',
    apellidos: 'Soto'
  });
  const lecturaVigente = await pedirLectura(baseUrl, vigente.prestamo.id, vigente.token);
  assert.equal(lecturaVigente.respuesta.status, 200, JSON.stringify(lecturaVigente.cuerpo));
});

test('lector: responde 404 si el documento digital fue eliminado del almacenamiento', async (t) => {
  const { baseUrl, storageDir, libro, prestamo, token } = await prepararPrestamoConDocumento(t, {
    codigo: 'LEC-020',
    titulo: 'Documento eliminado',
    ejemplares: ['LEC-020-E1']
  });

  const fila = obtenerDb()
    .prepare('SELECT documento_ruta FROM libros WHERE id = ?')
    .get(libro.id);
  assert.match(fila.documento_ruta, /^documentos\/.+\.pdf$/);

  const rutaDocumento = path.resolve(storageDir, fila.documento_ruta);
  assert.ok(fs.existsSync(rutaDocumento), 'El documento debe existir antes de la prueba.');
  fs.rmSync(rutaDocumento);

  for (const sufijo of ['', '/documento']) {
    const respuesta = await pedirLectura(baseUrl, prestamo.id, token, sufijo);
    assert.equal(respuesta.respuesta.status, 404, sufijo);
    assert.equal(respuesta.cuerpo.error.codigo, 'DOCUMENTO_NO_DISPONIBLE', sufijo);
    assert.match(respuesta.respuesta.headers.get('cache-control') ?? '', /no-store/);
  }

  // La consulta pública sigue localizando el préstamo aunque falte el archivo.
  const consulta = await fetch(
    `${baseUrl}/api/prestamos/consulta?${new URLSearchParams({
      cedula: CEDULA_VALIDA,
      codigo: prestamo.codigo
    })}`
  );
  assert.equal(consulta.status, 200);
  const cuerpoConsulta = await consulta.json();
  assert.equal(cuerpoConsulta.datos.prestamo.codigo, prestamo.codigo);
});
