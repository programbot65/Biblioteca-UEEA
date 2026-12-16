import { config } from '../config.js';
import { buscarAdminPorUsuario, registrarUltimoAccesoAdmin } from '../repositories/administradores.repo.js';
import { registrarMovimiento } from '../repositories/historial.repo.js';
import {
  actualizarUltimoAccesoSesion,
  buscarSesionPorTokenHash,
  crearSesion,
  eliminarSesion,
  eliminarSesionesExpiradas
} from '../repositories/sesiones.repo.js';
import { ErrorHttp } from '../utils/errores.js';
import {
  compararSeguro,
  generarToken,
  hashToken,
  verificarPassword,
  verificarPasswordFicticia
} from '../utils/seguridad.js';

const VENTANA_INTENTOS_MS = 15 * 60 * 1000;
const MAX_INTENTOS = 5;

const intentos = new Map();

export function reiniciarIntentosLogin() {
  intentos.clear();
}

function claveIntento(ip, usuario) {
  return `${ip || 'sin-ip'}::${usuario}`;
}

function revisarBloqueo(clave) {
  const registro = intentos.get(clave);
  if (!registro) return;

  const ahora = Date.now();

  if (registro.bloqueadoHasta && registro.bloqueadoHasta > ahora) {
    const minutos = Math.max(1, Math.ceil((registro.bloqueadoHasta - ahora) / 60000));
    throw new ErrorHttp(
      429,
      'DEMASIADOS_INTENTOS',
      `Demasiados intentos fallidos. Espera ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} antes de volver a intentarlo.`
    );
  }

  if (registro.bloqueadoHasta && registro.bloqueadoHasta <= ahora) {
    intentos.delete(clave);
    return;
  }

  if (ahora - registro.primeraFalla > VENTANA_INTENTOS_MS) {
    intentos.delete(clave);
  }
}

function registrarFallo(clave) {
  const ahora = Date.now();
  const registro = intentos.get(clave);

  if (!registro || ahora - registro.primeraFalla > VENTANA_INTENTOS_MS) {
    intentos.set(clave, { fallos: 1, primeraFalla: ahora, bloqueadoHasta: null });
    return;
  }

  registro.fallos += 1;

  if (registro.fallos >= MAX_INTENTOS) {
    registro.bloqueadoHasta = ahora + VENTANA_INTENTOS_MS;
  }
}

function limpiarIntentosAntiguos() {
  if (intentos.size < 200) return;
  const ahora = Date.now();

  for (const [clave, registro] of intentos) {
    const expirado =
      (registro.bloqueadoHasta && registro.bloqueadoHasta <= ahora) ||
      (!registro.bloqueadoHasta && ahora - registro.primeraFalla > VENTANA_INTENTOS_MS);
    if (expirado) intentos.delete(clave);
  }
}

export function iniciarSesion({ usuario, password, ip = null, userAgent = null }) {
  limpiarIntentosAntiguos();

  const usuarioLimpio =
    typeof usuario === 'string' ? usuario.trim().toLowerCase() : '';
  const passwordLimpia = typeof password === 'string' ? password : '';

  if (
    !usuarioLimpio ||
    !passwordLimpia ||
    usuarioLimpio.length > 30 ||
    passwordLimpia.length > 128
  ) {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Ingresa tu usuario y contraseña.');
  }

  const clave = claveIntento(ip, usuarioLimpio);
  revisarBloqueo(clave);

  const admin = buscarAdminPorUsuario(usuarioLimpio);

  if (!admin || !admin.activo) {
    verificarPasswordFicticia(passwordLimpia);
    registrarFallo(clave);
    throw new ErrorHttp(401, 'CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos.');
  }

  if (!verificarPassword(passwordLimpia, admin.password_hash)) {
    registrarFallo(clave);
    throw new ErrorHttp(401, 'CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos.');
  }

  intentos.delete(clave);

  const token = generarToken(32);
  const csrfToken = generarToken(24);
  const expiraEn = new Date(Date.now() + config.sesionHoras * 60 * 60 * 1000).toISOString();

  eliminarSesionesExpiradas(new Date().toISOString());

  const sesionId = crearSesion({
    administradorId: admin.id,
    tokenHash: hashToken(token),
    csrfToken,
    expiraEn,
    ip,
    userAgent
  });

  registrarUltimoAccesoAdmin(admin.id);
  registrarMovimiento({
    tipo: 'sesion_iniciada',
    descripcion: `Inicio de sesión de ${admin.usuario}.`,
    administradorId: admin.id,
    detalles: { ip }
  });

  return {
    token,
    csrfToken,
    expiraEn,
    sesionId,
    administrador: {
      id: admin.id,
      usuario: admin.usuario,
      nombre: admin.nombre
    }
  };
}

export function validarSesion(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null;

  const fila = buscarSesionPorTokenHash(hashToken(token));
  if (!fila) return null;

  if (!fila.administrador_activo) {
    eliminarSesion(fila.id);
    return null;
  }

  if (!Number.isFinite(Date.parse(fila.expira_en)) || Date.parse(fila.expira_en) <= Date.now()) {
    eliminarSesion(fila.id);
    return null;
  }

  actualizarUltimoAccesoSesion(fila.id);

  return {
    id: fila.id,
    csrfToken: fila.csrf_token,
    expiraEn: fila.expira_en,
    administrador: {
      id: fila.administrador_id,
      usuario: fila.usuario,
      nombre: fila.administrador_nombre
    }
  };
}

export function cerrarSesion(sesionId) {
  if (!Number.isInteger(sesionId) || sesionId < 1) return;
  eliminarSesion(sesionId);
}

export function csrfValido(esperado, recibido) {
  return compararSeguro(esperado, recibido);
}
