import {
  RUTA_CATALOGO,
  animarNumero,
  consultarApi,
  crearElemento,
  crearTarjetaLibro,
  formatearNumero,
  pluralizar
} from './comun.js';

const cifras = new Map(
  [...document.querySelectorAll('[data-cifra]')].map((elemento) => [
    elemento.dataset.cifra,
    elemento
  ])
);

const estadoCifras = document.querySelector('[data-cifras-estado]');
const listaReglas = document.querySelector('[data-reglas]');
const contenedorCategorias = document.querySelector('[data-categorias]');
const vacioCategorias = document.querySelector('[data-categorias-vacio]');
const tituloVacioCategorias = document.querySelector('[data-categorias-vacio-titulo]');
const textoVacioCategorias = document.querySelector('[data-categorias-vacio-texto]');
const contenedorNovedades = document.querySelector('[data-novedades]');
const vacioNovedades = document.querySelector('[data-novedades-vacio]');
const errorNovedades = document.querySelector('[data-novedades-error]');
const botonReintentarNovedades = document.querySelector('[data-reintentar-novedades]');
const botonReintentarInicio = document.querySelector('[data-reintentar-inicio]');

if (botonReintentarInicio) {
  botonReintentarInicio.addEventListener('click', (evento) => {
    evento.preventDefault();
    cargarResumen();
  });
}

function actualizarCifras(datos) {
  for (const [clave, elemento] of cifras) {
    const valor = datos[clave] ?? 0;
    animarNumero(elemento, valor);
  }

  if (estadoCifras) {
    estadoCifras.textContent = 'Cifras reales del catálogo, actualizadas en tiempo real.';
  }
}

function crearRegla(titulo, detalle) {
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

function mostrarErrorReglas() {
  if (!listaReglas) return;

  const mensaje = crearElemento('div', 'aviso');
  const texto = crearElemento(
    'p',
    '',
    'No se pudieron cargar las reglas de préstamo. El resto del catálogo sigue disponible.'
  );

  const boton = crearElemento('button', 'boton boton--pequeno boton--fantasma', 'Reintentar');
  boton.type = 'button';
  boton.addEventListener('click', () => cargarResumen());

  mensaje.append(texto, boton);
  listaReglas.replaceChildren(mensaje);
}

function renderizarReglas(reglas) {
  if (!listaReglas) return;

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
        'Puedes extender el plazo del préstamo si el título sigue disponible.'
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

  listaReglas.replaceChildren(...elementos);
}

async function cargarResumen() {
  try {
    const { datos } = await consultarApi('/api/inicio');
    actualizarCifras(datos);
    renderizarReglas(datos.reglas ?? {});
  } catch {
    for (const elemento of cifras.values()) {
      elemento.textContent = '—';
    }

    if (estadoCifras) {
      estadoCifras.textContent = 'No se pudieron cargar las cifras en este momento.';
    }

    mostrarErrorReglas();
  }
}

function crearCategoria(categoria, indice) {
  const enlace = crearElemento('a', 'categoria-card');
  enlace.href = `${RUTA_CATALOGO}?categoria=${encodeURIComponent(categoria.id)}`;

  const numero = crearElemento(
    'span',
    'categoria-card__indice',
    String(indice + 1).padStart(2, '0')
  );

  const nombre = crearElemento('span', 'categoria-card__nombre', categoria.nombre);

  const pie = crearElemento('span', 'categoria-card__pie');
  const cantidad = Number(categoria.cantidadLibros) || 0;
  const conteo = crearElemento(
    'span',
    '',
    `${formatearNumero(cantidad)} ${pluralizar(cantidad, 'título', 'títulos')}`
  );
  const flecha = crearElemento('span', 'categoria-card__flecha', '→');
  flecha.setAttribute('aria-hidden', 'true');
  pie.append(conteo, flecha);

  enlace.append(numero, nombre, pie);
  return enlace;
}

function mostrarEstadoCategorias({ vacio, titulo, texto }) {
  if (!contenedorCategorias || !vacioCategorias) return;

  contenedorCategorias.hidden = true;

  if (vacio) {
    vacioCategorias.hidden = false;
    if (tituloVacioCategorias && titulo) tituloVacioCategorias.textContent = titulo;
    if (textoVacioCategorias && texto) textoVacioCategorias.textContent = texto;
  }
}

async function cargarCategorias() {
  try {
    const { datos } = await consultarApi('/api/categorias');

    if (!datos.length) {
      mostrarEstadoCategorias({
        vacio: true,
        titulo: 'El catálogo está tomando forma',
        texto:
          'Cuando la biblioteca registre sus primeros títulos, las categorías aparecerán en este espacio.'
      });
      return;
    }

    contenedorCategorias.replaceChildren(
      ...datos.map((categoria, indice) => crearCategoria(categoria, indice))
    );
    contenedorCategorias.hidden = false;
    vacioCategorias.hidden = true;
  } catch {
    mostrarEstadoCategorias({
      vacio: true,
      titulo: 'No se pudieron cargar las categorías',
      texto:
        'El catálogo completo sigue disponible. Abre la página del catálogo para explorar todos los títulos.'
    });
  }
}

async function cargarNovedades() {
  if (!contenedorNovedades || !vacioNovedades || !errorNovedades) return;

  contenedorNovedades.hidden = true;
  vacioNovedades.hidden = true;
  errorNovedades.hidden = true;

  try {
    const respuesta = await consultarApi('/api/libros?orden=recientes&limite=6');

    if (!respuesta.datos.length) {
      vacioNovedades.hidden = false;
      return;
    }

    contenedorNovedades.replaceChildren(
      ...respuesta.datos.map((libro) => crearTarjetaLibro(libro))
    );
    contenedorNovedades.hidden = false;
  } catch {
    errorNovedades.hidden = false;
  }
}

if (botonReintentarNovedades) {
  botonReintentarNovedades.addEventListener('click', cargarNovedades);
}

async function iniciar() {
  await Promise.allSettled([cargarResumen(), cargarCategorias(), cargarNovedades()]);
}

iniciar();
