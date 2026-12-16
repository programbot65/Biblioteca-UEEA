import { ErrorHttp } from './errores.js';

export const CURSOS = Object.freeze([
  '8.º de Educación General Básica',
  '9.º de Educación General Básica',
  '10.º de Educación General Básica',
  '1.º de Bachillerato',
  '2.º de Bachillerato',
  '3.º de Bachillerato'
]);

const CURSOS_NORMALIZADOS = new Map(
  CURSOS.map((curso) => [normalizarCurso(curso), curso])
);

function normalizarCurso(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[º°]/g, '.')
    .replace(/\.+/g, '.')
    .replace(/\s+/g, ' ')
    .replace(/\s*\.\s*/g, '.')
    .trim();
}

export function limpiarTexto(valor) {
  if (typeof valor !== 'string') return '';
  return valor.replace(/\s+/g, ' ').trim();
}

export function limpiarTextoMultilinea(valor) {
  if (typeof valor !== 'string') return '';
  return valor.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function validarTextoRequerido(valor, { campo, min = 1, max = 200, multilinea = false }) {
  if (typeof valor !== 'string') {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', `El campo "${campo}" es obligatorio.`);
  }

  const limpio = multilinea ? limpiarTextoMultilinea(valor) : limpiarTexto(valor);

  if (limpio.length < min) {
    throw new ErrorHttp(
      400,
      'DATOS_INVALIDOS',
      `El campo "${campo}" debe tener al menos ${min} ${min === 1 ? 'carácter' : 'caracteres'}.`
    );
  }

  if (limpio.length > max) {
    throw new ErrorHttp(
      400,
      'DATOS_INVALIDOS',
      `El campo "${campo}" no puede superar ${max} caracteres.`
    );
  }

  return limpio;
}

export function validarTextoOpcional(valor, { campo, max = 300, multilinea = false }) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string') {
    throw new ErrorHttp(400, 'DATOS_INVALIDOS', `El campo "${campo}" no es válido.`);
  }

  const limpio = multilinea ? limpiarTextoMultilinea(valor) : limpiarTexto(valor);
  if (!limpio) return null;

  if (limpio.length > max) {
    throw new ErrorHttp(
      400,
      'DATOS_INVALIDOS',
      `El campo "${campo}" no puede superar ${max} caracteres.`
    );
  }

  return limpio;
}

export function validarEntero(valor, { campo, min, max, porDefecto, permitirVacio = false }) {
  if ((valor === undefined || valor === null || valor === '') && permitirVacio) {
    return porDefecto;
  }

  let numero;

  if (typeof valor === 'number') {
    numero = valor;
  } else if (typeof valor === 'string' && /^-?\d+$/.test(valor.trim())) {
    numero = Number(valor.trim());
  } else {
    throw new ErrorHttp(
      400,
      'DATOS_INVALIDOS',
      `El campo "${campo}" debe ser un número entero.`
    );
  }

  if (!Number.isSafeInteger(numero) || numero < min || numero > max) {
    throw new ErrorHttp(
      400,
      'DATOS_INVALIDOS',
      `El campo "${campo}" debe estar entre ${min} y ${max}.`
    );
  }

  return numero;
}

export function validarBooleano(valor, { campo }) {
  if (valor === true || valor === 1 || valor === '1' || valor === 'true') return true;
  if (valor === false || valor === 0 || valor === '0' || valor === 'false') return false;
  throw new ErrorHttp(400, 'DATOS_INVALIDOS', `El campo "${campo}" debe ser verdadero o falso.`);
}

export function validarIdPositivo(valor, { campo = 'id', codigo = 'ID_INVALIDO' } = {}) {
  let numero;

  if (typeof valor === 'number') {
    numero = valor;
  } else if (typeof valor === 'string' && /^\d+$/.test(valor)) {
    numero = Number(valor);
  } else {
    throw new ErrorHttp(400, codigo, `El identificador de "${campo}" no es válido.`);
  }

  if (!Number.isSafeInteger(numero) || numero < 1) {
    throw new ErrorHttp(400, codigo, `El identificador de "${campo}" no es válido.`);
  }

  return numero;
}

/**
 * Algoritmo oficial de validación de cédula ecuatoriana (10 dígitos).
 */
export function esCedulaEcuatorianaValida(valor) {
  if (typeof valor !== 'string' || !/^\d{10}$/.test(valor)) return false;

  const provincia = Number(valor.slice(0, 2));
  if (!((provincia >= 1 && provincia <= 24) || provincia === 30)) return false;

  const tercerDigito = Number(valor[2]);
  if (tercerDigito < 0 || tercerDigito > 5) return false;

  const coeficientes = [2, 1, 2, 1, 2, 1, 2, 1, 2];
  let suma = 0;

  for (let indice = 0; indice < 9; indice += 1) {
    let producto = Number(valor[indice]) * coeficientes[indice];
    if (producto >= 10) producto -= 9;
    suma += producto;
  }

  const residuo = suma % 10;
  const verificador = residuo === 0 ? 0 : 10 - residuo;

  return verificador === Number(valor[9]);
}

export function normalizarCedula(valor) {
  if (typeof valor !== 'string' && typeof valor !== 'number') return '';
  return String(valor).replace(/[\s.-]/g, '');
}

export function validarCedula(valor) {
  const cedula = normalizarCedula(valor);

  if (!/^\d{10}$/.test(cedula) || !esCedulaEcuatorianaValida(cedula)) {
    throw new ErrorHttp(
      400,
      'CEDULA_INVALIDA',
      'Ingresa una cédula ecuatoriana válida de 10 dígitos.'
    );
  }

  return cedula;
}

const REGEX_NOMBRE = /^[\p{L}][\p{L}\s'.-]*$/u;

export function validarNombrePropio(valor, { campo, min = 2, max = 60 }) {
  const limpio = validarTextoRequerido(valor, { campo, min, max });

  if (!REGEX_NOMBRE.test(limpio)) {
    throw new ErrorHttp(
      400,
      'DATOS_INVALIDOS',
      `El campo "${campo}" solo puede contener letras y espacios.`
    );
  }

  return limpio;
}

export function validarCurso(valor) {
  const limpio = limpiarTexto(valor);
  const curso = CURSOS_NORMALIZADOS.get(normalizarCurso(limpio));

  if (!curso) {
    throw new ErrorHttp(
      400,
      'CURSO_INVALIDO',
      'Selecciona un curso válido de Educación General Básica o Bachillerato.'
    );
  }

  return curso;
}

export function validarCodigo(valor, { campo = 'código', min = 2, max = 40 } = {}) {
  const limpio = validarTextoRequerido(valor, { campo, min, max });

  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(limpio)) {
    throw new ErrorHttp(
      400,
      'DATOS_INVALIDOS',
      `El campo "${campo}" solo puede usar letras, números, puntos, guiones y guion bajo, sin espacios.`
    );
  }

  return limpio;
}

export function validarUsuarioAdmin(valor) {
  const limpio = validarTextoRequerido(valor, { campo: 'usuario', min: 3, max: 30 });

  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(limpio)) {
    throw new ErrorHttp(
      400,
      'DATOS_INVALIDOS',
      'El usuario debe tener entre 3 y 30 caracteres: letras, números, punto, guion o guion bajo.'
    );
  }

  return limpio.toLowerCase();
}

export function validarPasswordAdmin(password) {
  if (typeof password !== 'string') {
    throw new ErrorHttp(400, 'PASSWORD_INVALIDA', 'La contraseña es obligatoria.');
  }

  if (password.length < 10 || password.length > 128) {
    throw new ErrorHttp(
      400,
      'PASSWORD_INVALIDA',
      'La contraseña debe tener entre 10 y 128 caracteres.'
    );
  }

  if (!/\p{L}/u.test(password) || !/\d/.test(password)) {
    throw new ErrorHttp(
      400,
      'PASSWORD_INVALIDA',
      'La contraseña debe incluir al menos una letra y un número.'
    );
  }

  return password;
}

export function validarSolicitudId(valor) {
  if (typeof valor !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(valor.trim())) {
    throw new ErrorHttp(
      400,
      'SOLICITUD_INVALIDA',
      'El identificador de la solicitud no es válido.'
    );
  }

  return valor.trim();
}
