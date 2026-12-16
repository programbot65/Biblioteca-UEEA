import { obtenerDb } from '../database/conexion.js';
import {
  guardarConfiguracion,
  listarConfiguracionDetallada,
  obtenerConfiguracion
} from '../repositories/configuracion.repo.js';
import { registrarMovimiento } from '../repositories/historial.repo.js';
import { ErrorHttp } from '../utils/errores.js';
import { validarBooleano, validarEntero } from '../utils/validacion.js';

const DEFINICIONES = [
  {
    clave: 'max_libros_por_estudiante',
    campo: 'maxLibrosPorEstudiante',
    tipo: 'entero',
    min: 1,
    max: 20,
    porDefecto: 3
  },
  {
    clave: 'dias_prestamo',
    campo: 'diasPrestamo',
    tipo: 'entero',
    min: 1,
    max: 60,
    porDefecto: 7
  },
  {
    clave: 'renovacion_permitida',
    campo: 'renovacionPermitida',
    tipo: 'booleano',
    porDefecto: true
  },
  {
    clave: 'max_renovaciones',
    campo: 'maxRenovaciones',
    tipo: 'entero',
    min: 0,
    max: 10,
    porDefecto: 1
  },
  {
    clave: 'dias_renovacion',
    campo: 'diasRenovacion',
    tipo: 'entero',
    min: 1,
    max: 60,
    porDefecto: 7
  },
  {
    clave: 'bloquear_vencidos',
    campo: 'bloquearVencidos',
    tipo: 'booleano',
    porDefecto: true
  }
];

function leerNumero(valor, porDefecto) {
  const numero = Number.parseInt(valor ?? '', 10);
  return Number.isInteger(numero) ? numero : porDefecto;
}

function leerBooleano(valor, porDefecto) {
  if (valor === '1') return true;
  if (valor === '0') return false;
  return porDefecto;
}

/**
 * Reglas de préstamo en el formato que consume la página pública.
 * El contrato se mantiene idéntico al de la versión anterior.
 */
export function obtenerReglasPublicas() {
  const configuracion = obtenerConfiguracion();
  const reglas = {};

  for (const definicion of DEFINICIONES) {
    reglas[definicion.campo] =
      definicion.tipo === 'entero'
        ? leerNumero(configuracion[definicion.clave], definicion.porDefecto)
        : leerBooleano(configuracion[definicion.clave], definicion.porDefecto);
  }

  return reglas;
}

export function obtenerConfiguracionAdmin() {
  const filas = listarConfiguracionDetallada();
  const actualizadoEn = filas
    .map((fila) => fila.actualizado_en)
    .filter(Boolean)
    .sort()
    .at(-1);

  return {
    ...obtenerReglasPublicas(),
    actualizadoEn: actualizadoEn ?? null
  };
}

function leerValor(definicion, valor) {
  if (definicion.tipo === 'entero') {
    return validarEntero(valor, {
      campo: definicion.campo,
      min: definicion.min,
      max: definicion.max
    });
  }

  return validarBooleano(valor, { campo: definicion.campo });
}

/**
 * Actualiza total o parcialmente las reglas y deja constancia en el historial.
 */
export function actualizarConfiguracion(datos = {}, administradorId = null) {
  const actuales = obtenerReglasPublicas();
  const nuevos = { ...actuales };

  for (const definicion of DEFINICIONES) {
    if (datos[definicion.campo] === undefined) continue;
    nuevos[definicion.campo] = leerValor(definicion, datos[definicion.campo]);
  }

  const db = obtenerDb();
  const guardar = db.transaction(() => {
    for (const definicion of DEFINICIONES) {
      guardarConfiguracion(
        definicion.clave,
        definicion.tipo === 'booleano' ? (nuevos[definicion.campo] ? '1' : '0') : String(nuevos[definicion.campo])
      );
    }

    const cambios = DEFINICIONES.filter(
      (definicion) => actuales[definicion.campo] !== nuevos[definicion.campo]
    );

    if (cambios.length) {
      registrarMovimiento({
        tipo: 'configuracion_actualizada',
        descripcion: `Se actualizaron ${cambios.length} ${cambios.length === 1 ? 'regla' : 'reglas'} de préstamo.`,
        administradorId,
        detalles: {
          antes: Object.fromEntries(cambios.map((definicion) => [definicion.campo, actuales[definicion.campo]])),
          despues: Object.fromEntries(cambios.map((definicion) => [definicion.campo, nuevos[definicion.campo]]))
        }
      });
    }
  });

  guardar();

  return obtenerConfiguracionAdmin();
}

export function validarConfiguracion(datos = {}) {
  if (datos === null || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Los datos de configuración no son válidos.');
  }
}
