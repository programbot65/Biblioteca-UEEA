import {
  consultarApi,
  crearElemento,
  crearEsqueletosLibro,
  crearTarjetaLibro,
  formatearNumero,
  pluralizar,
  prefiereMovimientoReducido
} from './comun.js';

const formulario = document.querySelector('[data-form-filtros]');
const campoBusqueda = document.querySelector('[data-filtro-q]');
const campoCategoria = document.querySelector('[data-filtro-categoria]');
const campoDisponibilidad = document.querySelector('[data-filtro-disponibilidad]');
const campoOrden = document.querySelector('[data-filtro-orden]');
const botonLimpiar = document.querySelector('[data-limpiar]');
const resultados = document.querySelector('[data-resultados]');
const resumen = document.querySelector('[data-resumen]');
const panelVacio = document.querySelector('[data-vacio]');
const tituloVacio = document.querySelector('[data-vacio-titulo]');
const textoVacio = document.querySelector('[data-vacio-texto]');
const botonVacioLimpiar = document.querySelector('[data-vacio-limpiar]');
const panelError = document.querySelector('[data-error]');
const mensajeError = document.querySelector('[data-error-mensaje]');
const botonReintentar = document.querySelector('[data-reintentar]');
const paginacion = document.querySelector('[data-paginacion]');
const plantillaEsqueleto = document.querySelector('#plantilla-esqueleto');
const errorCategorias = document.querySelector('[data-error-categorias]');

const DISPONIBILIDADES = new Set(['todas', 'disponibles']);
const ORDENES = new Set(['titulo', 'autor', 'recientes']);
const LIMITE = 12;

const estado = {
  q: '',
  categoria: '',
  disponibilidad: 'todas',
  orden: 'titulo',
  pagina: 1,
  controlador: null
};

function leerEnteroPositivo(valor, maximo = 100000) {
  if (!valor || !/^\d+$/.test(valor)) return null;
  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero >= 1 && numero <= maximo ? numero : null;
}

function leerParametros() {
  const parametros = new URLSearchParams(window.location.search);
  const busqueda = (parametros.get('q') ?? '').trim();
  const categoria = parametros.get('categoria') ?? '';
  const disponibilidad = parametros.get('disponibilidad') ?? 'todas';
  const orden = parametros.get('orden') ?? 'titulo';
  const pagina = leerEnteroPositivo(parametros.get('pagina'));

  estado.q = busqueda.slice(0, 100);
  estado.categoria = leerEnteroPositivo(categoria) ? categoria : '';
  estado.disponibilidad = DISPONIBILIDADES.has(disponibilidad) ? disponibilidad : 'todas';
  estado.orden = ORDENES.has(orden) ? orden : 'titulo';
  estado.pagina = pagina ?? 1;
}

function aplicarEstadoAlFormulario() {
  if (campoBusqueda) campoBusqueda.value = estado.q;
  if (campoCategoria) campoCategoria.value = estado.categoria;
  if (campoDisponibilidad) campoDisponibilidad.value = estado.disponibilidad;
  if (campoOrden) campoOrden.value = estado.orden;
}

function leerFormulario() {
  estado.q = (campoBusqueda?.value ?? '').trim().slice(0, 100);
  estado.categoria = campoCategoria?.value ?? '';
  estado.disponibilidad = DISPONIBILIDADES.has(campoDisponibilidad?.value)
    ? campoDisponibilidad.value
    : 'todas';
  estado.orden = ORDENES.has(campoOrden?.value) ? campoOrden.value : 'titulo';
}

function construirParametros() {
  const parametros = new URLSearchParams();

  if (estado.q) parametros.set('q', estado.q);
  if (estado.categoria) parametros.set('categoria', estado.categoria);
  if (estado.disponibilidad !== 'todas') {
    parametros.set('disponibilidad', estado.disponibilidad);
  }
  if (estado.orden !== 'titulo') parametros.set('orden', estado.orden);
  if (estado.pagina > 1) parametros.set('pagina', String(estado.pagina));

  return parametros;
}

function actualizarDireccion({ empujar = false } = {}) {
  const consulta = construirParametros().toString();
  const url = `${window.location.pathname}${consulta ? `?${consulta}` : ''}`;

  if (`${window.location.pathname}${window.location.search}` === url) return;

  if (empujar) {
    window.history.pushState({}, '', url);
  } else {
    window.history.replaceState({}, '', url);
  }
}

function hayFiltrosActivos() {
  return Boolean(estado.q) || Boolean(estado.categoria) || estado.disponibilidad === 'disponibles';
}

function mostrarCargando() {
  if (!resultados) return;

  resultados.hidden = false;
  resultados.setAttribute('aria-busy', 'true');

  if (plantillaEsqueleto) {
    resultados.replaceChildren(crearEsqueletosLibro(plantillaEsqueleto, LIMITE));
  } else {
    resultados.replaceChildren();
  }

  if (panelVacio) panelVacio.hidden = true;
  if (panelError) panelError.hidden = true;
  if (paginacion) paginacion.hidden = true;
  if (resumen) resumen.textContent = 'Buscando títulos en la biblioteca…';
}

function mostrarError() {
  if (resultados) {
    resultados.hidden = true;
    resultados.setAttribute('aria-busy', 'false');
  }

  if (panelVacio) panelVacio.hidden = true;
  if (paginacion) paginacion.hidden = true;
  if (resumen) resumen.textContent = 'No se pudo cargar el catálogo';
  if (mensajeError) {
    mensajeError.textContent =
      'No pudimos conectar con el catálogo en este momento. Revisa tu conexión e inténtalo de nuevo.';
  }
  if (panelError) panelError.hidden = false;
}

function mostrarVacio(paginacionActual) {
  if (resultados) {
    resultados.hidden = true;
    resultados.setAttribute('aria-busy', 'false');
  }

  if (paginacion) paginacion.hidden = true;
  if (panelError) panelError.hidden = true;

  const conFiltros = hayFiltrosActivos();

  if (tituloVacio) {
    tituloVacio.textContent = conFiltros
      ? 'No encontramos coincidencias'
      : 'El catálogo está tomando forma';
  }

  if (textoVacio) {
    textoVacio.textContent = conFiltros
      ? 'Prueba con otro título, autor o código, o quita algunos filtros para ampliar la búsqueda.'
      : 'Todavía no hay títulos registrados. La biblioteca irá incorporando sus libros a este espacio.';
  }

  if (botonVacioLimpiar) botonVacioLimpiar.hidden = !conFiltros;
  if (resumen) {
    resumen.textContent =
      paginacionActual.total > 0
        ? `${formatearNumero(paginacionActual.total)} ${pluralizar(paginacionActual.total, 'título', 'títulos')} en total`
        : conFiltros
          ? '0 resultados con los filtros aplicados'
          : 'El catálogo aún no tiene títulos';
  }
  if (panelVacio) panelVacio.hidden = false;
}

function crearBotonPagina(etiqueta, pagina, { actual = false, deshabilitado = false } = {}) {
  const boton = crearElemento('button', 'paginacion__boton', etiqueta);
  boton.type = 'button';

  if (actual) boton.setAttribute('aria-current', 'page');
  if (deshabilitado) {
    boton.disabled = true;
  } else {
    boton.addEventListener('click', () => irAPagina(pagina));
  }

  return boton;
}

function crearBotonTexto(etiqueta, icono, pagina, deshabilitado) {
  const boton = crearElemento('button', 'paginacion__boton paginacion__boton--texto');
  boton.type = 'button';
  boton.setAttribute('aria-label', etiqueta);

  const iconoElemento = crearElemento('span', 'paginacion__icono', icono);
  iconoElemento.setAttribute('aria-hidden', 'true');
  const texto = crearElemento('span', 'paginacion__texto', etiqueta);

  boton.append(iconoElemento, texto);

  if (deshabilitado) {
    boton.disabled = true;
  } else {
    boton.addEventListener('click', () => irAPagina(pagina));
  }

  return boton;
}

function calcularVentana(actual, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, indice) => indice + 1);
  }

  const paginas = new Set([1, total, actual, actual - 1, actual + 1]);

  if (actual <= 3) {
    paginas.add(2);
    paginas.add(3);
    paginas.add(4);
  }

  if (actual >= total - 2) {
    paginas.add(total - 1);
    paginas.add(total - 2);
    paginas.add(total - 3);
  }

  const ordenadas = [...paginas]
    .filter((numero) => numero >= 1 && numero <= total)
    .sort((a, b) => a - b);

  const ventana = [];
  let anterior = 0;

  for (const numero of ordenadas) {
    if (numero - anterior > 1) ventana.push('...');
    ventana.push(numero);
    anterior = numero;
  }

  return ventana;
}

function renderizarPaginacion(datosPaginacion) {
  if (!paginacion) return;

  if (datosPaginacion.paginas <= 1) {
    paginacion.hidden = true;
    paginacion.replaceChildren();
    return;
  }

  const elementos = [
    crearBotonTexto(
      'Página anterior',
      '←',
      datosPaginacion.pagina - 1,
      !datosPaginacion.hayAnterior
    )
  ];

  for (const item of calcularVentana(datosPaginacion.pagina, datosPaginacion.paginas)) {
    if (item === '...') {
      elementos.push(crearElemento('span', 'paginacion__puntos', '…'));
      continue;
    }

    elementos.push(
      crearBotonPagina(String(item), item, { actual: item === datosPaginacion.pagina })
    );
  }

  elementos.push(
    crearBotonTexto(
      'Página siguiente',
      '→',
      datosPaginacion.pagina + 1,
      !datosPaginacion.haySiguiente
    )
  );

  paginacion.replaceChildren(...elementos);
  paginacion.hidden = false;
}

function renderizarResultados(respuesta) {
  const { datos, paginacion: datosPaginacion } = respuesta;

  if (!datos.length) {
    mostrarVacio(datosPaginacion);
    return;
  }

  if (resultados) {
    resultados.replaceChildren(...datos.map((libro) => crearTarjetaLibro(libro)));
    resultados.hidden = false;
    resultados.setAttribute('aria-busy', 'false');
  }

  if (panelVacio) panelVacio.hidden = true;
  if (panelError) panelError.hidden = true;

  const desde = (datosPaginacion.pagina - 1) * datosPaginacion.limite + 1;
  const hasta = desde + datos.length - 1;

  if (resumen) {
    resumen.textContent =
      datosPaginacion.total === 1
        ? '1 título encontrado'
        : `Mostrando ${formatearNumero(desde)}–${formatearNumero(hasta)} de ${formatearNumero(datosPaginacion.total)} títulos`;
  }

  renderizarPaginacion(datosPaginacion);
}

async function cargar({ empujar = false } = {}) {
  estado.controlador?.abort();
  const controlador = new AbortController();
  estado.controlador = controlador;

  mostrarCargando();

  const parametros = construirParametros();
  const ruta = `/api/libros${parametros.size > 0 ? `?${parametros.toString()}` : ''}`;

  try {
    const respuesta = await consultarApi(ruta, { signal: controlador.signal });

    if (controlador !== estado.controlador) return;

    if (
      respuesta.datos.length === 0 &&
      respuesta.paginacion.paginas > 0 &&
      estado.pagina > respuesta.paginacion.paginas
    ) {
      estado.pagina = respuesta.paginacion.paginas;
      return cargar({ empujar: false });
    }

    renderizarResultados(respuesta);
    actualizarDireccion({ empujar });
  } catch (error) {
    if (controlador.signal.aborted || error.name === 'AbortError') return;
    mostrarError();
  }
}

function irAPagina(pagina) {
  if (pagina < 1 || pagina === estado.pagina) return;

  estado.pagina = pagina;
  cargar({ empujar: true });

  const cabecera = document.querySelector('.catalogo__cabecera');
  cabecera?.scrollIntoView({
    behavior: prefiereMovimientoReducido() ? 'auto' : 'smooth',
    block: 'start'
  });
}

function limpiarFiltros() {
  estado.q = '';
  estado.categoria = '';
  estado.disponibilidad = 'todas';
  estado.orden = 'titulo';
  estado.pagina = 1;
  aplicarEstadoAlFormulario();
  cargar({ empujar: true });
  campoBusqueda?.focus();
}

async function cargarCategorias() {
  if (!campoCategoria) return;

  try {
    const { datos } = await consultarApi('/api/categorias');
    const opcionTodas = new Option('Todas las categorías', '');

    const opciones = datos.map(
      (categoria) =>
        new Option(
          `${categoria.nombre} · ${formatearNumero(categoria.cantidadLibros)} ${pluralizar(categoria.cantidadLibros, 'título', 'títulos')}`,
          String(categoria.id)
        )
    );

    campoCategoria.replaceChildren(opcionTodas, ...opciones);

    if (
      estado.categoria &&
      !datos.some((categoria) => String(categoria.id) === estado.categoria)
    ) {
      estado.categoria = '';
    }

    campoCategoria.value = estado.categoria;
    if (errorCategorias) errorCategorias.hidden = true;
  } catch {
    campoCategoria.replaceChildren(new Option('Todas las categorías', ''));
    campoCategoria.value = '';
    estado.categoria = '';
    if (errorCategorias) errorCategorias.hidden = false;
  }
}

if (formulario) {
  formulario.addEventListener('submit', (evento) => {
    evento.preventDefault();
    leerFormulario();
    estado.pagina = 1;
    cargar({ empujar: true });
  });
}

if (botonLimpiar) {
  botonLimpiar.addEventListener('click', limpiarFiltros);
}

if (botonVacioLimpiar) {
  botonVacioLimpiar.addEventListener('click', limpiarFiltros);
}

if (botonReintentar) {
  botonReintentar.addEventListener('click', () => cargar({ empujar: false }));
}

window.addEventListener('popstate', () => {
  leerParametros();
  aplicarEstadoAlFormulario();
  cargar({ empujar: false });
});

async function iniciar() {
  leerParametros();
  aplicarEstadoAlFormulario();
  await cargarCategorias();
  aplicarEstadoAlFormulario();
  await cargar({ empujar: false });
}

iniciar();
