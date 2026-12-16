import { obtenerDb } from '../database/conexion.js';

export function buscarAdminPorUsuario(usuario) {
  return obtenerDb()
    .prepare(`
      SELECT id, usuario, nombre, password_hash, activo, ultimo_acceso, creado_en, actualizado_en
      FROM administradores
      WHERE usuario = ? COLLATE NOCASE
    `)
    .get(usuario);
}

export function buscarAdminPorId(id) {
  return obtenerDb()
    .prepare(`
      SELECT id, usuario, nombre, activo, ultimo_acceso, creado_en, actualizado_en
      FROM administradores
      WHERE id = ?
    `)
    .get(id);
}

export function crearAdmin({ usuario, nombre, passwordHash }) {
  const resultado = obtenerDb()
    .prepare(`
      INSERT INTO administradores (usuario, nombre, password_hash, activo)
      VALUES (?, ?, ?, 1)
    `)
    .run(usuario, nombre ?? null, passwordHash);

  return Number(resultado.lastInsertRowid);
}

export function actualizarPasswordHash(id, passwordHash) {
  obtenerDb()
    .prepare(`
      UPDATE administradores
         SET password_hash = ?, activo = 1, actualizado_en = datetime('now')
       WHERE id = ?
    `)
    .run(passwordHash, id);
}

export function registrarUltimoAccesoAdmin(id) {
  obtenerDb()
    .prepare("UPDATE administradores SET ultimo_acceso = datetime('now') WHERE id = ?")
    .run(id);
}

export function contarAdmins() {
  return obtenerDb().prepare('SELECT COUNT(*) AS total FROM administradores').get().total;
}
