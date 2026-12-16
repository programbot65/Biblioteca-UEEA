import { NOMBRE_COOKIE_SESION } from '../config.js';
import { csrfValido, validarSesion } from '../services/auth.service.js';
import { ErrorHttp } from '../utils/errores.js';

const METODOS_MUTANTES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Exige una sesión administrativa válida (cookie HttpOnly con token aleatorio).
 */
export function requerirSesion(req, res, next) {
  const token = req.cookies?.[NOMBRE_COOKIE_SESION];
  const sesion = validarSesion(token);

  if (!sesion) {
    return next(
      new ErrorHttp(401, 'NO_AUTENTICADO', 'Inicia sesión para continuar.')
    );
  }

  req.sesionAdmin = sesion;
  return next();
}

/**
 * Verifica el token CSRF de la sesión en todas las operaciones que modifican datos.
 */
export function verificarCsrf(req, res, next) {
  if (!METODOS_MUTANTES.has(req.method)) return next();

  const recibido = req.get('x-csrf-token');

  if (!req.sesionAdmin || !csrfValido(req.sesionAdmin.csrfToken, recibido)) {
    return next(
      new ErrorHttp(
        403,
        'CSRF_INVALIDO',
        'La solicitud no incluye un token de seguridad válido. Recarga la página e inténtalo nuevamente.'
      )
    );
  }

  return next();
}

/**
 * Rechaza peticiones mutantes con Origin o Sec-Fetch-Site de otro sitio.
 * Las herramientas sin cabeceras de navegador (por ejemplo curl) siguen sujetas
 * a la cookie de sesión y al token CSRF.
 */
export function validarOrigen(req, res, next) {
  if (!METODOS_MUTANTES.has(req.method)) return next();

  const origen = req.get('origin');

  if (origen) {
    let origenNormalizado = null;

    try {
      origenNormalizado = new URL(origen).origin;
    } catch {
      origenNormalizado = null;
    }

    const esperado = `${req.protocol}://${req.get('host')}`;

    if (!origenNormalizado || origenNormalizado !== esperado) {
      return next(
        new ErrorHttp(403, 'ORIGEN_INVALIDO', 'La solicitud proviene de un origen no permitido.')
      );
    }
  }

  const sitio = req.get('sec-fetch-site');

  if (sitio && sitio !== 'same-origin' && sitio !== 'none') {
    return next(
      new ErrorHttp(403, 'ORIGEN_INVALIDO', 'La solicitud proviene de un origen no permitido.')
    );
  }

  return next();
}
