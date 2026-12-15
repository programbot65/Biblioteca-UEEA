/**
 * Normaliza texto para búsquedas: minúsculas, sin tildes y con espacios simples.
 * Ejemplo: "  José   NÚÑEZ " -> "jose nunez"
 */
export function normalizarTexto(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Escapa los comodines de SQLite LIKE para que se busquen como texto literal.
 * Se usa junto con ESCAPE '\' en las consultas.
 */
export function escaparLike(valor) {
  return String(valor ?? '').replace(/[\\%_]/g, (caracter) => `\\${caracter}`);
}
