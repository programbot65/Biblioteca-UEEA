import { config, NOMBRE_COOKIE_SESION } from '../config.js';
import { cerrarSesion, iniciarSesion } from '../services/auth.service.js';

function opcionesCookie(req) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.cookieSegura || req.secure,
    path: '/'
  };
}

export function login(req, res) {
  const { usuario, password } = req.body ?? {};
  const resultado = iniciarSesion({
    usuario,
    password,
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null
  });

  res.cookie(NOMBRE_COOKIE_SESION, resultado.token, {
    ...opcionesCookie(req),
    maxAge: config.sesionHoras * 60 * 60 * 1000
  });

  res.json({
    datos: {
      administrador: resultado.administrador,
      csrfToken: resultado.csrfToken,
      expiraEn: resultado.expiraEn
    }
  });
}

export function logout(req, res) {
  cerrarSesion(req.sesionAdmin.id);
  res.clearCookie(NOMBRE_COOKIE_SESION, opcionesCookie(req));
  res.json({ datos: { cerrado: true } });
}

export function sesion(req, res) {
  res.json({
    datos: {
      administrador: req.sesionAdmin.administrador,
      csrfToken: req.sesionAdmin.csrfToken,
      expiraEn: req.sesionAdmin.expiraEn
    }
  });
}
