import {
  TIPOS_HISTORIAL,
  contarHistorial,
  listarHistorial
} from '../repositories/historial.repo.js';
import {
  construirPaginacion,
  leerPaginacion,
  leerTextoConsulta
} from '../utils/consulta.js';
import { ErrorHttp } from '../utils/errores.js';
import { normalizarTexto } from '../utils/texto.js';

export { TIPOS_HISTORIAL };

function leerDetalles(texto) {
  if (!texto) return null;

  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

export function obtenerHistorial(consulta = {}) {
  const tipo = leerTextoConsulta(consulta.tipo, 'tipo', 60);

  if (tipo && !TIPOS_HISTORIAL.includes(tipo)) {
    throw new ErrorHttp(400, 'PARAMETRO_INVALIDO', 'El parámetro "tipo" no es válido.');
  }

  const busqueda = normalizarTexto(leerTextoConsulta(consulta.q, 'q', 100));
  const { pagina, limite, offset } = leerPaginacion(consulta, {
    limitePorDefecto: 15,
    limiteMaximo: 50
  });

  const filas = listarHistorial({ tipo, busqueda, limite, offset });
  const total = contarHistorial({ tipo, busqueda });

  return {
    datos: filas.map((fila) => ({
      id: fila.id,
      tipo: fila.tipo,
      descripcion: fila.descripcion,
      detalles: leerDetalles(fila.detalles),
      administrador: fila.administrador_id
        ? {
            id: fila.administrador_id,
            usuario: fila.administrador_usuario,
            nombre: fila.administrador_nombre
          }
        : null,
      estudianteId: fila.estudiante_id,
      libroId: fila.libro_id,
      ejemplarId: fila.ejemplar_id,
      prestamoId: fila.prestamo_id,
      creadoEn: fila.creado_en
    })),
    paginacion: construirPaginacion({ pagina, limite, total }),
    tipos: TIPOS_HISTORIAL
  };
}
