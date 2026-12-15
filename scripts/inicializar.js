import { inicializarBase } from '../src/database/inicializacion.js';
import { cerrarDb } from '../src/database/conexion.js';
import { config } from '../src/config.js';

try {
  inicializarBase();
  console.log('Base de datos inicializada correctamente.');
  console.log(`Ubicación: ${config.dbPath}`);
} catch (error) {
  console.error('No se pudo inicializar la base de datos:', error.message);
  process.exitCode = 1;
} finally {
  cerrarDb();
}
