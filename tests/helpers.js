import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crearApp } from '../src/app.js';
import { abrirDb, cerrarDb } from '../src/database/conexion.js';
import { inicializarBase } from '../src/database/inicializacion.js';
import { sembrarDatosPrueba } from './datos-prueba.js';

/**
 * Arranca la app en un puerto temporal y con una base SQLite aislada en la
 * carpeta temporal del sistema. Nunca abre storage/biblioteca.db.
 */
export async function iniciarApp(t, { sembrar = false } = {}) {
  const carpetaTemporal = fs.mkdtempSync(
    path.join(os.tmpdir(), 'biblioteca-ueea-pruebas-')
  );
  const rutaBase = path.join(carpetaTemporal, 'prueba.db');
  let servidor = null;
  let baseAbierta = false;

  try {
    abrirDb(rutaBase);
    baseAbierta = true;
    inicializarBase();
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
      carpetaTemporal
    };
  } catch (error) {
    if (servidor) {
      await new Promise((resolve) => servidor.close(resolve));
    }
    if (baseAbierta) cerrarDb();
    fs.rmSync(carpetaTemporal, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100
    });
    throw error;
  }
}
