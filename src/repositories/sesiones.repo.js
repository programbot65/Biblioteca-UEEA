import { obtenerDb } from '../database/conexion.js';

export function crearSesion({
  administradorId,
  tokenHash,
  csrfToken,
  expiraEn,
  ip = null,
  userAgent = null
}) {
  const resultado = obtenerDb()
    .prepare(`
      INSERT INTO sesiones_admin (
        administrador_id, token_hash, csrf_token, expira_en, ultimo_acceso, ip, user_agent
      ) VALUES (?, ?, ?, ?, datetime('now'), ?, ?)
    `)
    .run(administradorId, tokenHash, csrfToken, expiraEn, ip, userAgent);

  return Number(resultado.lastInsertRowid);
}

export function buscarSesionPorTokenHash(tokenHash) {
  return obtenerDb()
    .prepare(`
      SELECT
        s.id,
        s.administrador_id,
        s.csrf_token,
        s.creado_en,
        s.expira_en,
        s.ultimo_acceso,
        a.usuario,
        a.nombre AS administrador_nombre,
        a.activo AS administrador_activo
      FROM sesiones_admin s
      JOIN administradores a ON a.id = s.administrador_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash);
}

export function actualizarUltimoAccesoSesion(id) {
  obtenerDb()
    .prepare("UPDATE sesiones_admin SET ultimo_acceso = datetime('now') WHERE id = ?")
    .run(id);
}

export function eliminarSesion(id) {
  obtenerDb().prepare('DELETE FROM sesiones_admin WHERE id = ?').run(id);
}

export function eliminarSesionesExpiradas(ahoraISO) {
  obtenerDb().prepare('DELETE FROM sesiones_admin WHERE expira_en <= ?').run(ahoraISO);
}

export function eliminarSesionesDeAdmin(administradorId) {
  obtenerDb()
    .prepare('DELETE FROM sesiones_admin WHERE administrador_id = ?')
    .run(administradorId);
}
