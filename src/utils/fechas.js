import { config } from '../config.js';

const formateadores = new Map();

function obtenerFormateador() {
  const zona = config.zonaHoraria;
  if (!formateadores.has(zona)) {
    formateadores.set(
      zona,
      new Intl.DateTimeFormat('en-CA', {
        timeZone: zona,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      })
    );
  }
  return formateadores.get(zona);
}

/**
 * Devuelve la fecha civil actual (YYYY-MM-DD) en la zona horaria configurada.
 */
export function fechaHoyISO(fecha = new Date()) {
  const partes = obtenerFormateador().formatToParts(fecha);
  const anio = partes.find((parte) => parte.type === 'year')?.value;
  const mes = partes.find((parte) => parte.type === 'month')?.value;
  const dia = partes.find((parte) => parte.type === 'day')?.value;
  return `${anio}-${mes}-${dia}`;
}

/**
 * Suma días a una fecha YYYY-MM-DD sin depender de la zona horaria del servidor.
 */
export function sumarDias(fechaISO, dias) {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaISO);
  if (!coincidencia) throw new Error('Fecha ISO inválida.');

  const fecha = new Date(
    Date.UTC(Number(coincidencia[1]), Number(coincidencia[2]) - 1, Number(coincidencia[3]) + dias, 12)
  );

  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getUTCDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

export function esFechaISO(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [anio, mes, dia] = valor.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

export function ahoraISO() {
  return new Date().toISOString();
}

/**
 * Diferencia en días entre dos fechas civiles YYYY-MM-DD.
 * Positivo si la segunda fecha es posterior.
 */
export function diasEntre(desdeISO, hastaISO) {
  const desde = Date.parse(`${desdeISO}T12:00:00Z`);
  const hasta = Date.parse(`${hastaISO}T12:00:00Z`);

  if (!Number.isFinite(desde) || !Number.isFinite(hasta)) return 0;

  return Math.round((hasta - desde) / 86400000);
}
