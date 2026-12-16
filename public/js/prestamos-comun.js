/**
 * Utilidades compartidas por las páginas públicas de solicitud y consulta de
 * préstamos. Todo el contenido dinámico se construye con nodos de texto.
 */
import { crearElemento, formatearNumero, pluralizar } from './comun.js';

const formatoFecha = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC'
});

export const MENSAJES_LECTURA = Object.freeze({
  SIN_DOCUMENTO:
    'Este título no tiene una edición digital disponible. Puedes leer el ejemplar físico con tu código de préstamo.',
  DEVUELTO:
    'Este préstamo ya fue devuelto, por lo que el acceso a la lectura digital quedó cerrado.',
  VENCIDO:
    'Este préstamo está vencido. El acceso a la lectura digital quedó bloqueado; devuelve el ejemplar en la biblioteca para regularizar tu situación.',
  LIBRO_NO_DISPONIBLE:
    'El libro no está disponible para lectura digital en este momento.',
  SOLICITUD_REPETIDA:
    'Esta solicitud ya estaba registrada. Para obtener un enlace de lectura nuevo, consulta tu préstamo con tu cédula y tu código.'
});

export function formatearFecha(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';

  const [anio, mes, dia] = iso.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  if (Number.isNaN(fecha.getTime())) return '—';
  return formatoFecha.format(fecha);
}

/**
 * Identificador idempotente de solicitud (UUID v4). Usa crypto.randomUUID
 * cuando el contexto es seguro y un respaldo con getRandomValues en HTTP local.
 */
export function generarSolicitudId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);

  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let indice = 0; indice < bytes.length; indice += 1) {
      bytes[indice] = Math.floor(Math.random() * 256);
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function estadoPrestamo(prestamo) {
  if (prestamo.estado === 'devuelto') {
    return { clave: 'devuelto', texto: 'Devuelto', clase: 'chip--devuelto' };
  }

  if (prestamo.vencido || Number(prestamo.diasRestantes) < 0) {
    return { clave: 'vencido', texto: 'Vencido', clase: 'chip--vencido' };
  }

  return { clave: 'vigente', texto: 'Vigente', clase: 'chip--vigente' };
}

export function textoDiasRestantes(prestamo) {
  if (prestamo.estado !== 'activo') return 'Préstamo finalizado';

  const dias = Number(prestamo.diasRestantes);

  if (!Number.isFinite(dias)) return '—';
  if (dias > 1) return `Te quedan ${formatearNumero(dias)} días`;
  if (dias === 1) return 'Te queda 1 día';
  if (dias === 0) return 'Vence hoy';
  const vencidos = Math.abs(dias);
  return `Venció hace ${formatearNumero(vencidos)} ${pluralizar(vencidos, 'día', 'días')}`;
}

export function mensajeLectura(motivo) {
  return (
    MENSAJES_LECTURA[motivo] ??
    'La lectura digital no está disponible para este préstamo en este momento.'
  );
}

export function crearRegla(titulo, detalle) {
  const regla = crearElemento('div', 'regla');
  const marca = crearElemento('span', 'regla__marca');
  marca.setAttribute('aria-hidden', 'true');

  const contenido = crearElemento('div');
  contenido.append(
    crearElemento('strong', '', titulo),
    crearElemento('span', '', detalle)
  );

  regla.append(marca, contenido);
  return regla;
}

export function crearListaReglas(reglas = {}) {
  const maxLibros = Number(reglas.maxLibrosPorEstudiante) || 0;
  const diasPrestamo = Number(reglas.diasPrestamo) || 0;
  const maxRenovaciones = Number(reglas.maxRenovaciones) || 0;
  const diasRenovacion = Number(reglas.diasRenovacion) || 0;

  const elementos = [
    crearRegla(
      `Hasta ${formatearNumero(maxLibros)} ${pluralizar(maxLibros, 'título', 'títulos')} a la vez`,
      'Cada estudiante puede tener ese número de préstamos activos al mismo tiempo.'
    ),
    crearRegla(
      `${formatearNumero(diasPrestamo)} ${pluralizar(diasPrestamo, 'día', 'días')} para leer`,
      'Es el plazo de cada préstamo contado desde la fecha de entrega.'
    )
  ];

  if (reglas.renovacionPermitida && maxRenovaciones > 0) {
    elementos.push(
      crearRegla(
        `${formatearNumero(maxRenovaciones)} ${pluralizar(maxRenovaciones, 'renovación', 'renovaciones')} de ${formatearNumero(diasRenovacion)} ${pluralizar(diasRenovacion, 'día', 'días')}`,
        'Puedes extender el plazo desde la consulta de tu préstamo antes de la fecha límite.'
      )
    );
  } else {
    elementos.push(
      crearRegla(
        'Sin renovaciones',
        'Cada préstamo debe devolverse en la fecha indicada por la biblioteca.'
      )
    );
  }

  if (reglas.bloquearVencidos) {
    elementos.push(
      crearRegla(
        'Devoluciones al día',
        'Un préstamo vencido impide solicitar nuevos títulos hasta regularizarlo.'
      )
    );
  } else {
    elementos.push(
      crearRegla(
        'Sin bloqueo por vencidos',
        'Puedes solicitar nuevos préstamos aunque tengas títulos pendientes.'
      )
    );
  }

  return elementos;
}
