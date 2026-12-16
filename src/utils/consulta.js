import { ErrorHttp } from './errores.js';

export function leerTextoConsulta(valor, nombre, maximo) {
  if (valor === undefined) return '';
  if (typeof valor !== 'string') {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      `El parámetro "${nombre}" debe enviarse una sola vez.`
    );
  }

  const limpio = valor.trim();

  if (limpio.length > maximo) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      `El parámetro "${nombre}" no puede superar ${maximo} caracteres.`
    );
  }

  return limpio;
}

export function leerEnteroConsulta(valor, nombre, { porDefecto, minimo, maximo }) {
  if (valor === undefined || valor === '') return porDefecto;

  if (typeof valor !== 'string' || !/^\d+$/.test(valor)) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      `El parámetro "${nombre}" debe ser un número entero.`
    );
  }

  const numero = Number(valor);

  if (!Number.isSafeInteger(numero) || numero < minimo || numero > maximo) {
    throw new ErrorHttp(
      400,
      'PARAMETRO_INVALIDO',
      `El parámetro "${nombre}" debe estar entre ${minimo} y ${maximo}.`
    );
  }

  return numero;
}

export function leerPaginacion(consulta = {}, { limitePorDefecto = 10, limiteMaximo = 50 } = {}) {
  const pagina = leerEnteroConsulta(consulta.pagina, 'pagina', {
    porDefecto: 1,
    minimo: 1,
    maximo: 100000
  });

  const limite = leerEnteroConsulta(consulta.limite, 'limite', {
    porDefecto: limitePorDefecto,
    minimo: 1,
    maximo: limiteMaximo
  });

  return { pagina, limite, offset: (pagina - 1) * limite };
}

export function construirPaginacion({ pagina, limite, total }) {
  const paginas = total === 0 ? 0 : Math.ceil(total / limite);

  return {
    pagina,
    limite,
    total,
    paginas,
    haySiguiente: pagina < paginas,
    hayAnterior: pagina > 1
  };
}
