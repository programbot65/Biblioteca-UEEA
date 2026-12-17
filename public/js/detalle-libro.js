import {
  PORTADA_PROVISIONAL,
  consultarApi,
  crearElemento,
  crearTarjetaLibro,
  formatearNumero,
  pluralizar
} from './comun.js';

const parametros = new URLSearchParams(window.location.search);
const idLibro = parametros.get('id') ?? '';
const idValido = /^\d+$/.test(idLibro) && Number(idLibro) >= 1;

const cargando = document.querySelector('[data-cargando]');
const contenido = document.querySelector('[data-contenido]');
const panelError = document.querySelector('[data-error]');
const errorTitulo = document.querySelector('[data-error-titulo]');
const errorTexto = document.querySelector('[data-error-texto]');
const botonReintentar = document.querySelector('[data-reintentar]');
const relacionados = document.querySelector('[data-relacionados]');
const contenedorRelacionados = document.querySelector('[data-relacionados-lista]');

const portada = document.querySelector('[data-portada]');
const portadaCodigo = document.querySelector('[data-portada-codigo]');
const enlaceCategoria = document.querySelector('[data-categoria]');
const titulo = document.querySelector('[data-titulo]');
const autor = document.querySelector('[data-autor]');
const editorial = document.querySelector('[data-editorial]');
const anio = document.querySelector('[data-anio]');
const isbn = document.querySelector('[data-isbn]');
const edicion = document.querySelector('[data-edicion]');
const pais = document.querySelector('[data-pais]');
const cdd = document.querySelector('[data-cdd]');
const cut = document.querySelector('[data-cut]');
const codigo = document.querySelector('[data-codigo]');
const nombreCategoria = document.querySelector('[data-categoria-nombre]');
const descripcion = document.querySelector('[data-descripcion]');
const migaTitulo = document.querySelector('[data-miga-titulo]');

const panelDisponibilidad = document.querySelector('[data-disponibilidad]');
const disponiblesNumero = document.querySelector('[data-disponibles]');
const disponiblesEtiqueta = document.querySelector('[data-disponibles-etiqueta]');
const disponibilidadTitulo = document.querySelector('[data-disponibilidad-titulo]');
const disponibilidadDetalle = document.querySelector('[data-disponibilidad-detalle]');
const disponibilidadCodigo = document.querySelector('[data-disponibilidad-codigo]');

const panelEjemplares = document.querySelector('[data-ejemplares]');
const resumenEjemplares = document.querySelector('[data-ejemplares-resumen]');
const listaEjemplares = document.querySelector('[data-ejemplares-lista]');
const notaEjemplares = document.querySelector('[data-ejemplares-nota]');
const botonSolicitar = document.querySelector('[data-solicitar]');

const ETIQUETAS_EJEMPLAR = {
  disponible: { texto: 'Disponible', clase: 'estado--disponible' },
  prestado: { texto: 'Prestado', clase: 'estado--prestado' },
  mantenimiento: { texto: 'En mantenimiento', clase: 'estado--mantenimiento' }
};

let controladorActual = null;

function establecerTexto(elemento, texto) {
  if (elemento) elemento.textContent = texto;
}

function mostrarCargando() {
  if (cargando) cargando.hidden = false;
  if (contenido) contenido.hidden = true;
  if (panelError) panelError.hidden = true;
  if (relacionados) relacionados.hidden = true;
  if (panelEjemplares) panelEjemplares.hidden = true;
}

function mostrarError({ tituloMensaje, detalleMensaje, permitirReintento }) {
  if (cargando) cargando.hidden = true;
  if (contenido) contenido.hidden = true;
  if (relacionados) relacionados.hidden = true;

  establecerTexto(errorTitulo, tituloMensaje);
  establecerTexto(errorTexto, detalleMensaje);

  if (botonReintentar) {
    botonReintentar.hidden = !permitirReintento;
  }

  if (panelError) panelError.hidden = false;
}

function renderizarDisponibilidad(libro) {
  const disponibles = Number(libro.ejemplaresDisponibles) || 0;
  const totales = Number(libro.ejemplaresTotales) || 0;

  if (panelDisponibilidad) {
    panelDisponibilidad.classList.toggle('disponibilidad--disponible', disponibles > 0);
    panelDisponibilidad.classList.toggle('disponibilidad--agotado', disponibles === 0);
  }

  establecerTexto(disponiblesNumero, formatearNumero(disponibles));
  establecerTexto(
    disponiblesEtiqueta,
    pluralizar(disponibles, 'disponible', 'disponibles')
  );

  if (disponibles > 0) {
    establecerTexto(disponibilidadTitulo, 'Hay ejemplares disponibles');
    establecerTexto(
      disponibilidadDetalle,
      `${formatearNumero(disponibles)} ${pluralizar(disponibles, 'ejemplar listo', 'ejemplares listos')} para préstamo, de ${formatearNumero(totales)} ${pluralizar(totales, 'ejemplar', 'ejemplares')} en total.`
    );
  } else if (totales > 0) {
    establecerTexto(disponibilidadTitulo, 'Sin ejemplares disponibles ahora');
    establecerTexto(
      disponibilidadDetalle,
      'Los ejemplares están prestados o en mantenimiento. Vuelve a consultar más adelante.'
    );
  } else {
    establecerTexto(disponibilidadTitulo, 'Sin ejemplares registrados');
    establecerTexto(
      disponibilidadDetalle,
      'La biblioteca todavía no ha registrado ejemplares físicos de este título.'
    );
  }

  establecerTexto(disponibilidadCodigo, libro.codigo);
}

function actualizarBotonSolicitud(libro) {
  if (!botonSolicitar) return;

  const disponibles = Number(libro.ejemplaresDisponibles) || 0;
  botonSolicitar.replaceChildren();

  if (disponibles > 0) {
    botonSolicitar.href = `/pages/solicitar-prestamo?libro=${encodeURIComponent(libro.id)}`;
    botonSolicitar.removeAttribute('aria-disabled');
    const icono = crearElemento('span', '', '↗');
    icono.setAttribute('aria-hidden', 'true');
    botonSolicitar.append('Solicitar préstamo ', icono);
  } else {
    botonSolicitar.removeAttribute('href');
    botonSolicitar.setAttribute('aria-disabled', 'true');
    botonSolicitar.textContent = 'Sin ejemplares disponibles';
  }
}

function crearItemEjemplar(ejemplar) {
  const item = crearElemento('li', 'ejemplar-item');
  const codigo = crearElemento('span', 'ejemplar-item__codigo', ejemplar.codigo);
  const informacion = ETIQUETAS_EJEMPLAR[ejemplar.estado] ?? {
    texto: 'No disponible',
    clase: 'estado--mantenimiento'
  };
  const estado = crearElemento('span', `estado ${informacion.clase}`, informacion.texto);

  item.append(codigo, estado);
  return item;
}

function renderizarEjemplares(datos) {
  if (!panelEjemplares || !listaEjemplares || !resumenEjemplares) return;

  const ejemplares = Array.isArray(datos.ejemplares) ? datos.ejemplares : [];
  const total = Number(datos.total) || ejemplares.length;
  const disponibles = Number(datos.disponibles) || 0;

  if (!total || !ejemplares.length) {
    listaEjemplares.replaceChildren();
    resumenEjemplares.textContent = 'Sin ejemplares registrados';
    if (notaEjemplares) {
      notaEjemplares.textContent =
        'La biblioteca todavía no ha registrado ejemplares físicos de este título.';
      notaEjemplares.hidden = false;
    }
    panelEjemplares.hidden = false;
    return;
  }

  resumenEjemplares.textContent = `${formatearNumero(total)} ${pluralizar(total, 'ejemplar registrado', 'ejemplares registrados')} · ${formatearNumero(disponibles)} ${pluralizar(disponibles, 'disponible', 'disponibles')} ahora`;
  listaEjemplares.replaceChildren(...ejemplares.map(crearItemEjemplar));

  if (notaEjemplares) {
    notaEjemplares.hidden = true;
    notaEjemplares.textContent = '';
  }

  panelEjemplares.hidden = false;
}

async function cargarEjemplares(libroId, signal) {
  try {
    const { datos } = await consultarApi(
      `/api/libros/${encodeURIComponent(libroId)}/ejemplares`,
      { signal }
    );

    if (signal.aborted) return;
    renderizarEjemplares(datos);
  } catch (error) {
    if (signal.aborted || error.name === 'AbortError') return;

    if (panelEjemplares && resumenEjemplares && listaEjemplares) {
      listaEjemplares.replaceChildren();
      resumenEjemplares.textContent = 'No pudimos cargar el detalle de los ejemplares.';
      if (notaEjemplares) {
        notaEjemplares.textContent =
          'La disponibilidad general del título sigue vigente. Vuelve a intentarlo en unos momentos.';
        notaEjemplares.hidden = false;
      }
      panelEjemplares.hidden = false;
    }
  }
}

function renderizarLibro(libro) {
  document.title = `${libro.titulo} | Biblioteca UEEA`;

  if (portada) {
    portada.src = libro.portada || PORTADA_PROVISIONAL;
    portada.alt = `Portada de ${libro.titulo}`;
    portada.addEventListener(
      'error',
      () => {
        if (portada.dataset.respaldo === 'true') return;
        portada.dataset.respaldo = 'true';
        portada.src = PORTADA_PROVISIONAL;
      },
      { once: true }
    );
  }

  establecerTexto(portadaCodigo, libro.codigo);
  establecerTexto(titulo, libro.titulo);
  establecerTexto(autor, libro.autor || 'Autor no registrado');
  establecerTexto(editorial, libro.editorial || 'No registrada');
  establecerTexto(anio, libro.anioPublicacion ? String(libro.anioPublicacion) : 'No registrado');
  establecerTexto(isbn, libro.isbn || 'No registrado');
  establecerTexto(edicion, libro.edicion || 'No registrada');
  establecerTexto(pais, libro.paisCiudad || 'No registrado');
  establecerTexto(cdd, libro.cdd || 'No registrada');
  establecerTexto(cut, libro.cut || 'No registrado');
  establecerTexto(codigo, libro.codigo);
  establecerTexto(nombreCategoria, libro.categoria?.nombre ?? 'Sin categoría');
  establecerTexto(migaTitulo, libro.titulo);

  if (enlaceCategoria) {
    enlaceCategoria.href = `/pages/catalogo?categoria=${encodeURIComponent(libro.categoria?.id ?? '')}`;
    enlaceCategoria.textContent = libro.categoria?.nombre ?? 'Sin categoría';
  }

  establecerTexto(
    descripcion,
    libro.descripcion?.trim() ||
      'Este título todavía no tiene una descripción registrada. Consulta en la biblioteca para conocer más sobre esta obra.'
  );

  renderizarDisponibilidad(libro);
  actualizarBotonSolicitud(libro);

  if (cargando) cargando.hidden = true;
  if (panelError) panelError.hidden = true;
  if (contenido) contenido.hidden = false;
}

async function cargarRelacionados(libro) {
  if (!relacionados || !contenedorRelacionados || !libro.categoria?.id) return;

  try {
    const respuesta = await consultarApi(
      `/api/libros?categoria=${encodeURIComponent(libro.categoria.id)}&orden=titulo&limite=4`
    );

    const otros = respuesta.datos.filter((item) => item.id !== libro.id).slice(0, 3);

    if (!otros.length) {
      relacionados.hidden = true;
      return;
    }

    contenedorRelacionados.replaceChildren(...otros.map((item) => crearTarjetaLibro(item)));
    relacionados.hidden = false;
  } catch {
    relacionados.hidden = true;
  }
}

async function cargarLibro() {
  if (!idValido) {
    mostrarError({
      tituloMensaje: 'No encontramos este libro',
      detalleMensaje:
        'El enlace no incluye un identificador válido. Vuelve al catálogo y elige un título para ver su ficha.',
      permitirReintento: false
    });
    return;
  }

  controladorActual?.abort();
  const controlador = new AbortController();
  controladorActual = controlador;

  mostrarCargando();

  try {
    const { datos } = await consultarApi(`/api/libros/${encodeURIComponent(idLibro)}`, {
      signal: controlador.signal
    });

    if (controlador !== controladorActual) return;

    renderizarLibro(datos);
    cargarEjemplares(datos.id, controlador.signal);
    cargarRelacionados(datos);
  } catch (error) {
    if (controlador.signal.aborted || error.name === 'AbortError') return;

    const noEncontrado =
      error.estado === 404 || error.codigo === 'LIBRO_NO_ENCONTRADO';

    if (noEncontrado) {
      mostrarError({
        tituloMensaje: 'Este título no está disponible',
        detalleMensaje:
          'Puede que se haya dado de baja o que el enlace ya no sea válido. Explora el catálogo para encontrar otros libros.',
        permitirReintento: false
      });
    } else {
      mostrarError({
        tituloMensaje: 'No pudimos cargar la ficha',
        detalleMensaje:
          'Revisa tu conexión e inténtalo de nuevo. El catálogo sigue disponible mientras tanto.',
        permitirReintento: true
      });
    }
  }
}

if (botonReintentar) {
  botonReintentar.addEventListener('click', cargarLibro);
}

cargarLibro();
