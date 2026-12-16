import readline from 'node:readline';
import { stdin, stdout } from 'node:process';
import { cerrarDb } from '../src/database/conexion.js';
import { inicializarBase } from '../src/database/inicializacion.js';
import {
  actualizarPasswordHash,
  buscarAdminPorUsuario,
  crearAdmin
} from '../src/repositories/administradores.repo.js';
import { registrarMovimiento } from '../src/repositories/historial.repo.js';
import { eliminarSesionesDeAdmin } from '../src/repositories/sesiones.repo.js';
import { hashPassword } from '../src/utils/seguridad.js';
import {
  validarPasswordAdmin,
  validarTextoRequerido,
  validarUsuarioAdmin
} from '../src/utils/validacion.js';

let silenciar = false;
let rl = null;
let escribirOriginal = null;

function preguntar(texto) {
  return new Promise((resolve) => {
    rl.question(texto, (respuesta) => resolve(respuesta.trim()));
  });
}

function preguntarOculto(texto) {
  return new Promise((resolve) => {
    stdout.write(texto);
    silenciar = true;
    rl.question('', (respuesta) => {
      silenciar = false;
      stdout.write('\n');
      resolve(respuesta);
    });
  });
}

async function main() {
  rl = readline.createInterface({
    input: stdin,
    output: stdout,
    terminal: Boolean(stdin.isTTY)
  });

  if (typeof rl._writeToOutput === 'function') {
    escribirOriginal = rl._writeToOutput.bind(rl);
    rl._writeToOutput = (texto) => {
      if (!silenciar && escribirOriginal) escribirOriginal(texto);
    };
  }

  inicializarBase();

  const usuarioInicial = (process.argv[2] ?? '').trim();
  const usuarioTexto = usuarioInicial || (await preguntar('Usuario administrador: '));
  const usuario = validarUsuarioAdmin(usuarioTexto);
  const existente = buscarAdminPorUsuario(usuario);

  if (existente) {
    const respuesta = (
      await preguntar(
        `El usuario "${usuario}" ya existe. ¿Deseas establecer una contraseña nueva? (s/N): `
      )
    ).toLowerCase();

    if (respuesta !== 's' && respuesta !== 'si' && respuesta !== 'sí') {
      console.log('No se realizaron cambios.');
      return;
    }

    const password = await preguntarOculto('Nueva contraseña: ');
    validarPasswordAdmin(password);
    const confirmacion = await preguntarOculto('Confirma la nueva contraseña: ');

    if (password !== confirmacion) {
      throw new Error('Las contraseñas no coinciden.');
    }

    actualizarPasswordHash(existente.id, hashPassword(password));
    eliminarSesionesDeAdmin(existente.id);
    registrarMovimiento({
      tipo: 'administrador_actualizado',
      descripcion: `Contraseña actualizada para el administrador ${usuario}.`,
      administradorId: existente.id
    });

    console.log('\nContraseña actualizada correctamente. Las sesiones abiertas se cerraron.');
    return;
  }

  const nombreTexto = await preguntar('Nombre para mostrar (opcional): ');
  const nombre = nombreTexto
    ? validarTextoRequerido(nombreTexto, { campo: 'nombre', min: 2, max: 80 })
    : null;

  const password = await preguntarOculto(
    'Contraseña (entre 10 y 128 caracteres, con al menos una letra y un número): '
  );
  validarPasswordAdmin(password);
  const confirmacion = await preguntarOculto('Confirma la contraseña: ');

  if (password !== confirmacion) {
    throw new Error('Las contraseñas no coinciden.');
  }

  const id = crearAdmin({
    usuario,
    nombre,
    passwordHash: hashPassword(password)
  });

  registrarMovimiento({
    tipo: 'administrador_creado',
    descripcion: `Administrador ${usuario} creado.`,
    administradorId: id
  });

  console.log(`\nAdministrador "${usuario}" creado correctamente.`);
  console.log('Ya puedes iniciar sesión en /admin/login.');
}

try {
  await main();
} catch (error) {
  console.error(`\nNo se pudo completar la operación: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (rl) rl.close();
  cerrarDb();
}
