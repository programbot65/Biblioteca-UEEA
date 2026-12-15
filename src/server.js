import { crearApp } from './app.js';
import { config } from './config.js';
import { inicializarBase } from './database/inicializacion.js';
import { cerrarDb } from './database/conexion.js';

let servidor = null;
let cerrando = false;

function cerrar(senal) {
  if (cerrando) return;
  cerrando = true;

  console.log(`\nCerrando servidor (${senal})...`);

  if (!servidor) {
    cerrarDb();
    process.exit(0);
  }

  servidor.close(() => {
    cerrarDb();
    process.exit(0);
  });

  setTimeout(() => {
    cerrarDb();
    process.exit(1);
  }, 5000).unref();
}

try {
  inicializarBase();

  const app = crearApp();
  const urlVisible = `http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.puerto}`;

  servidor = app.listen(config.puerto, config.host, () => {
    console.log('');
    console.log('  Biblioteca UEEA');
    console.log(`  Sistema disponible en ${urlVisible}`);
    console.log(`  Base de datos: ${config.dbPath}`);
    console.log(`  Entorno: ${config.entorno}`);
    console.log('  Presiona Ctrl+C para detener el servidor.');
    console.log('');
  });

  servidor.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`El puerto ${config.puerto} ya está en uso. Cierra el otro servidor o cambia PORT en .env.`);
    } else {
      console.error('No se pudo iniciar el servidor:', error);
    }
    cerrarDb();
    process.exit(1);
  });
} catch (error) {
  console.error('No se pudo iniciar el sistema:', error.message);
  cerrarDb();
  process.exit(1);
}

process.on('SIGINT', () => cerrar('SIGINT'));
process.on('SIGTERM', () => cerrar('SIGTERM'));
