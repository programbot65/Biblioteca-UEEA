import fs from 'node:fs';
import path from 'node:path';
import { config } from '../src/config.js';
import { cerrarDb, obtenerDb } from '../src/database/conexion.js';
import { inicializarBase } from '../src/database/inicializacion.js';

function marcaTiempo(fecha = new Date()) {
  const dos = (valor) => String(valor).padStart(2, '0');
  return [
    fecha.getFullYear(),
    dos(fecha.getMonth() + 1),
    dos(fecha.getDate())
  ].join('') + `-${dos(fecha.getHours())}${dos(fecha.getMinutes())}${dos(fecha.getSeconds())}`;
}

try {
  inicializarBase();

  const db = obtenerDb();
  const carpetaRespaldos = path.join(config.storageDir, 'respaldos');
  fs.mkdirSync(carpetaRespaldos, { recursive: true });

  const destino = path.join(carpetaRespaldos, `biblioteca-${marcaTiempo()}.db`);
  await db.backup(destino);

  const tamano = fs.statSync(destino).size;
  console.log(`Respaldo creado correctamente: ${destino}`);
  console.log(`Tamaño: ${(tamano / 1024).toFixed(1)} KB`);
} catch (error) {
  console.error('No se pudo crear el respaldo:', error.message);
  process.exitCode = 1;
} finally {
  cerrarDb();
}
