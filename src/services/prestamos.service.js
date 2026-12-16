import { obtenerDb } from '../database/conexion.js';
import {
  crearOActualizarAcceso,
  revocarAccesoPorPrestamoId
} from '../repositories/accesos.repo.js';
import {
  actualizarEstadoEjemplar,
  obtenerEjemplarDisponibleParaLibro
} from '../repositories/ejemplares.repo.js';
import {
  actualizarEstudiante,
  crearEstudiante,
  obtenerEstudiantePorCedula
} from '../repositories/estudiantes.repo.js';
import { registrarMovimiento } from '../repositories/historial.repo.js';
import { obtenerLibroParaPrestamo } from '../repositories/libros.repo.js';
import {
  actualizarRenovacion,
  buscarPrestamoPorCodigoYCedula,
  buscarPrestamoPorSolicitudId,
  contarPrestamosActivosPorEstudiante,
  contarPrestamosAdmin,
  contarPrestamosVencidosPorEstudiante,
  crearPrestamo as crearPrestamoRepo,
  existeCodigoPrestamo,
  listarPrestamosAdmin as listarPrestamosAdminRepo,
  marcarPrestamoDevuelto,
  obtenerDevolucionPorPrestamoId,
  obtenerPrestamoActivoPorEstudianteYLibro,
  obtenerPrestamoPorId,
  registrarDevolucion
} from '../repositories/prestamos.repo.js';
import {
  construirPaginacion,
  leerPaginacion,
  leerTextoConsulta
} from '../utils/consulta.js';
import { ErrorHttp } from '../utils/errores.js';
import { ahoraISO, diasEntre, fechaHoyISO, sumarDias } from '../utils/fechas.js';
import { generarCodigoPrestamo, generarToken, hashToken } from '../utils/seguridad.js';
import { normalizarTexto } from '../utils/texto.js';
import {
  validarCedula,
  validarCodigo,
  validarCurso,
  validarEntero,
  validarIdPositivo,
  validarNombrePropio,
  validarSolicitudId,
  validarTextoOpcional
} from '../utils/validacion.js';
import { obtenerReglasPublicas } from './configuracion.service.js';

const ESTADOS_FILTRO = new Set(['todos', 'activos', 'vigentes', 'vencidos', 'devueltos']);

function nombreCompletoEstudiante(fila) {
  return (
    [fila.estudiante_nombres || fila.nombres, fila.estudiante_apellidos || fila.apellidos]
      .filter(Boolean)
      .join(' ') ||
    fila.estudiante_nombre ||
    fila.nombre ||
    ''
  );
}

export function mapearPrestamo(fila, { hoy = fechaHoyISO(), incluirCedula = false } = {}) {
  const vencido = fila.estado === 'activo' && fila.fecha_limite < hoy;

  const estudiante = {
    id: fila.estudiante_id,
    nombres: fila.estudiante_nombres || fila.estudiante_nombre || '',
    apellidos: fila.estudiante_apellidos || '',
    nombreCompleto: nombreCompletoEstudiante(fila),
    curso: fila.estudiante_curso
  };

  if (incluirCedula) estudiante.cedula = fila.estudiante_cedula;

  return {
    id: fila.id,
    codigo: fila.codigo,
    estado: fila.estado,
    vencido,
    fechaPrestamo: fila.fecha_prestamo,
    fechaLimite: fila.fecha_limite,
    diasRestantes: diasEntre(hoy, fila.fecha_limite),
    renovaciones: fila.renovaciones,
    renovadoEn: fila.renovado_en,
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en,
    estudiante,
    libro: {
      id: fila.libro_id,
      codigo: fila.libro_codigo,
      titulo: fila.libro_titulo,
      autor: fila.libro_autor,
      activo: Boolean(fila.libro_activo),
      portada: `/api/libros/${fila.libro_id}/portada`,
      tieneDocumento: Boolean(fila.documento_ruta)
    },
    ejemplar: {
      codigo: fila.ejemplar_codigo
    },
    devolucion: fila.devolucion_fecha
      ? {
          fecha: fila.devolucion_fecha,
          observaciones: fila.devolucion_observaciones ?? null
        }
      : null
  };
}

function datosEstudianteLimpios(datos) {
  if (datos === null || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Los datos del préstamo no son válidos.');
  }
  return datos;
}

function leerDias(valor, maximo) {
  if (valor === undefined || valor === null || valor === '') return maximo;

  return validarEntero(valor, {
    campo: 'días de préstamo',
    min: 1,
    max: maximo
  });
}

function generarCodigoUnico(hoy) {
  for (let intento = 0; intento < 12; intento += 1) {
    const codigo = generarCodigoPrestamo(hoy);
    if (!existeCodigoPrestamo(codigo)) return codigo;
  }

  throw new ErrorHttp(500, 'ERROR_INTERNO', 'No se pudo generar el código del préstamo.');
}

function generarAccesoLectura(filaPrestamo, { administradorId = null, estudianteId = null } = {}) {
  if (!filaPrestamo.documento_ruta) {
    return { disponible: false, motivo: 'SIN_DOCUMENTO' };
  }

  const token = generarToken(32);
  crearOActualizarAcceso(filaPrestamo.id, hashToken(token));

  registrarMovimiento({
    tipo: 'lectura_habilitada',
    descripcion: `Acceso de lectura habilitado para el préstamo ${filaPrestamo.codigo}.`,
    administradorId,
    estudianteId,
    libroId: filaPrestamo.libro_id,
    prestamoId: filaPrestamo.id
  });

  return {
    disponible: true,
    token,
    url: `/pages/lector?prestamo=${filaPrestamo.id}#token=${token}`
  };
}

/**
 * Comprueba las reglas vigentes y registra el préstamo. Debe llamarse dentro
 * de una transacción para que el ejemplar y el préstamo se guarden juntos.
 */
function insertarPrestamoConReglas({
  estudiante,
  libro,
  dias,
  solicitudId = null,
  administradorId = null,
  origen = 'publico'
}) {
  const hoy = fechaHoyISO();
  const reglas = obtenerReglasPublicas();

  if (reglas.bloquearVencidos && contarPrestamosVencidosPorEstudiante(estudiante.id, hoy) > 0) {
    throw new ErrorHttp(
      409,
      'ESTUDIANTE_CON_VENCIDOS',
      'No puedes solicitar un nuevo préstamo mientras tengas préstamos vencidos sin devolver.'
    );
  }

  const duplicado = obtenerPrestamoActivoPorEstudianteYLibro(estudiante.id, libro.id);

  if (duplicado) {
    throw new ErrorHttp(
      409,
      'LIBRO_YA_PRESTADO',
      'Ya tienes un préstamo activo de este libro. Devuélvelo antes de volver a solicitarlo.'
    );
  }

  const activos = contarPrestamosActivosPorEstudiante(estudiante.id);

  if (activos >= reglas.maxLibrosPorEstudiante) {
    throw new ErrorHttp(
      409,
      'LIMITE_PRESTAMOS',
      `Ya alcanzaste el límite de ${reglas.maxLibrosPorEstudiante} ${reglas.maxLibrosPorEstudiante === 1 ? 'préstamo activo' : 'préstamos activos'} permitido por la biblioteca.`
    );
  }

  const ejemplar = obtenerEjemplarDisponibleParaLibro(libro.id);

  if (!ejemplar) {
    throw new ErrorHttp(
      409,
      'SIN_EJEMPLARES_DISPONIBLES',
      'No hay ejemplares disponibles de este libro en este momento.'
    );
  }

  const codigo = generarCodigoUnico(hoy);
  const fechaLimite = sumarDias(hoy, dias);

  const id = crearPrestamoRepo({
    codigo,
    solicitudId,
    estudianteId: estudiante.id,
    ejemplarId: ejemplar.id,
    fechaPrestamo: hoy,
    fechaLimite
  });

  actualizarEstadoEjemplar(ejemplar.id, 'prestado');

  const nombreEstudiante = [estudiante.nombres, estudiante.apellidos].filter(Boolean).join(' ') || estudiante.nombre;

  registrarMovimiento({
    tipo: 'prestamo_creado',
    descripcion: `Préstamo ${codigo} registrado para ${nombreEstudiante} — "${libro.titulo}".`,
    administradorId,
    estudianteId: estudiante.id,
    libroId: libro.id,
    ejemplarId: ejemplar.id,
    prestamoId: id,
    detalles: { dias, origen, ejemplar: ejemplar.codigo }
  });

  return id;
}

function obtenerLibroPrestable(libroId) {
  const libro = obtenerLibroParaPrestamo(libroId);

  if (!libro || !libro.activo) {
    throw new ErrorHttp(
      404,
      'LIBRO_NO_ENCONTRADO',
      'El libro solicitado no existe o no está disponible en el catálogo.'
    );
  }

  return libro;
}

/* ------------------------------------------------------------------ */
/* API pública                                                         */
/* ------------------------------------------------------------------ */

export function solicitarPrestamo(datosBrutos) {
  const datos = datosEstudianteLimpios(datosBrutos);
  const solicitudId = validarSolicitudId(datos.solicitudId);
  const cedula = validarCedula(datos.cedula);

  const existente = buscarPrestamoPorSolicitudId(solicitudId);

  if (existente) {
    if (existente.estudiante_cedula !== cedula) {
      throw new ErrorHttp(
        409,
        'SOLICITUD_CONFLICTIVA',
        'La solicitud ya fue utilizada con otra cédula.'
      );
    }

    return {
      datos: {
        repetido: true,
        prestamo: mapearPrestamo(existente),
        lectura: { disponible: false, motivo: 'SOLICITUD_REPETIDA' }
      }
    };
  }

  const nombres = validarNombrePropio(datos.nombres, { campo: 'nombres', min: 2, max: 60 });
  const apellidos = validarNombrePropio(datos.apellidos, { campo: 'apellidos', min: 2, max: 60 });
  const curso = validarCurso(datos.curso);
  const libroId = validarIdPositivo(datos.libroId, { campo: 'libro' });
  const reglas = obtenerReglasPublicas();
  const dias = leerDias(datos.dias, reglas.diasPrestamo);
  const libro = obtenerLibroPrestable(libroId);

  const db = obtenerDb();
  let idPrestamo = null;

  const registrar = db.transaction(() => {
    let estudiante = obtenerEstudiantePorCedula(cedula);
    const nombre = `${nombres} ${apellidos}`;

    if (estudiante) {
      const cambio =
        estudiante.nombres !== nombres ||
        (estudiante.apellidos ?? '') !== apellidos ||
        estudiante.curso !== curso;

      if (cambio) {
        actualizarEstudiante(estudiante.id, {
          cedula,
          nombres,
          apellidos,
          nombre,
          nombreNormalizado: normalizarTexto(nombre),
          curso,
          cursoNormalizado: normalizarTexto(curso)
        });
        estudiante = obtenerEstudiantePorCedula(cedula);
      }
    } else {
      const nuevoId = crearEstudiante({
        cedula,
        nombres,
        apellidos,
        nombre,
        nombreNormalizado: normalizarTexto(nombre),
        curso,
        cursoNormalizado: normalizarTexto(curso)
      });
      estudiante = {
        id: nuevoId,
        cedula,
        nombres,
        apellidos,
        nombre,
        curso
      };
    }

    idPrestamo = insertarPrestamoConReglas({
      estudiante,
      libro,
      dias,
      solicitudId,
      origen: 'publico'
    });
  });

  registrar();

  const fila = obtenerPrestamoPorId(idPrestamo);
  const lectura = generarAccesoLectura(fila, { estudianteId: fila.estudiante_id });

  return {
    datos: {
      repetido: false,
      prestamo: mapearPrestamo(fila),
      lectura
    }
  };
}

export function consultarPrestamo(consulta = {}) {
  if (consulta === null || typeof consulta !== 'object') {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Los datos de consulta no son válidos.');
  }

  const cedula = validarCedula(consulta.cedula);
  const codigo = validarCodigo(consulta.codigo, {
    campo: 'código de préstamo',
    min: 4,
    max: 40
  });

  const fila = buscarPrestamoPorCodigoYCedula(codigo, cedula);

  if (!fila) {
    throw new ErrorHttp(
      404,
      'PRESTAMO_NO_ENCONTRADO',
      'No encontramos un préstamo con esos datos. Verifica tu cédula y el código de préstamo.'
    );
  }

  const hoy = fechaHoyISO();
  let lectura;

  if (fila.estado === 'devuelto') {
    revocarAccesoPorPrestamoId(fila.id);
    lectura = { disponible: false, motivo: 'DEVUELTO' };
  } else if (fila.fecha_limite < hoy) {
    revocarAccesoPorPrestamoId(fila.id);
    lectura = { disponible: false, motivo: 'VENCIDO' };
  } else if (!fila.libro_activo) {
    lectura = { disponible: false, motivo: 'LIBRO_NO_DISPONIBLE' };
  } else if (!fila.documento_ruta) {
    lectura = { disponible: false, motivo: 'SIN_DOCUMENTO' };
  } else {
    lectura = generarAccesoLectura(fila, { estudianteId: fila.estudiante_id });
  }

  return {
    datos: {
      prestamo: mapearPrestamo(fila, { hoy }),
      lectura
    }
  };
}

function renovarInterno(fila, { administradorId = null } = {}) {
  if (fila.estado !== 'activo') {
    throw new ErrorHttp(409, 'PRESTAMO_NO_ACTIVO', 'Este préstamo ya fue devuelto.');
  }

  const hoy = fechaHoyISO();

  if (fila.fecha_limite < hoy) {
    revocarAccesoPorPrestamoId(fila.id);
    throw new ErrorHttp(
      409,
      'PRESTAMO_VENCIDO',
      'El préstamo está vencido y no puede renovarse. Acércate a la biblioteca para devolverlo.'
    );
  }

  const reglas = obtenerReglasPublicas();

  if (!reglas.renovacionPermitida) {
    throw new ErrorHttp(
      409,
      'RENOVACION_NO_PERMITIDA',
      'Las renovaciones no están habilitadas actualmente.'
    );
  }

  if (fila.renovaciones >= reglas.maxRenovaciones) {
    throw new ErrorHttp(
      409,
      'LIMITE_RENOVACIONES',
      `Este préstamo ya alcanzó el máximo de ${reglas.maxRenovaciones} ${reglas.maxRenovaciones === 1 ? 'renovación' : 'renovaciones'}.`
    );
  }

  const nuevaFechaLimite = sumarDias(fila.fecha_limite, reglas.diasRenovacion);
  const renovadoEn = ahoraISO();

  const db = obtenerDb();
  const renovar = db.transaction(() => {
    actualizarRenovacion(fila.id, {
      fechaLimite: nuevaFechaLimite,
      renovaciones: fila.renovaciones + 1,
      renovadoEn
    });

    registrarMovimiento({
      tipo: 'prestamo_renovado',
      descripcion: `Préstamo ${fila.codigo} renovado hasta el ${nuevaFechaLimite}.`,
      administradorId,
      estudianteId: fila.estudiante_id,
      libroId: fila.libro_id,
      prestamoId: fila.id,
      detalles: {
        fechaLimiteAnterior: fila.fecha_limite,
        fechaLimiteNueva: nuevaFechaLimite,
        renovaciones: fila.renovaciones + 1
      }
    });
  });

  renovar();

  return obtenerPrestamoPorId(fila.id);
}

export function renovarPrestamoPublico(datos = {}) {
  if (datos === null || typeof datos !== 'object') {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Los datos de la renovación no son válidos.');
  }

  const cedula = validarCedula(datos.cedula);
  const codigo = validarCodigo(datos.codigo, {
    campo: 'código de préstamo',
    min: 4,
    max: 40
  });

  const fila = buscarPrestamoPorCodigoYCedula(codigo, cedula);

  if (!fila) {
    throw new ErrorHttp(
      404,
      'PRESTAMO_NO_ENCONTRADO',
      'No encontramos un préstamo con esos datos. Verifica tu cédula y el código de préstamo.'
    );
  }

  const actualizado = renovarInterno(fila);
  return { datos: { prestamo: mapearPrestamo(actualizado) } };
}

/* ------------------------------------------------------------------ */
/* Panel administrativo                                                */
/* ------------------------------------------------------------------ */

function leerEstadoFiltro(valor) {
  const estado = typeof valor === 'string' && valor.trim() ? valor.trim() : 'todos';

  if (!ESTADOS_FILTRO.has(estado)) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      'El parámetro "estado" debe ser "todos", "activos", "vigentes", "vencidos" o "devueltos".'
    );
  }

  return estado;
}

export function listarPrestamosAdmin(consulta = {}) {
  const busqueda = normalizarTexto(leerTextoConsulta(consulta.q, 'q', 100));
  const estado = leerEstadoFiltro(consulta.estado);
  const { pagina, limite, offset } = leerPaginacion(consulta);
  const hoy = fechaHoyISO();
  const filtros = { estado, busqueda, hoy, limite, offset };
  const filas = listarPrestamosAdminRepo(filtros);
  const total = contarPrestamosAdmin(filtros);

  return {
    datos: filas.map((fila) => mapearPrestamo(fila, { hoy, incluirCedula: true })),
    paginacion: construirPaginacion({ pagina, limite, total })
  };
}

function validarIdPrestamo(valor) {
  return validarIdPositivo(valor, { campo: 'préstamo' });
}

export function obtenerPrestamoAdmin(idPrestamo) {
  const id = validarIdPrestamo(idPrestamo);
  const fila = obtenerPrestamoPorId(id);

  if (!fila) {
    throw new ErrorHttp(404, 'PRESTAMO_NO_ENCONTRADO', 'El préstamo solicitado no existe.');
  }

  const hoy = fechaHoyISO();
  const prestamo = mapearPrestamo(fila, { hoy, incluirCedula: true });

  return {
    ...prestamo,
    lecturaHabilitada: Boolean(
      fila.documento_ruta &&
        fila.libro_activo &&
        prestamo.estado === 'activo' &&
        !prestamo.vencido
    )
  };
}

export function crearPrestamoAdmin(datosBrutos, administradorId = null) {
  const datos = datosEstudianteLimpios(datosBrutos);
  const cedula = validarCedula(datos.cedula);
  const libroId = validarIdPositivo(datos.libroId, { campo: 'libro' });
  const reglas = obtenerReglasPublicas();
  const dias = leerDias(datos.dias, reglas.diasPrestamo);

  const estudiante = obtenerEstudiantePorCedula(cedula);

  if (!estudiante) {
    throw new ErrorHttp(
      404,
      'ESTUDIANTE_NO_ENCONTRADO',
      'No existe un estudiante registrado con esa cédula. Regístralo primero en la sección Estudiantes.'
    );
  }

  const libro = obtenerLibroPrestable(libroId);
  const db = obtenerDb();
  let idPrestamo = null;

  const registrar = db.transaction(() => {
    idPrestamo = insertarPrestamoConReglas({
      estudiante,
      libro,
      dias,
      solicitudId: null,
      administradorId,
      origen: 'admin'
    });
  });

  registrar();

  return {
    datos: {
      prestamo: mapearPrestamo(obtenerPrestamoPorId(idPrestamo), { incluirCedula: true })
    }
  };
}

export function renovarPrestamoAdmin(idPrestamo, administradorId = null) {
  const id = validarIdPrestamo(idPrestamo);
  const fila = obtenerPrestamoPorId(id);

  if (!fila) {
    throw new ErrorHttp(404, 'PRESTAMO_NO_ENCONTRADO', 'El préstamo solicitado no existe.');
  }

  const actualizado = renovarInterno(fila, { administradorId });

  return {
    datos: {
      prestamo: mapearPrestamo(actualizado, { incluirCedula: true })
    }
  };
}

export function devolverPrestamo(idPrestamo, datos = {}, administradorId = null) {
  const id = validarIdPrestamo(idPrestamo);
  const fila = obtenerPrestamoPorId(id);

  if (!fila) {
    throw new ErrorHttp(404, 'PRESTAMO_NO_ENCONTRADO', 'El préstamo solicitado no existe.');
  }

  if (fila.estado !== 'activo') {
    throw new ErrorHttp(409, 'PRESTAMO_NO_ACTIVO', 'Este préstamo ya fue devuelto.');
  }

  const observaciones = validarTextoOpcional(datos?.observaciones, {
    campo: 'observaciones',
    max: 500,
    multilinea: true
  });

  const hoy = fechaHoyISO();
  const vencido = fila.fecha_limite < hoy;
  const db = obtenerDb();

  const devolver = db.transaction(() => {
    marcarPrestamoDevuelto(id);
    actualizarEstadoEjemplar(fila.ejemplar_id, fila.libro_activo ? 'disponible' : 'baja');
    registrarDevolucion({
      prestamoId: id,
      fecha: hoy,
      observaciones,
      registradoPor: administradorId
    });
    revocarAccesoPorPrestamoId(id);

    registrarMovimiento({
      tipo: 'prestamo_devuelto',
      descripcion: `Devolución registrada del préstamo ${fila.codigo} — "${fila.libro_titulo}".`,
      administradorId,
      estudianteId: fila.estudiante_id,
      libroId: fila.libro_id,
      ejemplarId: fila.ejemplar_id,
      prestamoId: id,
      detalles: { vencido, observaciones }
    });
  });

  devolver();

  const actualizado = obtenerPrestamoPorId(id);
  const devolucion = obtenerDevolucionPorPrestamoId(id);

  return {
    datos: {
      prestamo: mapearPrestamo(actualizado, { incluirCedula: true }),
      devolucion: {
        fecha: devolucion.fecha,
        observaciones: devolucion.observaciones,
        registradoPor: devolucion.registrado_por_usuario ?? null,
        creadoEn: devolucion.creado_en
      }
    }
  };
}
