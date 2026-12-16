import {
  actualizarEstudiante as actualizarEstudianteRepo,
  contarEstudiantes,
  crearEstudiante as crearEstudianteRepo,
  eliminarEstudiante as eliminarEstudianteRepo,
  estudianteTienePrestamos,
  existeCedula,
  listarEstudiantes as listarEstudiantesRepo,
  obtenerEstudiantePorId
} from '../repositories/estudiantes.repo.js';
import { listarPrestamosActivosDeEstudiante } from '../repositories/prestamos.repo.js';
import { registrarMovimiento } from '../repositories/historial.repo.js';
import {
  construirPaginacion,
  leerPaginacion,
  leerTextoConsulta
} from '../utils/consulta.js';
import { ErrorHttp } from '../utils/errores.js';
import { fechaHoyISO } from '../utils/fechas.js';
import { normalizarTexto } from '../utils/texto.js';
import {
  validarCedula,
  validarCurso,
  validarIdPositivo,
  validarNombrePropio
} from '../utils/validacion.js';

function mapearEstudiante(fila) {
  const nombres = fila.nombres || fila.nombre || '';
  const apellidos = fila.apellidos || '';

  return {
    id: fila.id,
    cedula: fila.cedula,
    nombres,
    apellidos,
    nombreCompleto: [nombres, apellidos].filter(Boolean).join(' ') || fila.nombre,
    curso: fila.curso,
    prestamosActivos: fila.prestamos_activos ?? 0,
    prestamosVencidos: fila.prestamos_vencidos ?? 0,
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en
  };
}

function validarIdEstudiante(valor) {
  return validarIdPositivo(valor, { campo: 'estudiante' });
}

function buscarEstudiante(id) {
  const fila = obtenerEstudiantePorId(id);

  if (!fila) {
    throw new ErrorHttp(404, 'ESTUDIANTE_NO_ENCONTRADO', 'El estudiante solicitado no existe.');
  }

  return fila;
}

function leerDatosEstudiante(datos = {}) {
  if (datos === null || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', 'Los datos del estudiante no son válidos.');
  }

  const cedula = validarCedula(datos.cedula);
  const nombres = validarNombrePropio(datos.nombres, { campo: 'nombres', min: 2, max: 60 });
  const apellidos = validarNombrePropio(datos.apellidos, { campo: 'apellidos', min: 2, max: 60 });
  const curso = validarCurso(datos.curso);
  const nombre = `${nombres} ${apellidos}`;

  return {
    cedula,
    nombres,
    apellidos,
    nombre,
    nombreNormalizado: normalizarTexto(nombre),
    curso,
    cursoNormalizado: normalizarTexto(curso)
  };
}

export function listarEstudiantes(consulta = {}) {
  const busqueda = normalizarTexto(leerTextoConsulta(consulta.q, 'q', 100));
  const cursoTexto = leerTextoConsulta(consulta.curso, 'curso', 80);
  const curso = cursoTexto ? validarCurso(cursoTexto) : null;
  const { pagina, limite, offset } = leerPaginacion(consulta);
  const filtros = {
    busqueda,
    cursoNormalizado: curso ? normalizarTexto(curso) : null,
    hoy: fechaHoyISO(),
    limite,
    offset
  };
  const filas = listarEstudiantesRepo(filtros);
  const total = contarEstudiantes(filtros);

  return {
    datos: filas.map(mapearEstudiante),
    paginacion: construirPaginacion({ pagina, limite, total })
  };
}

export function obtenerEstudiante(idEstudiante) {
  const id = validarIdEstudiante(idEstudiante);
  const fila = buscarEstudiante(id);
  const hoy = fechaHoyISO();

  const prestamosActivos = listarPrestamosActivosDeEstudiante(id).map((prestamo) => ({
    id: prestamo.id,
    codigo: prestamo.codigo,
    libro: {
      id: prestamo.libro_id,
      codigo: prestamo.libro_codigo,
      titulo: prestamo.libro_titulo
    },
    ejemplar: { codigo: prestamo.ejemplar_codigo },
    fechaPrestamo: prestamo.fecha_prestamo,
    fechaLimite: prestamo.fecha_limite,
    renovaciones: prestamo.renovaciones,
    vencido: prestamo.fecha_limite < hoy
  }));

  return {
    ...mapearEstudiante(fila),
    prestamosActivosLista: prestamosActivos
  };
}

export function crearEstudiante(datos, administradorId = null) {
  const estudiante = leerDatosEstudiante(datos);

  if (existeCedula(estudiante.cedula)) {
    throw new ErrorHttp(
      409,
      'ESTUDIANTE_DUPLICADO',
      'Ya existe un estudiante registrado con esa cédula.'
    );
  }

  const id = crearEstudianteRepo(estudiante);

  registrarMovimiento({
    tipo: 'estudiante_creado',
    descripcion: `Estudiante ${estudiante.nombre} registrado.`,
    administradorId,
    estudianteId: id
  });

  return obtenerEstudiante(id);
}

export function actualizarEstudiante(idEstudiante, datos, administradorId = null) {
  const id = validarIdEstudiante(idEstudiante);
  const actual = buscarEstudiante(id);
  const estudiante = leerDatosEstudiante(datos);

  if (existeCedula(estudiante.cedula, id)) {
    throw new ErrorHttp(
      409,
      'ESTUDIANTE_DUPLICADO',
      'Ya existe otro estudiante registrado con esa cédula.'
    );
  }

  actualizarEstudianteRepo(id, estudiante);

  registrarMovimiento({
    tipo: 'estudiante_actualizado',
    descripcion: `Estudiante ${estudiante.nombre} actualizado.`,
    administradorId,
    estudianteId: id,
    detalles: { cedulaAnterior: actual.cedula }
  });

  return obtenerEstudiante(id);
}

export function eliminarEstudiante(idEstudiante, administradorId = null) {
  const id = validarIdEstudiante(idEstudiante);
  const actual = buscarEstudiante(id);

  if (estudianteTienePrestamos(id)) {
    throw new ErrorHttp(
      409,
      'ESTUDIANTE_CON_PRESTAMOS',
      'No se puede eliminar un estudiante con préstamos registrados.'
    );
  }

  eliminarEstudianteRepo(id);

  registrarMovimiento({
    tipo: 'estudiante_eliminado',
    descripcion: `Estudiante ${actual.nombre} eliminado.`,
    administradorId,
    detalles: { cedula: actual.cedula }
  });

  return { id };
}
