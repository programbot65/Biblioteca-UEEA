import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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

const CURSO_UNO = '2.º de Bachillerato';

async function preparar(t) {
  const app = await iniciarApp(t, { admin: true });
  const login = await iniciarSesionAdmin(app.baseUrl);
  assert.equal(login.respuesta.status, 200);
  const sesion = { cookie: login.cookie, csrfToken: login.csrfToken };

  const categoria = await pedirAdmin(app.baseUrl, sesion, '/api/admin/categorias', {
    method: 'POST',
    body: { nombre: 'Categoría de préstamos' }
  });
  assert.equal(categoria.respuesta.status, 201);

  return { ...app, sesion, categoriaId: categoria.cuerpo.datos.id };
}

async function crearLibro(baseUrl, sesion, categoriaId, opciones = {}) {
  const {
    codigo = 'LIB-001',
    titulo = 'Libro de préstamos',
    autor = 'Autor de prueba',
    ejemplares = [],
    documento = null,
    activo = true
  } = opciones;

  const creado = await pedirAdmin(baseUrl, sesion, '/api/admin/libros', {
    method: 'POST',
    body: { codigo, titulo, autor, categoriaId, editorial: 'Editorial', anioPublicacion: 2020 }
  });
  assert.equal(creado.respuesta.status, 201, JSON.stringify(creado.cuerpo));
  const libro = creado.cuerpo.datos;

  const idsEjemplares = [];

  for (const codigoEjemplar of ejemplares) {
    const ejemplar = await pedirAdmin(
      baseUrl,
      sesion,
      `/api/admin/libros/${libro.id}/ejemplares`,
      { method: 'POST', body: { codigo: codigoEjemplar } }
    );
    assert.equal(ejemplar.respuesta.status, 201, JSON.stringify(ejemplar.cuerpo));
    idsEjemplares.push(ejemplar.cuerpo.datos.id);
  }

  if (documento) {
    const subida = await enviarArchivoAdmin(
      baseUrl,
      sesion,
      `/api/admin/libros/${libro.id}/documento`,
      { campo: 'documento', archivo: documento, tipo: 'application/pdf', nombre: 'libro.pdf' }
    );
    assert.equal(subida.respuesta.status, 200, JSON.stringify(subida.cuerpo));
  }

  if (!activo) {
    const baja = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/estado`, {
      method: 'PUT',
      body: { activo: false }
    });
    assert.equal(baja.respuesta.status, 200);
  }

  return { ...libro, ejemplaresIds: idsEjemplares };
}

function datosPrestamo(libroId, extra = {}) {
  return {
    solicitudId: crypto.randomUUID(),
    cedula: CEDULA_VALIDA,
    nombres: 'Lucía',
    apellidos: 'Mora',
    curso: CURSO_UNO,
    libroId,
    ...extra
  };
}

async function solicitar(baseUrl, cuerpo) {
  const respuesta = await fetch(`${baseUrl}/api/prestamos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(cuerpo)
  });
  let datos = null;
  try {
    datos = await respuesta.json();
  } catch {
    datos = null;
  }
  return { respuesta, cuerpo: datos };
}

async function consultar(baseUrl, cedula, codigo) {
  const params = new URLSearchParams();
  if (cedula !== undefined) params.set('cedula', cedula);
  if (codigo !== undefined) params.set('codigo', codigo);
  const respuesta = await fetch(`${baseUrl}/api/prestamos/consulta?${params}`);
  return { respuesta, cuerpo: await respuesta.json() };
}

async function renovar(baseUrl, cuerpo) {
  const respuesta = await fetch(`${baseUrl}/api/prestamos/renovar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(cuerpo)
  });
  return { respuesta, cuerpo: await respuesta.json() };
}

async function actualizarReglas(baseUrl, sesion, datos) {
  const { respuesta, cuerpo } = await pedirAdmin(baseUrl, sesion, '/api/admin/configuracion', {
    method: 'PUT',
    body: datos
  });
  assert.equal(respuesta.status, 200, JSON.stringify(cuerpo));
  return cuerpo.datos;
}

/* ------------------------------------------------------------------ */
/* Solicitud pública                                                   */
/* ------------------------------------------------------------------ */

test('solicitud pública: registra préstamo, estudiante, ejemplar y acceso de lectura', async (t) => {
  const { baseUrl, sesion, categoriaId } = await preparar(t);
  const pdf = crearPdfMinimo('Lectura protegida');
  const libro = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'PRE-001',
    titulo: 'Lectura protegida',
    ejemplares: ['PRE-001-E1', 'PRE-001-E2'],
    documento: pdf
  });

  const hoy = fechaHoyISO();
  const { respuesta, cuerpo } = await solicitar(baseUrl, datosPrestamo(libro.id));

  assert.equal(respuesta.status, 201, JSON.stringify(cuerpo));
  assert.equal(cuerpo.datos.repetido, false);

  const { prestamo, lectura } = cuerpo.datos;
  assert.match(prestamo.codigo, /^PR-\d{8}-[A-F0-9]{24}$/);
  assert.equal(prestamo.estado, 'activo');
  assert.equal(prestamo.vencido, false);
  assert.equal(prestamo.fechaPrestamo, hoy);
  assert.equal(prestamo.fechaLimite, sumarDias(hoy, 7));
  assert.equal(prestamo.diasRestantes, 7);
  assert.equal(prestamo.renovaciones, 0);
  assert.equal(prestamo.renovadoEn, null);
  assert.equal(prestamo.devolucion, null);
  assert.equal(prestamo.ejemplar.codigo, 'PRE-001-E1');
  assert.deepEqual(
    {
      nombres: prestamo.estudiante.nombres,
      apellidos: prestamo.estudiante.apellidos,
      nombreCompleto: prestamo.estudiante.nombreCompleto,
      curso: prestamo.estudiante.curso
    },
    {
      nombres: 'Lucía',
      apellidos: 'Mora',
      nombreCompleto: 'Lucía Mora',
      curso: CURSO_UNO
    }
  );
  assert.ok(!JSON.stringify(cuerpo).includes(CEDULA_VALIDA), 'La respuesta pública no debe exponer la cédula.');
  assert.equal(prestamo.libro.id, libro.id);
  assert.equal(prestamo.libro.codigo, 'PRE-001');
  assert.equal(prestamo.libro.titulo, 'Lectura protegida');
  assert.equal(prestamo.libro.activo, true);
  assert.equal(prestamo.libro.tieneDocumento, true);

  assert.equal(lectura.disponible, true);
  assert.ok(lectura.token.length >= 32);
  assert.equal(lectura.url, `/pages/lector?prestamo=${prestamo.id}#token=${lectura.token}`);

  // El token se guarda hasheado en la base.
  const acceso = obtenerDb()
    .prepare('SELECT token_hash, revocado_en FROM accesos_lectura WHERE prestamo_id = ?')
    .get(prestamo.id);
  assert.equal(acceso.token_hash, hashToken(lectura.token));
  assert.notEqual(acceso.token_hash, lectura.token);
  assert.equal(acceso.revocado_en, null);

  // El estudiante se creó automáticamente y el ejemplar quedó prestado.
  const estudiante = obtenerDb()
    .prepare('SELECT cedula, nombres, apellidos, curso FROM estudiantes WHERE cedula = ?')
    .get(CEDULA_VALIDA);
  assert.deepEqual(estudiante, {
    cedula: CEDULA_VALIDA,
    nombres: 'Lucía',
    apellidos: 'Mora',
    curso: CURSO_UNO
  });

  const ejemplares = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/ejemplares`);
  const porCodigo = new Map(ejemplares.cuerpo.datos.map((item) => [item.codigo, item]));
  assert.equal(porCodigo.get('PRE-001-E1').estado, 'prestado');
  assert.equal(porCodigo.get('PRE-001-E1').prestamoActivo.codigo, prestamo.codigo);
  assert.equal(porCodigo.get('PRE-001-E1').prestamoActivo.vencido, false);
  assert.equal(porCodigo.get('PRE-001-E2').estado, 'disponible');

  // Los ejemplares públicos no exponen datos internos.
  const publicos = await (await fetch(`${baseUrl}/api/libros/${libro.id}/ejemplares`)).json();
  assert.equal(publicos.datos.total, 2);
  assert.equal(publicos.datos.disponibles, 1);
  assert.deepEqual(
    publicos.datos.ejemplares.find((item) => item.codigo === 'PRE-001-E1'),
    { codigo: 'PRE-001-E1', estado: 'prestado', disponible: false }
  );
  const textoPublico = JSON.stringify(publicos).toLowerCase();
  for (const prohibido of ['estudiante', 'prestamo', 'cedula', 'token']) {
    assert.ok(!textoPublico.includes(prohibido), `No debe incluir "${prohibido}".`);
  }

  // El estudiante aparece en el panel con su préstamo activo.
  const listaEstudiantes = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes?q=lucia');
  assert.equal(listaEstudiantes.cuerpo.datos.length, 1);
  const estudianteAdmin = listaEstudiantes.cuerpo.datos[0];
  assert.equal(estudianteAdmin.cedula, CEDULA_VALIDA);
  assert.equal(estudianteAdmin.prestamosActivos, 1);
  assert.equal(estudianteAdmin.prestamosVencidos, 0);
  const detalleEstudiante = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/estudiantes/${estudianteAdmin.id}`
  );
  assert.equal(detalleEstudiante.cuerpo.datos.prestamosActivosLista.length, 1);
  assert.equal(detalleEstudiante.cuerpo.datos.prestamosActivosLista[0].codigo, prestamo.codigo);

  // Resumen administrativo coherente.
  const resumen = await pedirAdmin(baseUrl, sesion, '/api/admin/resumen');
  assert.equal(resumen.respuesta.status, 200);
  const r = resumen.cuerpo.datos;
  assert.equal(r.librosActivos, 1);
  assert.equal(r.documentosDigitales, 1);
  assert.equal(r.categorias, 1);
  assert.equal(r.estudiantes, 1);
  assert.equal(r.ejemplaresTotales, 2);
  assert.equal(r.ejemplaresDisponibles, 1);
  assert.equal(r.ejemplaresPrestados, 1);
  assert.deepEqual(r.prestamos, { total: 1, activos: 1, vigentes: 1, vencidos: 0, devueltos: 0 });
  assert.equal(r.fecha, hoy);
  assert.deepEqual(r.reglas, {
    maxLibrosPorEstudiante: 3,
    diasPrestamo: 7,
    renovacionPermitida: true,
    maxRenovaciones: 1,
    diasRenovacion: 7,
    bloquearVencidos: true
  });

  // Préstamo sin documento digital: no genera enlace de lectura.
  const libroSinPdf = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'PRE-002',
    titulo: 'Sin versión digital',
    ejemplares: ['PRE-002-E1']
  });
  const sinPdf = await solicitar(
    baseUrl,
    datosPrestamo(libroSinPdf.id, {
      cedula: CEDULA_VALIDA_2,
      nombres: 'Mateo',
      apellidos: 'Ríos',
      curso: '3.º de Bachillerato',
      dias: 3
    })
  );
  assert.equal(sinPdf.respuesta.status, 201, JSON.stringify(sinPdf.cuerpo));
  assert.equal(sinPdf.cuerpo.datos.prestamo.fechaLimite, sumarDias(hoy, 3));
  assert.equal(sinPdf.cuerpo.datos.prestamo.diasRestantes, 3);
  assert.deepEqual(sinPdf.cuerpo.datos.lectura, { disponible: false, motivo: 'SIN_DOCUMENTO' });
  assert.equal(sinPdf.cuerpo.datos.lectura.token, undefined);
  assert.equal(sinPdf.cuerpo.datos.lectura.url, undefined);
});

test('solicitud pública: rechaza datos inválidos, libros no disponibles y plazos fuera de regla', async (t) => {
  const { baseUrl, sesion, categoriaId } = await preparar(t);
  const libro = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'VAL-001',
    ejemplares: ['VAL-001-E1']
  });
  const inactivo = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'VAL-002',
    ejemplares: ['VAL-002-E1'],
    activo: false
  });
  const sinEjemplares = await crearLibro(baseUrl, sesion, categoriaId, { codigo: 'VAL-003' });

  const casos = [
    [{ solicitudId: undefined }, 400, 'SOLICITUD_INVALIDA'],
    [{ solicitudId: 'corta' }, 400, 'SOLICITUD_INVALIDA'],
    [{ cedula: '123' }, 400, 'CEDULA_INVALIDA'],
    [{ cedula: '1234567890' }, 400, 'CEDULA_INVALIDA'],
    [{ nombres: 'Lucía123' }, 400, 'DATOS_INVALIDOS'],
    [{ apellidos: undefined }, 400, 'DATOS_INVALIDOS'],
    [{ nombres: 'A' }, 400, 'DATOS_INVALIDOS'],
    [{ curso: 'Curso inventado' }, 400, 'CURSO_INVALIDO'],
    [{ libroId: 999999 }, 404, 'LIBRO_NO_ENCONTRADO'],
    [{ libroId: inactivo.id }, 404, 'LIBRO_NO_ENCONTRADO'],
    [{ libroId: sinEjemplares.id }, 409, 'SIN_EJEMPLARES_DISPONIBLES'],
    [{ dias: 0 }, 400, 'DATOS_INVALIDOS'],
    [{ dias: 8 }, 400, 'DATOS_INVALIDOS'],
    [{ dias: 'muchos' }, 400, 'DATOS_INVALIDOS']
  ];

  for (const [extra, estado, codigo] of casos) {
    const { respuesta, cuerpo } = await solicitar(baseUrl, datosPrestamo(libro.id, extra));
    assert.equal(respuesta.status, estado, JSON.stringify(extra));
    assert.equal(cuerpo.error.codigo, codigo, JSON.stringify(extra));
  }

  // Cuerpo que no es un objeto.
  const arreglo = await fetch(`${baseUrl}/api/prestamos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([1, 2, 3])
  });
  assert.equal(arreglo.status, 400);
  assert.equal((await arreglo.json()).error.codigo, 'DATOS_INVALIDOS');

  // Libro con ejemplar en mantenimiento: sin disponibles.
  const mantenimiento = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'VAL-004',
    ejemplares: []
  });
  await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${mantenimiento.id}/ejemplares`, {
    method: 'POST',
    body: { codigo: 'VAL-004-E1', estado: 'mantenimiento' }
  });
  const sinDisponibles = await solicitar(baseUrl, datosPrestamo(mantenimiento.id));
  assert.equal(sinDisponibles.respuesta.status, 409);
  assert.equal(sinDisponibles.cuerpo.error.codigo, 'SIN_EJEMPLARES_DISPONIBLES');

  // Ninguna de las solicitudes inválidas debió crear préstamos.
  assert.equal(obtenerDb().prepare('SELECT COUNT(*) AS total FROM prestamos').get().total, 0);
});

test('solicitud pública: aplica límite configurable, duplicados y reglas reflejadas en la API pública', async (t) => {
  const { baseUrl, sesion, categoriaId } = await preparar(t);
  const libroA = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'REG-001',
    ejemplares: ['REG-001-E1']
  });
  const libroB = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'REG-002',
    ejemplares: ['REG-002-E1']
  });
  const libroC = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'REG-003',
    ejemplares: ['REG-003-E1']
  });
  const libroD = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'REG-004',
    ejemplares: ['REG-004-E1']
  });

  const primero = await solicitar(baseUrl, datosPrestamo(libroA.id));
  assert.equal(primero.respuesta.status, 201);

  // Duplicado del mismo libro con otro identificador de solicitud.
  const duplicado = await solicitar(baseUrl, datosPrestamo(libroA.id));
  assert.equal(duplicado.respuesta.status, 409);
  assert.equal(duplicado.cuerpo.error.codigo, 'LIBRO_YA_PRESTADO');
  assert.match(duplicado.cuerpo.error.mensaje, /Devuélvelo/);

  // Límite por defecto: 3 préstamos activos.
  assert.equal((await solicitar(baseUrl, datosPrestamo(libroB.id))).respuesta.status, 201);
  assert.equal((await solicitar(baseUrl, datosPrestamo(libroC.id))).respuesta.status, 201);
  const cuarto = await solicitar(baseUrl, datosPrestamo(libroD.id));
  assert.equal(cuarto.respuesta.status, 409);
  assert.equal(cuarto.cuerpo.error.codigo, 'LIMITE_PRESTAMOS');

  // Cambiar la regla en el panel se refleja de inmediato en la página pública.
  const nuevas = await actualizarReglas(baseUrl, sesion, {
    maxLibrosPorEstudiante: 4,
    diasPrestamo: 10
  });
  assert.equal(nuevas.maxLibrosPorEstudiante, 4);
  assert.equal(nuevas.diasPrestamo, 10);

  const inicio = await (await fetch(`${baseUrl}/api/inicio`)).json();
  assert.equal(inicio.datos.reglas.maxLibrosPorEstudiante, 4);
  assert.equal(inicio.datos.reglas.diasPrestamo, 10);

  const cuartoAhora = await solicitar(
    baseUrl,
    datosPrestamo(libroD.id, { dias: 4, cedula: CEDULA_VALIDA_2, nombres: 'Elena', apellidos: 'Vera' })
  );
  assert.equal(cuartoAhora.respuesta.status, 201);
  assert.equal(cuartoAhora.cuerpo.datos.prestamo.fechaLimite, sumarDias(fechaHoyISO(), 4));

  // El nuevo plazo por defecto es 10 días.
  const libroE = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'REG-005',
    ejemplares: ['REG-005-E1']
  });
  const conNuevoPlazo = await solicitar(baseUrl, datosPrestamo(libroE.id));
  assert.equal(conNuevoPlazo.respuesta.status, 201);
  assert.equal(conNuevoPlazo.cuerpo.datos.prestamo.diasRestantes, 10);
  assert.equal(conNuevoPlazo.cuerpo.datos.prestamo.fechaLimite, sumarDias(fechaHoyISO(), 10));

  const plazoExcedido = await solicitar(
    baseUrl,
    datosPrestamo(libroE.id, { cedula: CEDULA_VALIDA_3, nombres: 'Iván', apellidos: 'Soto', dias: 11 })
  );
  assert.equal(plazoExcedido.respuesta.status, 400);
  assert.equal(plazoExcedido.cuerpo.error.codigo, 'DATOS_INVALIDOS');

  // Reducir el límite por debajo de los préstamos activos también aplica al instante.
  await actualizarReglas(baseUrl, sesion, { maxLibrosPorEstudiante: 1 });
  const bloqueado = await solicitar(
    baseUrl,
    datosPrestamo(libroE.id, { cedula: CEDULA_VALIDA_2, nombres: 'Elena', apellidos: 'Vera' })
  );
  assert.equal(bloqueado.respuesta.status, 409);
  assert.equal(bloqueado.cuerpo.error.codigo, 'LIMITE_PRESTAMOS');
});

test('solicitud pública: bloquea estudiantes con préstamos vencidos según la regla', async (t) => {
  const { baseUrl, sesion, categoriaId } = await preparar(t);
  const libroA = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'VEN-001',
    ejemplares: ['VEN-001-E1']
  });
  const libroB = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'VEN-002',
    ejemplares: ['VEN-002-E1']
  });

  const prestamo = await solicitar(baseUrl, datosPrestamo(libroA.id));
  assert.equal(prestamo.respuesta.status, 201);
  const idPrestamo = prestamo.cuerpo.datos.prestamo.id;

  obtenerDb()
    .prepare("UPDATE prestamos SET fecha_prestamo = '2019-12-25', fecha_limite = '2020-01-01' WHERE id = ?")
    .run(idPrestamo);

  const bloqueado = await solicitar(baseUrl, datosPrestamo(libroB.id));
  assert.equal(bloqueado.respuesta.status, 409);
  assert.equal(bloqueado.cuerpo.error.codigo, 'ESTUDIANTE_CON_VENCIDOS');

  const consulta = await consultar(baseUrl, CEDULA_VALIDA, prestamo.cuerpo.datos.prestamo.codigo);
  assert.equal(consulta.respuesta.status, 200);
  assert.equal(consulta.cuerpo.datos.prestamo.vencido, true);
  assert.equal(consulta.cuerpo.datos.lectura.disponible, false);
  assert.equal(consulta.cuerpo.datos.lectura.motivo, 'VENCIDO');

  const resumen = await pedirAdmin(baseUrl, sesion, '/api/admin/resumen');
  assert.equal(resumen.cuerpo.datos.prestamos.vencidos, 1);
  assert.equal(resumen.cuerpo.datos.prestamos.vigentes, 0);
  assert.equal(resumen.cuerpo.datos.prestamos.activos, 1);

  const estudiantes = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes');
  assert.equal(estudiantes.cuerpo.datos[0].prestamosVencidos, 1);

  // Al desactivar el bloqueo, se permiten nuevos préstamos.
  await actualizarReglas(baseUrl, sesion, { bloquearVencidos: false });
  const permitido = await solicitar(baseUrl, datosPrestamo(libroB.id));
  assert.equal(permitido.respuesta.status, 201, JSON.stringify(permitido.cuerpo));

  const inicio = await (await fetch(`${baseUrl}/api/inicio`)).json();
  assert.equal(inicio.datos.reglas.bloquearVencidos, false);
});

test('solicitud pública: solicitudId es idempotente y no se reutiliza con otra cédula', async (t) => {
  const { baseUrl, sesion, categoriaId } = await preparar(t);
  const libro = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'IDEM-001',
    ejemplares: ['IDEM-001-E1', 'IDEM-001-E2'],
    documento: crearPdfMinimo('Idempotencia')
  });
  const datos = datosPrestamo(libro.id, { solicitudId: 'solicitud-idempotente-0001' });

  const primera = await solicitar(baseUrl, datos);
  assert.equal(primera.respuesta.status, 201);

  const repetida = await solicitar(baseUrl, datos);
  assert.equal(repetida.respuesta.status, 200);
  assert.equal(repetida.cuerpo.datos.repetido, true);
  assert.equal(repetida.cuerpo.datos.prestamo.id, primera.cuerpo.datos.prestamo.id);
  assert.equal(repetida.cuerpo.datos.prestamo.codigo, primera.cuerpo.datos.prestamo.codigo);
  assert.deepEqual(repetida.cuerpo.datos.lectura, {
    disponible: false,
    motivo: 'SOLICITUD_REPETIDA'
  });

  assert.equal(obtenerDb().prepare('SELECT COUNT(*) AS total FROM prestamos').get().total, 1);
  const ejemplares = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/ejemplares`);
  assert.equal(
    ejemplares.cuerpo.datos.filter((item) => item.estado === 'prestado').length,
    1
  );

  const conflictiva = await solicitar(baseUrl, {
    ...datos,
    cedula: CEDULA_VALIDA_2,
    nombres: 'Otra',
    apellidos: 'Persona'
  });
  assert.equal(conflictiva.respuesta.status, 409);
  assert.equal(conflictiva.cuerpo.error.codigo, 'SOLICITUD_CONFLICTIVA');
  assert.equal(obtenerDb().prepare('SELECT COUNT(*) AS total FROM prestamos').get().total, 1);
});

/* ------------------------------------------------------------------ */
/* Renovaciones y consulta pública                                     */
/* ------------------------------------------------------------------ */

test('renovación pública: amplía el plazo según las reglas y respeta vencidos y devoluciones', async (t) => {
  const { baseUrl, sesion, categoriaId } = await preparar(t);
  const libroA = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'REN-001',
    ejemplares: ['REN-001-E1']
  });
  const libroB = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'REN-002',
    ejemplares: ['REN-002-E1']
  });
  const libroC = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'REN-003',
    ejemplares: ['REN-003-E1']
  });

  const hoy = fechaHoyISO();
  const primera = await solicitar(baseUrl, datosPrestamo(libroA.id));
  assert.equal(primera.respuesta.status, 201);
  const { codigo } = primera.cuerpo.datos.prestamo;

  const renovada = await renovar(baseUrl, { cedula: CEDULA_VALIDA, codigo });
  assert.equal(renovada.respuesta.status, 200, JSON.stringify(renovada.cuerpo));
  assert.equal(renovada.cuerpo.datos.prestamo.renovaciones, 1);
  assert.equal(renovada.cuerpo.datos.prestamo.fechaLimite, sumarDias(hoy, 14));
  assert.equal(renovada.cuerpo.datos.prestamo.diasRestantes, 14);
  assert.ok(renovada.cuerpo.datos.prestamo.renovadoEn);

  const segunda = await renovar(baseUrl, { cedula: CEDULA_VALIDA, codigo });
  assert.equal(segunda.respuesta.status, 409);
  assert.equal(segunda.cuerpo.error.codigo, 'LIMITE_RENOVACIONES');

  const datosIncorrectos = await renovar(baseUrl, { cedula: CEDULA_VALIDA, codigo: 'PR-00000000-000000' });
  assert.equal(datosIncorrectos.respuesta.status, 404);
  assert.equal(datosIncorrectos.cuerpo.error.codigo, 'PRESTAMO_NO_ENCONTRADO');

  const cedulaInvalida = await renovar(baseUrl, { cedula: '123', codigo });
  assert.equal(cedulaInvalida.respuesta.status, 400);
  assert.equal(cedulaInvalida.cuerpo.error.codigo, 'CEDULA_INVALIDA');

  // Renovaciones deshabilitadas.
  const otra = await solicitar(
    baseUrl,
    datosPrestamo(libroB.id, { cedula: CEDULA_VALIDA_2, nombres: 'Elena', apellidos: 'Vera' })
  );
  assert.equal(otra.respuesta.status, 201);
  const codigoB = otra.cuerpo.datos.prestamo.codigo;

  await actualizarReglas(baseUrl, sesion, { renovacionPermitida: false });
  const deshabilitada = await renovar(baseUrl, { cedula: CEDULA_VALIDA_2, codigo: codigoB });
  assert.equal(deshabilitada.respuesta.status, 409);
  assert.equal(deshabilitada.cuerpo.error.codigo, 'RENOVACION_NO_PERMITIDA');

  // Varias renovaciones con días configurables.
  await actualizarReglas(baseUrl, sesion, {
    renovacionPermitida: true,
    maxRenovaciones: 2,
    diasRenovacion: 3
  });
  const r1 = await renovar(baseUrl, { cedula: CEDULA_VALIDA_2, codigo: codigoB });
  assert.equal(r1.respuesta.status, 200);
  assert.equal(r1.cuerpo.datos.prestamo.fechaLimite, sumarDias(hoy, 10));
  assert.equal(r1.cuerpo.datos.prestamo.renovaciones, 1);
  const r2 = await renovar(baseUrl, { cedula: CEDULA_VALIDA_2, codigo: codigoB });
  assert.equal(r2.respuesta.status, 200);
  assert.equal(r2.cuerpo.datos.prestamo.fechaLimite, sumarDias(hoy, 13));
  assert.equal(r2.cuerpo.datos.prestamo.renovaciones, 2);
  const r3 = await renovar(baseUrl, { cedula: CEDULA_VALIDA_2, codigo: codigoB });
  assert.equal(r3.respuesta.status, 409);
  assert.equal(r3.cuerpo.error.codigo, 'LIMITE_RENOVACIONES');

  // Préstamo vencido: no se renueva y se revoca el acceso.
  const tercera = await solicitar(
    baseUrl,
    datosPrestamo(libroC.id, { cedula: CEDULA_VALIDA_3, nombres: 'Iván', apellidos: 'Soto' })
  );
  assert.equal(tercera.respuesta.status, 201);
  const idC = tercera.cuerpo.datos.prestamo.id;
  obtenerDb()
    .prepare("UPDATE prestamos SET fecha_prestamo = '2019-12-25', fecha_limite = '2020-01-01' WHERE id = ?")
    .run(idC);

  const vencida = await renovar(baseUrl, {
    cedula: CEDULA_VALIDA_3,
    codigo: tercera.cuerpo.datos.prestamo.codigo
  });
  assert.equal(vencida.respuesta.status, 409);
  assert.equal(vencida.cuerpo.error.codigo, 'PRESTAMO_VENCIDO');

  // Préstamo devuelto: no se renueva.
  const devolver = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/prestamos/${primera.cuerpo.datos.prestamo.id}/devolver`,
    { method: 'POST', body: {} }
  );
  assert.equal(devolver.respuesta.status, 200);
  const devuelta = await renovar(baseUrl, { cedula: CEDULA_VALIDA, codigo });
  assert.equal(devuelta.respuesta.status, 409);
  assert.equal(devuelta.cuerpo.error.codigo, 'PRESTAMO_NO_ACTIVO');
});

test('consulta pública: devuelve el préstamo por cédula y código sin exponer la cédula', async (t) => {
  const { baseUrl, sesion, categoriaId } = await preparar(t);
  const libro = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'CON-001',
    titulo: 'Consultable',
    ejemplares: ['CON-001-E1'],
    documento: crearPdfMinimo('Consulta')
  });
  const creado = await solicitar(baseUrl, datosPrestamo(libro.id));
  assert.equal(creado.respuesta.status, 201);
  const { codigo } = creado.cuerpo.datos.prestamo;

  const consulta = await consultar(baseUrl, CEDULA_VALIDA, codigo);
  assert.equal(consulta.respuesta.status, 200);
  assert.equal(consulta.cuerpo.datos.prestamo.codigo, codigo);
  assert.equal(consulta.cuerpo.datos.prestamo.estado, 'activo');
  assert.equal(consulta.cuerpo.datos.lectura.disponible, true);
  assert.ok(consulta.cuerpo.datos.lectura.token.length >= 32);
  assert.ok(!JSON.stringify(consulta.cuerpo).includes(CEDULA_VALIDA));

  const noExiste = await consultar(baseUrl, CEDULA_VALIDA_2, codigo);
  assert.equal(noExiste.respuesta.status, 404);
  assert.equal(noExiste.cuerpo.error.codigo, 'PRESTAMO_NO_ENCONTRADO');

  const cedulaMala = await consultar(baseUrl, '123', codigo);
  assert.equal(cedulaMala.respuesta.status, 400);
  assert.equal(cedulaMala.cuerpo.error.codigo, 'CEDULA_INVALIDA');

  const sinCodigo = await consultar(baseUrl, CEDULA_VALIDA);
  assert.equal(sinCodigo.respuesta.status, 400);
  assert.equal(sinCodigo.cuerpo.error.codigo, 'DATOS_INVALIDOS');

  // Tras devolver, la consulta indica que ya no hay lectura disponible.
  const devolver = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/prestamos/${creado.cuerpo.datos.prestamo.id}/devolver`,
    { method: 'POST', body: { observaciones: 'Sin novedades' } }
  );
  assert.equal(devolver.respuesta.status, 200);

  const despues = await consultar(baseUrl, CEDULA_VALIDA, codigo);
  assert.equal(despues.respuesta.status, 200);
  assert.equal(despues.cuerpo.datos.prestamo.estado, 'devuelto');
  assert.equal(despues.cuerpo.datos.prestamo.vencido, false);
  assert.equal(despues.cuerpo.datos.prestamo.devolucion.observaciones, 'Sin novedades');
  assert.deepEqual(despues.cuerpo.datos.lectura, { disponible: false, motivo: 'DEVUELTO' });
});

/* ------------------------------------------------------------------ */
/* Panel administrativo de préstamos                                   */
/* ------------------------------------------------------------------ */

test('panel: creación de préstamos, filtros, detalle y devolución con liberación de ejemplar', async (t) => {
  const { baseUrl, sesion, categoriaId } = await preparar(t);
  const libro = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'ADM-001',
    titulo: 'Préstamo administrado',
    ejemplares: ['ADM-001-E1'],
    documento: crearPdfMinimo('Préstamo administrado')
  });
  const libroB = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'ADM-002',
    titulo: 'Segundo libro',
    ejemplares: ['ADM-002-E1']
  });

  // Sin estudiante registrado no se puede crear el préstamo desde el panel.
  const sinEstudiante = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos', {
    method: 'POST',
    body: { cedula: CEDULA_VALIDA, libroId: libro.id }
  });
  assert.equal(sinEstudiante.respuesta.status, 404);
  assert.equal(sinEstudiante.cuerpo.error.codigo, 'ESTUDIANTE_NO_ENCONTRADO');

  const estudiante = await pedirAdmin(baseUrl, sesion, '/api/admin/estudiantes', {
    method: 'POST',
    body: {
      cedula: CEDULA_VALIDA,
      nombres: 'Paula',
      apellidos: 'Méndez',
      curso: '1.º de Bachillerato'
    }
  });
  assert.equal(estudiante.respuesta.status, 201);

  const hoy = fechaHoyISO();
  const creado = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos', {
    method: 'POST',
    body: { cedula: CEDULA_VALIDA, libroId: libro.id, dias: 5 }
  });
  assert.equal(creado.respuesta.status, 201, JSON.stringify(creado.cuerpo));
  const prestamo = creado.cuerpo.datos.prestamo;
  assert.match(prestamo.codigo, /^PR-\d{8}-[A-F0-9]{24}$/);
  assert.equal(prestamo.fechaLimite, sumarDias(hoy, 5));
  assert.equal(prestamo.estudiante.cedula, CEDULA_VALIDA);
  assert.equal('lectura' in creado.cuerpo.datos, false);
  assert.equal('token' in prestamo, false);

  // Las reglas también aplican a los préstamos creados por el panel.
  const duplicado = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos', {
    method: 'POST',
    body: { cedula: CEDULA_VALIDA, libroId: libro.id }
  });
  assert.equal(duplicado.respuesta.status, 409);
  assert.equal(duplicado.cuerpo.error.codigo, 'LIBRO_YA_PRESTADO');

  const detalle = await pedirAdmin(baseUrl, sesion, `/api/admin/prestamos/${prestamo.id}`);
  assert.equal(detalle.respuesta.status, 200);
  assert.equal(detalle.cuerpo.datos.lecturaHabilitada, true);

  // Protecciones mientras el préstamo sigue activo.
  const bajaLibro = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/estado`, {
    method: 'PUT',
    body: { activo: false }
  });
  assert.equal(bajaLibro.respuesta.status, 409);
  assert.equal(bajaLibro.cuerpo.error.codigo, 'LIBRO_CON_PRESTAMOS_ACTIVOS');

  const eliminarLibro = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}`, {
    method: 'DELETE'
  });
  assert.equal(eliminarLibro.respuesta.status, 409);
  assert.equal(eliminarLibro.cuerpo.error.codigo, 'LIBRO_CON_PRESTAMOS_ACTIVOS');

  const ejemplarId = libro.ejemplaresIds[0];
  const cambiarEjemplar = await pedirAdmin(baseUrl, sesion, `/api/admin/ejemplares/${ejemplarId}`, {
    method: 'PUT',
    body: { estado: 'mantenimiento' }
  });
  assert.equal(cambiarEjemplar.respuesta.status, 409);
  assert.equal(cambiarEjemplar.cuerpo.error.codigo, 'EJEMPLAR_PRESTADO');

  const eliminarEjemplar = await pedirAdmin(baseUrl, sesion, `/api/admin/ejemplares/${ejemplarId}`, {
    method: 'DELETE'
  });
  assert.equal(eliminarEjemplar.respuesta.status, 409);
  assert.equal(eliminarEjemplar.cuerpo.error.codigo, 'EJEMPLAR_PRESTADO');

  const eliminarEstudiante = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/estudiantes/${estudiante.cuerpo.datos.id}`,
    { method: 'DELETE' }
  );
  assert.equal(eliminarEstudiante.respuesta.status, 409);
  assert.equal(eliminarEstudiante.cuerpo.error.codigo, 'ESTUDIANTE_CON_PRESTAMOS');

  // Devolución.
  const observacionesLargas = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/prestamos/${prestamo.id}/devolver`,
    { method: 'POST', body: { observaciones: 'x'.repeat(501) } }
  );
  assert.equal(observacionesLargas.respuesta.status, 400);

  const devolucion = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/prestamos/${prestamo.id}/devolver`,
    { method: 'POST', body: { observaciones: 'Entregado en buen estado' } }
  );
  assert.equal(devolucion.respuesta.status, 200, JSON.stringify(devolucion.cuerpo));
  assert.equal(devolucion.cuerpo.datos.prestamo.estado, 'devuelto');
  assert.equal(devolucion.cuerpo.datos.devolucion.fecha, hoy);
  assert.equal(devolucion.cuerpo.datos.devolucion.observaciones, 'Entregado en buen estado');
  assert.equal(devolucion.cuerpo.datos.devolucion.registradoPor, 'admin.prueba');
  assert.ok(devolucion.cuerpo.datos.devolucion.creadoEn);

  const segundaDevolucion = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/prestamos/${prestamo.id}/devolver`,
    { method: 'POST', body: {} }
  );
  assert.equal(segundaDevolucion.respuesta.status, 409);
  assert.equal(segundaDevolucion.cuerpo.error.codigo, 'PRESTAMO_NO_ACTIVO');

  const noExiste = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos/999999/devolver', {
    method: 'POST',
    body: {}
  });
  assert.equal(noExiste.respuesta.status, 404);
  assert.equal(noExiste.cuerpo.error.codigo, 'PRESTAMO_NO_ENCONTRADO');

  // El ejemplar vuelve a estar disponible y el acceso de lectura queda revocado.
  const ejemplares = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}/ejemplares`);
  assert.equal(ejemplares.cuerpo.datos[0].estado, 'disponible');
  assert.equal(ejemplares.cuerpo.datos[0].prestamoActivo, null);

  // El préstamo creado por el panel no emite token inmediato; si el estudiante
  // consulta su préstamo se emite uno, y al devolver debe quedar revocado.
  const acceso = obtenerDb()
    .prepare('SELECT revocado_en FROM accesos_lectura WHERE prestamo_id = ?')
    .get(prestamo.id);
  assert.equal(acceso, undefined);

  const detalleFinal = await pedirAdmin(baseUrl, sesion, `/api/admin/prestamos/${prestamo.id}`);
  assert.equal(detalleFinal.cuerpo.datos.lecturaHabilitada, false);

  // El estudiante queda sin préstamos activos.
  const estudianteFinal = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/estudiantes/${estudiante.cuerpo.datos.id}`
  );
  assert.equal(estudianteFinal.cuerpo.datos.prestamosActivos, 0);
  assert.equal(estudianteFinal.cuerpo.datos.prestamosActivosLista.length, 0);

  // Un libro con historial se da de baja lógica en lugar de borrarse.
  const eliminarConHistorial = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}`, {
    method: 'DELETE'
  });
  assert.equal(eliminarConHistorial.respuesta.status, 200);
  assert.equal(eliminarConHistorial.cuerpo.datos.accion, 'desactivado');
  const libroInactivo = await pedirAdmin(baseUrl, sesion, `/api/admin/libros/${libro.id}`);
  assert.equal(libroInactivo.cuerpo.datos.activo, false);
  assert.equal((await fetch(`${baseUrl}/api/libros/${libro.id}`)).status, 404);

  assert.equal(obtenerDb().prepare('SELECT COUNT(*) AS total FROM libros WHERE id = ?').get(libro.id).total, 1);

  // Ejemplar y estudiante con historial tampoco se eliminan.
  const ejemplarConHistorial = await pedirAdmin(baseUrl, sesion, `/api/admin/ejemplares/${ejemplarId}`, {
    method: 'DELETE'
  });
  assert.equal(ejemplarConHistorial.respuesta.status, 409);
  assert.equal(ejemplarConHistorial.cuerpo.error.codigo, 'EJEMPLAR_CON_HISTORIAL');

  const estudianteConHistorial = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/estudiantes/${estudiante.cuerpo.datos.id}`,
    { method: 'DELETE' }
  );
  assert.equal(estudianteConHistorial.respuesta.status, 409);
  assert.equal(estudianteConHistorial.cuerpo.error.codigo, 'ESTUDIANTE_CON_PRESTAMOS');

  // Listados y filtros de préstamos.
  const segundo = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos', {
    method: 'POST',
    body: { cedula: CEDULA_VALIDA, libroId: libroB.id }
  });
  assert.equal(segundo.respuesta.status, 201);
  const codigoB = segundo.cuerpo.datos.prestamo.codigo;

  const activos = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos?estado=activos');
  assert.equal(activos.respuesta.status, 200);
  assert.equal(activos.cuerpo.datos.length, 1);
  assert.equal(activos.cuerpo.datos[0].codigo, codigoB);
  assert.equal(activos.cuerpo.datos[0].estudiante.cedula, CEDULA_VALIDA);
  assert.equal(activos.cuerpo.paginacion.total, 1);

  const devueltos = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos?estado=devueltos');
  assert.equal(devueltos.cuerpo.datos.length, 1);
  assert.equal(devueltos.cuerpo.datos[0].codigo, prestamo.codigo);

  const busqueda = await pedirAdmin(
    baseUrl,
    sesion,
    `/api/admin/prestamos?q=${encodeURIComponent('Paula')}`
  );
  assert.equal(busqueda.cuerpo.datos.length, 2);

  const filtroInvalido = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos?estado=otro');
  assert.equal(filtroInvalido.respuesta.status, 400);
  assert.equal(filtroInvalido.cuerpo.error.codigo, 'PARAMETRO_INVALIDO');

  // Préstamo vencido en el filtro correspondiente.
  obtenerDb()
    .prepare("UPDATE prestamos SET fecha_prestamo = '2019-12-25', fecha_limite = '2020-01-01' WHERE id = ?")
    .run(segundo.cuerpo.datos.prestamo.id);
  const vencidos = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos?estado=vencidos');
  assert.equal(vencidos.cuerpo.datos.length, 1);
  assert.equal(vencidos.cuerpo.datos[0].vencido, true);

  const vigentes = await pedirAdmin(baseUrl, sesion, '/api/admin/prestamos?estado=vigentes');
  assert.equal(vigentes.cuerpo.datos.length, 0);
});

/* ------------------------------------------------------------------ */
/* Configuración e historial                                           */
/* ------------------------------------------------------------------ */

test('configuración: lectura, actualización parcial, validaciones e historial', async (t) => {
  const { baseUrl, sesion, categoriaId } = await preparar(t);

  const inicial = await pedirAdmin(baseUrl, sesion, '/api/admin/configuracion');
  assert.equal(inicial.respuesta.status, 200);
  assert.equal(inicial.cuerpo.datos.maxLibrosPorEstudiante, 3);
  assert.equal(inicial.cuerpo.datos.diasPrestamo, 7);
  assert.equal(inicial.cuerpo.datos.renovacionPermitida, true);
  assert.equal(inicial.cuerpo.datos.maxRenovaciones, 1);
  assert.equal(inicial.cuerpo.datos.diasRenovacion, 7);
  assert.equal(inicial.cuerpo.datos.bloquearVencidos, true);
  assert.ok('actualizadoEn' in inicial.cuerpo.datos);

  const actualizada = await actualizarReglas(baseUrl, sesion, { diasPrestamo: 12 });
  assert.equal(actualizada.diasPrestamo, 12);
  assert.equal(actualizada.maxLibrosPorEstudiante, 3);
  assert.equal(actualizada.renovacionPermitida, true);
  assert.ok(actualizada.actualizadoEn);

  const invalidos = [
    { diasPrestamo: 0 },
    { diasPrestamo: 61 },
    { diasPrestamo: 'muchos' },
    { maxLibrosPorEstudiante: 0 },
    { maxLibrosPorEstudiante: 21 },
    { maxRenovaciones: -1 },
    { maxRenovaciones: 11 },
    { diasRenovacion: 0 },
    { renovacionPermitida: 'quizás' },
    { bloquearVencidos: 2 }
  ];

  for (const datos of invalidos) {
    const { respuesta, cuerpo } = await pedirAdmin(baseUrl, sesion, '/api/admin/configuracion', {
      method: 'PUT',
      body: datos
    });
    assert.equal(respuesta.status, 400, JSON.stringify(datos));
    assert.equal(cuerpo.error.codigo, 'DATOS_INVALIDOS', JSON.stringify(datos));
  }

  const arreglo = await pedirAdmin(baseUrl, sesion, '/api/admin/configuracion', {
    method: 'PUT',
    body: []
  });
  assert.equal(arreglo.respuesta.status, 400);
  assert.equal(arreglo.cuerpo.error.codigo, 'DATOS_INVALIDOS');

  // Las reglas siguen intactas después de los intentos inválidos.
  const publico = await (await fetch(`${baseUrl}/api/inicio`)).json();
  assert.equal(publico.datos.reglas.diasPrestamo, 12);

  // Un préstamo nuevo usa el plazo configurado.
  const libro = await crearLibro(baseUrl, sesion, categoriaId, {
    codigo: 'CFG-001',
    ejemplares: ['CFG-001-E1']
  });
  const prestamo = await solicitar(baseUrl, datosPrestamo(libro.id));
  assert.equal(prestamo.respuesta.status, 201);
  assert.equal(prestamo.cuerpo.datos.prestamo.fechaLimite, sumarDias(fechaHoyISO(), 12));

  // Historial.
  const historial = await pedirAdmin(baseUrl, sesion, '/api/admin/historial');
  assert.equal(historial.respuesta.status, 200);
  assert.ok(Array.isArray(historial.cuerpo.tipos));
  assert.ok(historial.cuerpo.tipos.includes('prestamo_creado'));
  assert.ok(historial.cuerpo.tipos.includes('configuracion_actualizada'));
  assert.ok(historial.cuerpo.datos.length > 0);
  assert.equal(historial.cuerpo.paginacion.pagina, 1);

  const configuracion = await pedirAdmin(
    baseUrl,
    sesion,
    '/api/admin/historial?tipo=configuracion_actualizada'
  );
  assert.equal(configuracion.respuesta.status, 200);
  assert.ok(configuracion.cuerpo.datos.length >= 1);
  assert.ok(configuracion.cuerpo.datos.every((item) => item.tipo === 'configuracion_actualizada'));
  const movimiento = configuracion.cuerpo.datos[0];
  assert.equal(movimiento.detalles.antes.diasPrestamo, 7);
  assert.equal(movimiento.detalles.despues.diasPrestamo, 12);
  assert.equal(movimiento.administrador.usuario, 'admin.prueba');

  const busqueda = await pedirAdmin(baseUrl, sesion, '/api/admin/historial?q=regla');
  assert.equal(busqueda.respuesta.status, 200);
  assert.ok(busqueda.cuerpo.datos.length >= 1);

  const tipoInvalido = await pedirAdmin(baseUrl, sesion, '/api/admin/historial?tipo=inventado');
  assert.equal(tipoInvalido.respuesta.status, 400);
  assert.equal(tipoInvalido.cuerpo.error.codigo, 'PARAMETRO_INVALIDO');
});
