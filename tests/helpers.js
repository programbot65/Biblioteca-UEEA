import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crearApp } from '../src/app.js';
import {
  establecerStorageDir,
  obtenerStorageDirPorDefecto
} from '../src/config.js';
import { abrirDb, cerrarDb } from '../src/database/conexion.js';
import { inicializarBase } from '../src/database/inicializacion.js';
import { crearAdmin } from '../src/repositories/administradores.repo.js';
import { reiniciarIntentosLogin } from '../src/services/auth.service.js';
import { hashPassword } from '../src/utils/seguridad.js';
import { sembrarDatosPrueba } from './datos-prueba.js';

export const ADMIN_PRUEBA = Object.freeze({
  usuario: 'admin.prueba',
  password: 'ClaveSegura2026',
  nombre: 'Administrador de pruebas'
});

export const CEDULA_VALIDA = '1710034065';
export const CEDULA_VALIDA_2 = '0102030400';
export const CEDULA_VALIDA_3 = '0926687856';

export function crearAdminPrueba({
  usuario = ADMIN_PRUEBA.usuario,
  password = ADMIN_PRUEBA.password,
  nombre = ADMIN_PRUEBA.nombre
} = {}) {
  const id = crearAdmin({ usuario, nombre, passwordHash: hashPassword(password) });
  return { id, usuario, password, nombre };
}

/**
 * Arranca la app en un puerto temporal y con base SQLite y carpeta storage
 * aisladas en la carpeta temporal del sistema. Nunca toca storage/biblioteca.db.
 */
export async function iniciarApp(
  t,
  { sembrar = false, admin = false, adminCredenciales = {} } = {}
) {
  const carpetaTemporal = fs.mkdtempSync(path.join(os.tmpdir(), 'biblioteca-ueea-pruebas-'));
  const rutaBase = path.join(carpetaTemporal, 'prueba.db');
  const storageDir = path.join(carpetaTemporal, 'storage');
  let servidor = null;
  let baseAbierta = false;

  establecerStorageDir(storageDir);
  reiniciarIntentosLogin();

  try {
    abrirDb(rutaBase);
    baseAbierta = true;
    inicializarBase();
    const adminCreado = admin ? crearAdminPrueba(adminCredenciales) : null;
    const datos = sembrar ? sembrarDatosPrueba() : null;

    const app = crearApp();
    servidor = app.listen(0, '127.0.0.1');

    await new Promise((resolve, reject) => {
      servidor.once('listening', resolve);
      servidor.once('error', reject);
    });

    t.after(async () => {
      await new Promise((resolve) => servidor.close(resolve));
      cerrarDb();
      establecerStorageDir(obtenerStorageDirPorDefecto());
      fs.rmSync(carpetaTemporal, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100
      });
    });

    const { port } = servidor.address();

    return {
      servidor,
      baseUrl: `http://127.0.0.1:${port}`,
      datos,
      admin: adminCreado,
      carpetaTemporal,
      storageDir
    };
  } catch (error) {
    if (servidor) {
      await new Promise((resolve) => servidor.close(resolve));
    }
    if (baseAbierta) cerrarDb();
    establecerStorageDir(obtenerStorageDirPorDefecto());
    fs.rmSync(carpetaTemporal, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100
    });
    throw error;
  }
}

export async function iniciarSesionAdmin(baseUrl, credenciales = ADMIN_PRUEBA) {
  const respuesta = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Origin: baseUrl
    },
    body: JSON.stringify({
      usuario: credenciales.usuario,
      password: credenciales.password
    })
  });

  let cuerpo = null;
  try {
    cuerpo = await respuesta.json();
  } catch {
    cuerpo = null;
  }

  const cookies = respuesta.headers.getSetCookie?.() ?? [];
  const cookieSesion = cookies.find((valor) => valor.startsWith('ueea_admin_sesion='));
  const cookie = cookieSesion ? cookieSesion.split(';')[0] : null;

  return {
    respuesta,
    cuerpo,
    cookie,
    csrfToken: cuerpo?.datos?.csrfToken ?? null,
    administrador: cuerpo?.datos?.administrador ?? null
  };
}

export async function pedirAdmin(baseUrl, sesion, ruta, opciones = {}) {
  const metodo = (opciones.method ?? 'GET').toUpperCase();
  const headers = {
    Accept: 'application/json',
    Origin: baseUrl,
    ...(opciones.headers ?? {})
  };

  if (sesion?.cookie) headers.Cookie = sesion.cookie;
  if (sesion?.csrfToken) headers['X-CSRF-Token'] = sesion.csrfToken;

  let body;
  if (opciones.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opciones.body);
  }

  const respuesta = await fetch(`${baseUrl}${ruta}`, { method: metodo, headers, body });
  let cuerpo = null;

  try {
    cuerpo = await respuesta.json();
  } catch {
    cuerpo = null;
  }

  return { respuesta, cuerpo };
}

export async function enviarArchivoAdmin(baseUrl, sesion, ruta, opciones = {}) {
  const metodo = opciones.method ?? 'POST';
  const formulario = new FormData();

  for (const [clave, valor] of Object.entries(opciones.campos ?? {})) {
    formulario.append(clave, String(valor));
  }

  if (opciones.archivo) {
    formulario.append(
      opciones.campo ?? 'archivo',
      new Blob([opciones.archivo], { type: opciones.tipo ?? 'application/octet-stream' }),
      opciones.nombre ?? 'archivo.bin'
    );
  }

  const headers = {
    Accept: 'application/json',
    Origin: baseUrl,
    Cookie: sesion.cookie,
    'X-CSRF-Token': sesion.csrfToken
  };

  const respuesta = await fetch(`${baseUrl}${ruta}`, {
    method: metodo,
    headers,
    body: formulario
  });

  let cuerpo = null;
  try {
    cuerpo = await respuesta.json();
  } catch {
    cuerpo = null;
  }

  return { respuesta, cuerpo };
}

export function crearPdfMinimo(texto = 'Biblioteca UEEA') {
  const contenido = `BT /F1 20 Tf 36 100 Td (${texto.replace(/[()\\]/g, '')}) Tj ET`;
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 320 144] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(contenido, 'latin1')} >>\nstream\n${contenido}\nendstream`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];

  objetos.forEach((objeto, indice) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${indice + 1} 0 obj\n${objeto}\nendobj\n`;
  });

  const inicioXref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;

  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
