import { formatearNumero, pluralizar } from './comun.js';
import { formatearFecha } from './prestamos-comun.js';

const ZOOMS = [75, 100, 125, 150, 200];
const INTERVALO_REVALIDACION = 60_000;
const RUTA_PDFJS = '/vendor/pdfjs/pdf.min.mjs';
const RUTA_WORKER = '/vendor/pdfjs/pdf.worker.min.mjs';

const panelCargando = document.querySelector('[data-estado-cargando]');
const textoCargando = document.querySelector('[data-cargando-texto]');
const panelBloqueo = document.querySelector('[data-bloqueo]');
const bloqueoTitulo = document.querySelector('[data-bloqueo-titulo]');
const bloqueoMensaje = document.querySelector('[data-bloqueo-mensaje]');
const bloqueoDetalle = document.querySelector('[data-bloqueo-detalle]');
const bloqueoConsulta = document.querySelector('[data-bloqueo-consulta]');
const botonReintentar = document.querySelector('[data-reintentar-lectura]');
const panelLector = document.querySelector('[data-lector]');
const info = document.querySelector('[data-lector-info]');
const infoTitulo = document.querySelector('[data-lector-titulo]');
const infoMeta = document.querySelector('[data-lector-meta]');
const volverConsulta = document.querySelector('[data-volver-consulta]');
const lienzo = document.querySelector('[data-lienzo]');
const paginaContenedor = document.querySelector('.lector__pagina');
const canvas = document.querySelector('[data-canvas]');
const botonAnterior = document.querySelector('[data-pagina-anterior]');
const botonSiguiente = document.querySelector('[data-pagina-siguiente]');
const indicadorPagina = document.querySelector('[data-pagina-actual]');
const botonesZoom = Array.from(document.querySelectorAll('[data-zoom]'));
const vigencia = document.querySelector('[data-lector-vigencia]');
const botonCerrar = document.querySelector('[data-cerrar-lectura]');
const avisoLector = document.querySelector('[data-lector-aviso]');

const parametros = new URLSearchParams(window.location.search);
const prestamoParam = (parametros.get('prestamo') ?? '').trim();
const idPrestamo =
  /^\d+$/.test(prestamoParam) &&
  Number.isSafeInteger(Number(prestamoParam)) &&
  Number(prestamoParam) >= 1
    ? Number(prestamoParam)
    : null;

const tokenInicial = (
  new URLSearchParams(window.location.hash.replace(/^#/, '')).get('token') ?? ''
).trim();

const estado = {
  sesion: 0,
  activo: false,
  token: tokenInicial,
  idPrestamo,
  codigoPrestamo: null,
  metadatos: null,
  pdf: null,
  loadingTask: null,
  paginaActual: 1,
  totalPaginas: 0,
  zoom: 100,
  tareaRender: null,
  turnoRender: 0,
  intervalo: null,
  revalidando: false
};

class ErrorLectura extends Error {
  constructor(infoBloqueo) {
    super(infoBloqueo?.mensaje ?? 'Error de lectura');
    this.name = 'ErrorLectura';
    this.info = infoBloqueo;
  }
}

function bloqueoTransitorio(titulo, mensaje, detalle = '') {
  return new ErrorLectura({ titulo, mensaje, detalle, transitorio: true });
}

function mapearErrorHttp(cuerpo, status) {
  const codigo = cuerpo?.error?.codigo ?? '';
  const mensajeApi = cuerpo?.error?.mensaje ?? '';

  if (status === 401) {
    return {
      titulo: 'Enlace de lectura no válido',
      mensaje:
        mensajeApi || 'Se requiere un enlace de lectura válido para acceder al libro.',
      detalle:
        'Abre el lector desde tu consulta de préstamo para obtener un enlace vigente. Cada consulta genera un enlace nuevo.'
    };
  }

  if (status === 403) {
    return {
      titulo: 'Lectura bloqueada',
      mensaje:
        mensajeApi || 'El acceso a la lectura no está disponible para este préstamo.',
      detalle:
        'El acceso digital se cierra cuando el préstamo vence o se devuelve. Si crees que es un error, consulta tu préstamo o comunícate con la biblioteca.'
    };
  }

  if (status === 404) {
    if (codigo === 'DOCUMENTO_NO_DISPONIBLE') {
      return {
        titulo: 'Documento no disponible',
        mensaje: mensajeApi || 'Este libro no tiene un documento digital disponible.',
        detalle: 'Consulta con la biblioteca o revisa el catálogo para conocer otros títulos.'
      };
    }

    return {
      titulo: 'Préstamo no encontrado',
      mensaje: mensajeApi || 'No encontramos el préstamo solicitado.',
      detalle: 'Verifica el enlace o consulta tu préstamo para obtener uno nuevo.'
    };
  }

  return {
    titulo: 'No pudimos verificar tu acceso',
    mensaje: 'El servicio de lectura no respondió correctamente. Inténtalo de nuevo en unos momentos.',
    detalle: '',
    transitorio: true
  };
}

/* ------------------------------------------------------------------ */
/* Utilidades de interfaz                                              */
/* ------------------------------------------------------------------ */

function limpiarTokenUrl() {
  if (!window.location.hash) return;
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}`
  );
}

function mostrarPanel(cual) {
  if (panelCargando) panelCargando.hidden = cual !== 'cargando';
  if (panelBloqueo) panelBloqueo.hidden = cual !== 'bloqueo';
  if (panelLector) panelLector.hidden = cual !== 'lector';
}

function mostrarAviso(texto, tipo = 'error') {
  if (!avisoLector) return;
  avisoLector.textContent = texto;
  avisoLector.classList.toggle('lector-aviso--error', tipo === 'error');
  avisoLector.hidden = false;
}

function ocultarAviso() {
  if (!avisoLector) return;
  avisoLector.hidden = true;
  avisoLector.textContent = '';
}

function actualizarIndicadorPagina() {
  const total = estado.totalPaginas || 0;
  const actual = total ? Math.min(estado.paginaActual, total) : 1;

  if (indicadorPagina) {
    indicadorPagina.textContent = `Página ${formatearNumero(actual)} de ${formatearNumero(total || 1)}`;
  }

  if (botonAnterior) {
    botonAnterior.disabled = !estado.activo || total < 1 || actual <= 1;
  }

  if (botonSiguiente) {
    botonSiguiente.disabled = !estado.activo || total < 1 || actual >= total;
  }
}

function limpiarCanvas() {
  if (canvas) {
    try {
      canvas.width = 0;
      canvas.height = 0;
      canvas.removeAttribute('aria-label');
      for (const opcion of ZOOMS) canvas.classList.remove(`lector__canvas--${opcion}`);
      canvas.classList.add('lector__canvas--100');
    } catch {
      /* sin canvas disponible */
    }
  }

  if (lienzo) lienzo.removeAttribute('aria-busy');
  if (info) info.hidden = true;
  if (vigencia) vigencia.textContent = '—';
  ocultarAviso();
  actualizarIndicadorPagina();
}

function detenerRevalidacion() {
  if (estado.intervalo !== null) {
    window.clearInterval(estado.intervalo);
    estado.intervalo = null;
  }
}

function destruirDocumento() {
  estado.activo = false;
  estado.turnoRender += 1;

  if (estado.tareaRender) {
    const tarea = estado.tareaRender;
    estado.tareaRender = null;
    try {
      tarea.cancel();
    } catch {
      /* la tarea ya terminó */
    }
  }

  if (estado.loadingTask) {
    const tarea = estado.loadingTask;
    estado.loadingTask = null;
    try {
      const resultado = tarea.destroy();
      if (resultado?.catch) resultado.catch(() => {});
    } catch {
      /* la carga ya terminó */
    }
  }

  if (estado.pdf) {
    const documento = estado.pdf;
    estado.pdf = null;
    try {
      const resultado = documento.destroy();
      if (resultado?.catch) resultado.catch(() => {});
    } catch {
      /* el documento ya se destruyó */
    }
  }

  estado.totalPaginas = 0;
  estado.paginaActual = 1;
  limpiarCanvas();
}

function mostrarBloqueo({ titulo, mensaje, detalle = '', transitorio = false }) {
  estado.sesion += 1;
  detenerRevalidacion();
  estado.activo = false;
  destruirDocumento();

  // Un error transitorio conserva el token en la URL para permitir reintentar.
  if (!transitorio) {
    estado.token = '';
    limpiarTokenUrl();
  }

  if (bloqueoTitulo) bloqueoTitulo.textContent = titulo;
  if (bloqueoMensaje) bloqueoMensaje.textContent = mensaje;

  if (bloqueoDetalle) {
    bloqueoDetalle.textContent = detalle || '';
    bloqueoDetalle.hidden = !detalle;
  }

  if (botonReintentar) botonReintentar.hidden = !transitorio;

  if (bloqueoConsulta) {
    bloqueoConsulta.href = estado.codigoPrestamo
      ? `/pages/consulta-prestamo?codigo=${encodeURIComponent(estado.codigoPrestamo)}`
      : '/pages/consulta-prestamo';
  }

  mostrarPanel('bloqueo');
  document.title = `${titulo} | Biblioteca UEEA`;

  if (bloqueoTitulo) {
    try {
      bloqueoTitulo.focus({ preventScroll: true });
    } catch {
      bloqueoTitulo.focus();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Metadatos del préstamo                                              */
/* ------------------------------------------------------------------ */

function formatearVigencia(prestamo) {
  const dias = Number(prestamo?.diasRestantes);
  const fecha = formatearFecha(prestamo?.fechaLimite);

  if (!Number.isFinite(dias)) return `Vence el ${fecha}`;
  if (dias > 1) return `Vence el ${fecha} · quedan ${formatearNumero(dias)} días`;
  if (dias === 1) return `Vence el ${fecha} · queda 1 día`;
  if (dias === 0) return `Vence hoy (${fecha})`;

  const vencidos = Math.abs(dias);
  return `Venció el ${fecha} · hace ${formatearNumero(vencidos)} ${pluralizar(vencidos, 'día', 'días')}`;
}

function actualizarVigencia(prestamo) {
  if (vigencia) vigencia.textContent = formatearVigencia(prestamo);
}

function aplicarMetadatos(datos) {
  const { libro, prestamo } = datos;

  if (infoTitulo) infoTitulo.textContent = libro.titulo || 'Libro';

  if (infoMeta) {
    infoMeta.textContent = `${libro.autor || 'Autor no registrado'} · Préstamo ${prestamo.codigo}`;
  }

  if (info) info.hidden = false;

  if (volverConsulta) {
    volverConsulta.href = `/pages/consulta-prestamo?codigo=${encodeURIComponent(prestamo.codigo)}`;
  }

  actualizarVigencia(prestamo);
  document.title = `${libro.titulo || 'Libro'} · Lector | Biblioteca UEEA`;
}

async function pedirJson(ruta, token) {
  const respuesta = await fetch(ruta, {
    headers: { Accept: 'application/json', 'X-Lectura-Token': token },
    cache: 'no-store'
  });

  let cuerpo = null;

  try {
    cuerpo = await respuesta.json();
  } catch {
    cuerpo = null;
  }

  return { respuesta, cuerpo };
}

/* ------------------------------------------------------------------ */
/* Carga del documento PDF                                             */
/* ------------------------------------------------------------------ */

async function cargarDocumento(sesion) {
  let respuesta;

  try {
    respuesta = await fetch(`/api/lectura/${estado.idPrestamo}/documento`, {
      headers: { Accept: 'application/pdf', 'X-Lectura-Token': estado.token },
      cache: 'no-store'
    });
  } catch {
    if (sesion !== estado.sesion) return false;
    throw bloqueoTransitorio(
      'No pudimos descargar el documento digital',
      'Revisa tu conexión e inténtalo de nuevo. Tu enlace de lectura sigue guardado en esta pestaña.'
    );
  }

  if (sesion !== estado.sesion) return false;

  if (!respuesta.ok) {
    let cuerpo = null;

    try {
      cuerpo = await respuesta.json();
    } catch {
      cuerpo = null;
    }

    if (sesion !== estado.sesion) return false;
    throw new ErrorLectura(mapearErrorHttp(cuerpo, respuesta.status));
  }

  let buffer = null;

  try {
    buffer = await respuesta.arrayBuffer();
  } catch {
    buffer = null;
  }

  if (sesion !== estado.sesion) return false;

  if (!buffer || buffer.byteLength === 0) {
    throw bloqueoTransitorio(
      'No pudimos descargar el documento digital',
      'El archivo llegó vacío. Inténtalo de nuevo en unos momentos.'
    );
  }

  let pdfjsLib = null;

  try {
    pdfjsLib = await import(RUTA_PDFJS);
  } catch {
    pdfjsLib = null;
  }

  if (sesion !== estado.sesion) return false;

  if (!pdfjsLib?.getDocument) {
    throw bloqueoTransitorio(
      'No pudimos cargar el visor de documentos',
      'Recarga la página o inténtalo de nuevo en unos momentos.'
    );
  }

  pdfjsLib.GlobalWorkerOptions.workerSrc = RUTA_WORKER;

  let tareaCarga;

  try {
    tareaCarga = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      cMapUrl: '/vendor/pdfjs/cmaps/',
      cMapPacked: true,
      standardFontDataUrl: '/vendor/pdfjs/standard_fonts/',
      wasmUrl: '/vendor/pdfjs/wasm/',
      iccUrl: '/vendor/pdfjs/iccs/'
    });
  } catch {
    throw bloqueoTransitorio(
      'No pudimos abrir el documento digital',
      'El archivo no se pudo procesar en este navegador. Inténtalo de nuevo.'
    );
  }

  estado.loadingTask = tareaCarga;

  let pdf = null;

  try {
    pdf = await tareaCarga.promise;
  } catch {
    pdf = null;
  }

  if (estado.loadingTask === tareaCarga) estado.loadingTask = null;

  if (sesion !== estado.sesion) {
    if (pdf) {
      try {
        const resultado = pdf.destroy();
        if (resultado?.catch) resultado.catch(() => {});
      } catch {
        /* sin recursos que liberar */
      }
    }
    return false;
  }

  if (!pdf) {
    throw bloqueoTransitorio(
      'No pudimos abrir el documento digital',
      'El archivo no se pudo procesar en este navegador. Inténtalo de nuevo o consulta con la biblioteca.'
    );
  }

  const total = Number(pdf.numPages) || 0;

  if (total < 1) {
    try {
      const resultado = pdf.destroy();
      if (resultado?.catch) resultado.catch(() => {});
    } catch {
      /* sin recursos que liberar */
    }

    throw bloqueoTransitorio(
      'El documento no tiene páginas',
      'El archivo digital parece estar vacío. Consulta con la biblioteca.'
    );
  }

  estado.pdf = pdf;
  estado.totalPaginas = total;
  return true;
}

/* ------------------------------------------------------------------ */
/* Renderizado de páginas                                              */
/* ------------------------------------------------------------------ */

function aplicarZoom(valor, { rerender = true } = {}) {
  const zoom = ZOOMS.includes(Number(valor)) ? Number(valor) : 100;
  estado.zoom = zoom;

  for (const boton of botonesZoom) {
    boton.setAttribute('aria-pressed', String(Number(boton.dataset.zoom) === zoom));
  }

  if (!canvas) return;

  for (const opcion of ZOOMS) canvas.classList.remove(`lector__canvas--${opcion}`);
  canvas.classList.add(`lector__canvas--${zoom}`);

  if (rerender && estado.activo && estado.pdf) {
    renderizarPagina(estado.sesion);
  }
}

function cambiarZoom(direccion) {
  const indice = ZOOMS.indexOf(estado.zoom);
  const base = indice === -1 ? 1 : indice;
  const siguiente = Math.min(Math.max(base + direccion, 0), ZOOMS.length - 1);

  if (ZOOMS[siguiente] !== estado.zoom) aplicarZoom(ZOOMS[siguiente]);
}

function irAPagina(destino) {
  if (!estado.activo || !estado.pdf) return;

  const total = estado.totalPaginas || 1;
  const pagina = Math.min(Math.max(1, Math.floor(destino)), total);

  if (pagina === estado.paginaActual) return;

  estado.paginaActual = pagina;
  actualizarIndicadorPagina();

  if (lienzo) {
    lienzo.scrollTop = 0;
    lienzo.scrollLeft = 0;
  }

  renderizarPagina(estado.sesion);
}

async function renderizarPagina(sesion) {
  if (!estado.pdf || !estado.activo || sesion !== estado.sesion || !canvas || !lienzo) {
    return;
  }

  const numero = estado.paginaActual;
  const turno = ++estado.turnoRender;

  if (estado.tareaRender) {
    const anterior = estado.tareaRender;
    estado.tareaRender = null;

    try {
      anterior.cancel();
    } catch {
      /* la tarea ya terminó */
    }

    try {
      await anterior.promise;
    } catch {
      /* cancelación esperada */
    }
  }

  if (!estado.pdf || turno !== estado.turnoRender || sesion !== estado.sesion) return;

  lienzo.setAttribute('aria-busy', 'true');

  try {
    const pagina = await estado.pdf.getPage(numero);

    if (!estado.pdf || turno !== estado.turnoRender || sesion !== estado.sesion) return;

    const vistaBase = pagina.getViewport({ scale: 1 });
    const anchoContenedor = Math.max(
      180,
      Math.floor(paginaContenedor?.clientWidth || lienzo.clientWidth || 320)
    );
    const escalaCss = (anchoContenedor * (estado.zoom / 100)) / vistaBase.width;
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
    const viewport = pagina.getViewport({ scale: escalaCss * dpr });
    const ancho = Math.max(1, Math.floor(viewport.width));
    const alto = Math.max(1, Math.floor(viewport.height));

    canvas.width = ancho;
    canvas.height = alto;

    const contexto = canvas.getContext('2d', { alpha: false });

    if (!contexto) {
      throw new Error('Sin contexto 2D para dibujar la página.');
    }

    const tarea = pagina.render({ canvasContext: contexto, canvas, viewport });
    estado.tareaRender = tarea;

    try {
      await tarea.promise;
    } catch (error) {
      if (error?.name !== 'RenderingCancelledException' && turno === estado.turnoRender) {
        throw error;
      }
    } finally {
      if (estado.tareaRender === tarea) estado.tareaRender = null;
    }

    if (turno !== estado.turnoRender || sesion !== estado.sesion) return;

    canvas.setAttribute(
      'aria-label',
      `Página ${numero} de ${estado.totalPaginas} del documento`
    );
    ocultarAviso();
  } catch (error) {
    if (
      error?.name === 'RenderingCancelledException' ||
      turno !== estado.turnoRender ||
      sesion !== estado.sesion
    ) {
      return;
    }

    mostrarAviso(
      'No pudimos mostrar esta página. Prueba con otra página o vuelve a intentarlo.',
      'error'
    );
  } finally {
    if (turno === estado.turnoRender) lienzo.removeAttribute('aria-busy');
  }
}

/* ------------------------------------------------------------------ */
/* Revalidación periódica del acceso                                   */
/* ------------------------------------------------------------------ */

function iniciarRevalidacion() {
  detenerRevalidacion();
  estado.intervalo = window.setInterval(() => {
    if (document.visibilityState === 'visible') revalidar();
  }, INTERVALO_REVALIDACION);
}

async function revalidar() {
  if (!estado.activo || estado.revalidando) return;

  const token = estado.token;
  const id = estado.idPrestamo;

  if (!token || !id) return;

  const sesion = estado.sesion;
  estado.revalidando = true;

  try {
    let respuesta;
    let cuerpo = null;

    try {
      const resultado = await pedirJson(`/api/lectura/${id}`, token);
      respuesta = resultado.respuesta;
      cuerpo = resultado.cuerpo;
    } catch {
      // Sin conexión: se conserva la lectura y se volverá a intentar después.
      return;
    }

    if (sesion !== estado.sesion) return;

    if (respuesta.ok) {
      const datos = cuerpo?.datos;

      if (datos?.prestamo && datos?.libro) {
        estado.metadatos = datos;
        actualizarVigencia(datos.prestamo);
      }

      return;
    }

    if (respuesta.status === 401 || respuesta.status === 403 || respuesta.status === 404) {
      mostrarBloqueo(mapearErrorHttp(cuerpo, respuesta.status));
    }
  } finally {
    estado.revalidando = false;
  }
}

/* ------------------------------------------------------------------ */
/* Flujo principal                                                     */
/* ------------------------------------------------------------------ */

async function iniciarLectura() {
  estado.sesion += 1;
  const sesion = estado.sesion;

  detenerRevalidacion();
  estado.activo = false;
  destruirDocumento();

  if (!estado.idPrestamo) {
    mostrarBloqueo({
      titulo: 'Enlace de lectura incompleto',
      mensaje: 'El enlace no incluye un préstamo válido.',
      detalle:
        'Abre el lector desde tu consulta de préstamo con tu cédula y tu código para obtener un enlace vigente.'
    });
    return;
  }

  if (!estado.token || estado.token.length < 20) {
    mostrarBloqueo({
      titulo: 'Enlace de lectura no válido',
      mensaje: 'Se requiere un enlace de lectura válido para acceder al libro.',
      detalle: 'Consulta tu préstamo con tu cédula y tu código para generar un enlace nuevo.'
    });
    return;
  }

  mostrarPanel('cargando');
  if (textoCargando) textoCargando.textContent = 'Verificando el acceso al préstamo…';

  let respuestaMeta;

  try {
    respuestaMeta = await pedirJson(`/api/lectura/${estado.idPrestamo}`, estado.token);
  } catch {
    if (sesion !== estado.sesion) return;
    mostrarBloqueo({
      titulo: 'No pudimos conectar con el servidor',
      mensaje:
        'Revisa tu conexión e inténtalo de nuevo. Tu enlace de lectura sigue guardado en esta pestaña.',
      transitorio: true
    });
    return;
  }

  if (sesion !== estado.sesion) return;

  if (!respuestaMeta.respuesta.ok) {
    mostrarBloqueo(mapearErrorHttp(respuestaMeta.cuerpo, respuestaMeta.respuesta.status));
    return;
  }

  const datos = respuestaMeta.cuerpo?.datos;

  if (!datos?.prestamo || !datos?.libro) {
    mostrarBloqueo({
      titulo: 'No pudimos verificar tu acceso',
      mensaje: 'La respuesta del servidor no es válida. Inténtalo de nuevo en unos momentos.',
      transitorio: true
    });
    return;
  }

  estado.metadatos = datos;
  estado.codigoPrestamo = datos.prestamo.codigo ?? estado.codigoPrestamo;
  aplicarMetadatos(datos);

  if (textoCargando) textoCargando.textContent = 'Cargando el documento digital…';

  let listo = false;

  try {
    listo = await cargarDocumento(sesion);
  } catch (error) {
    if (sesion !== estado.sesion) return;

    if (error instanceof ErrorLectura) {
      mostrarBloqueo(error.info);
    } else {
      mostrarBloqueo({
        titulo: 'No pudimos preparar el documento',
        mensaje: 'Ocurrió un problema al preparar el visor. Inténtalo de nuevo.',
        transitorio: true
      });
    }

    return;
  }

  if (!listo || sesion !== estado.sesion || !estado.pdf) return;

  estado.activo = true;
  estado.paginaActual = 1;
  aplicarZoom(100, { rerender: false });
  actualizarIndicadorPagina();
  mostrarPanel('lector');
  iniciarRevalidacion();
  await renderizarPagina(sesion);
}

function cerrarLectura() {
  mostrarBloqueo({
    titulo: 'Lectura cerrada',
    mensaje:
      'Cerraste la sesión de lectura. El documento se borró de esta pestaña y el enlace ya no está en la dirección.',
    detalle:
      'Para seguir leyendo, consulta tu préstamo con tu cédula y tu código: se generará un enlace nuevo.'
  });
}

/* ------------------------------------------------------------------ */
/* Eventos                                                             */
/* ------------------------------------------------------------------ */

if (botonAnterior) {
  botonAnterior.addEventListener('click', () => irAPagina(estado.paginaActual - 1));
}

if (botonSiguiente) {
  botonSiguiente.addEventListener('click', () => irAPagina(estado.paginaActual + 1));
}

for (const boton of botonesZoom) {
  boton.addEventListener('click', () => aplicarZoom(Number(boton.dataset.zoom)));
}

if (botonCerrar) botonCerrar.addEventListener('click', cerrarLectura);

if (botonReintentar) {
  botonReintentar.addEventListener('click', () => {
    iniciarLectura();
  });
}

document.addEventListener('keydown', (evento) => {
  if (!estado.activo || evento.defaultPrevented || evento.altKey || evento.ctrlKey || evento.metaKey) {
    return;
  }

  const objetivo = evento.target;

  if (objetivo instanceof HTMLElement) {
    if (objetivo.isContentEditable) return;
    if (objetivo.tagName === 'INPUT' || objetivo.tagName === 'TEXTAREA' || objetivo.tagName === 'SELECT') {
      return;
    }
  }

  if (evento.key === 'ArrowLeft') {
    evento.preventDefault();
    irAPagina(estado.paginaActual - 1);
  } else if (evento.key === 'ArrowRight') {
    evento.preventDefault();
    irAPagina(estado.paginaActual + 1);
  } else if (evento.key === '+' || evento.key === '=') {
    evento.preventDefault();
    cambiarZoom(1);
  } else if (evento.key === '-' || evento.key === '_') {
    evento.preventDefault();
    cambiarZoom(-1);
  } else if (evento.key === '0') {
    evento.preventDefault();
    aplicarZoom(100);
  }
});

let temporizadorResize = null;

window.addEventListener('resize', () => {
  if (!estado.activo || !estado.pdf) return;

  window.clearTimeout(temporizadorResize);
  temporizadorResize = window.setTimeout(() => {
    if (estado.activo && estado.pdf) renderizarPagina(estado.sesion);
  }, 160);
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') revalidar();
});

window.addEventListener('pageshow', (evento) => {
  if (evento.persisted) revalidar();
});

iniciarLectura();
