import {
  PORTADA_PROVISIONAL,
  consultarApi,
  crearElemento,
  formatearNumero,
  pluralizar
} from './comun.js';
import {
  crearListaReglas,
  estadoPrestamo,
  formatearFecha,
  generarSolicitudId,
  mensajeLectura,
  textoDiasRestantes
} from './prestamos-comun.js';

const formulario = document.querySelector('[data-form-solicitud]');
const panelFormulario = document.querySelector('[data-panel-formulario]');
const resultado = document.querySelector('[data-resultado]');
const alerta = document.querySelector('[data-error-solicitud]');
const botonEnviar = document.querySelector('[data-enviar-solicitud]');
const campoCedula = document.querySelector('#solicitud-cedula');
const campoCurso = document.querySelector('[data-curso]');
const campoNombres = document.querySelector('#solicitud-nombres');
const campoApellidos = document.querySelector('#solicitud-apellidos');
const campoLibro = document.querySelector('[data-libro]');
const campoDias = document.querySelector('[data-dias]');
const ayudaDias = document.querySelector('[data-ayuda-dias]');
const contenedorReglas = document.querySelector('[data-reglas]');
const preview = document.querySelector('[data-libro-preview]');
const previewPortada = document.querySelector('[data-libro-portada]');
const previewTitulo = document.querySelector('[data-libro-titulo]');
const previewMeta = document.querySelector('[data-libro-meta]');
const previewEstado = document.querySelector('[data-libro-estado]');

const idLibroParametro = (() => {
  const valor = new URLSearchParams(window.location.search).get('libro') ?? '';
  return /^\d+$/.test(valor) && Number(valor) >= 1 ? valor : '';
})();

const estado = {
  solicitudId: generarSolicitudId(),
  reglas: null,
  libros: new Map(),
  enviando: false,
  turnoLibros: 0
};

function crearOpcion(valor, texto, { deshabilitada = false, seleccionada = false } = {}) {
  const opcion = document.createElement('option');
  opcion.value = valor;
  opcion.textContent = texto;
  if (deshabilitada) opcion.disabled = true;
  if (seleccionada) opcion.selected = true;
  return opcion;
}

function mostrarAlerta(mensaje) {
  if (!alerta) return;
  alerta.textContent = mensaje;
  alerta.hidden = false;
}

function ocultarAlerta() {
  if (!alerta) return;
  alerta.hidden = true;
  alerta.textContent = '';
}

/* ------------------------------------------------------------------ */
/* Reglas vigentes                                                     */
/* ------------------------------------------------------------------ */

function aplicarReglas(reglas) {
  const diasMaximo = Math.max(1, Number(reglas?.diasPrestamo) || 7);

  if (campoDias) {
    campoDias.max = String(diasMaximo);
    const actual = Number(campoDias.value);

    if (!Number.isInteger(actual) || actual < 1 || actual > diasMaximo) {
      campoDias.value = String(diasMaximo);
    }
  }

  if (ayudaDias) {
    ayudaDias.textContent = `Puedes elegir entre 1 y ${formatearNumero(diasMaximo)} ${pluralizar(diasMaximo, 'día', 'días')} según las reglas vigentes.`;
  }
}

function mostrarErrorReglas() {
  if (!contenedorReglas) return;

  const aviso = crearElemento('div', 'aviso');
  aviso.append(
    crearElemento('p', '', 'No se pudieron cargar las reglas de préstamo en este momento.')
  );
  const boton = crearElemento('button', 'boton boton--pequeno boton--fantasma', 'Reintentar');
  boton.type = 'button';
  boton.addEventListener('click', () => cargarReglas());
  aviso.append(boton);
  contenedorReglas.replaceChildren(aviso);
}

async function cargarReglas() {
  try {
    const { datos } = await consultarApi('/api/inicio');
    estado.reglas = datos.reglas ?? {};
    aplicarReglas(estado.reglas);
    if (contenedorReglas) {
      contenedorReglas.replaceChildren(...crearListaReglas(estado.reglas));
    }
  } catch {
    mostrarErrorReglas();
  }
}

/* ------------------------------------------------------------------ */
/* Cursos                                                              */
/* ------------------------------------------------------------------ */

async function cargarCursos() {
  if (!campoCurso) return;

  try {
    const { datos } = await consultarApi('/api/cursos');
    const opciones = [
      crearOpcion('', 'Selecciona tu curso', { deshabilitada: true, seleccionada: true })
    ];

    for (const curso of datos) {
      opciones.push(crearOpcion(curso, curso));
    }

    campoCurso.replaceChildren(...opciones);
    campoCurso.disabled = false;
  } catch {
    campoCurso.replaceChildren(
      crearOpcion('', 'No se pudieron cargar los cursos', {
        deshabilitada: true,
        seleccionada: true
      })
    );
  }
}

/* ------------------------------------------------------------------ */
/* Catálogo de libros                                                  */
/* ------------------------------------------------------------------ */

function actualizarPreview() {
  if (!preview || !campoLibro) return;

  const libro = estado.libros.get(campoLibro.value);

  if (!libro) {
    preview.hidden = true;
    return;
  }

  if (previewPortada) {
    previewPortada.dataset.respaldo = '';
    previewPortada.src = libro.portada || PORTADA_PROVISIONAL;
    previewPortada.alt = `Portada de ${libro.titulo}`;
  }

  if (previewTitulo) previewTitulo.textContent = libro.titulo;

  if (previewMeta) {
    previewMeta.textContent = [libro.autor || 'Autor no registrado', libro.categoria?.nombre]
      .filter(Boolean)
      .join(' · ');
  }

  if (previewEstado) {
    const disponibles = Number(libro.ejemplaresDisponibles) || 0;
    const hay = disponibles > 0;
    previewEstado.className = `estado ${hay ? 'estado--disponible' : 'estado--agotado'}`;
    previewEstado.textContent = hay
      ? `${formatearNumero(disponibles)} ${pluralizar(disponibles, 'ejemplar disponible', 'ejemplares disponibles')}`
      : 'Sin ejemplares disponibles';
  }

  preview.hidden = false;
}

if (previewPortada) {
  previewPortada.addEventListener('error', () => {
    if (previewPortada.dataset.respaldo === 'true') return;
    previewPortada.dataset.respaldo = 'true';
    previewPortada.src = PORTADA_PROVISIONAL;
  });
}

async function obtenerTodosLosLibros() {
  const libros = [];
  let pagina = 1;
  let haySiguiente = true;

  while (haySiguiente && pagina <= 20) {
    const respuesta = await consultarApi(`/api/libros?orden=titulo&limite=50&pagina=${pagina}`);
    libros.push(...(respuesta.datos ?? []));
    haySiguiente = Boolean(respuesta.paginacion?.haySiguiente);
    pagina += 1;
  }

  return libros;
}

async function cargarLibros({ preseleccionar = null, avisarSiFalta = false } = {}) {
  if (!campoLibro) return;

  const turno = ++estado.turnoLibros;
  campoLibro.disabled = true;
  campoLibro.replaceChildren(
    crearOpcion('', 'Cargando catálogo…', { deshabilitada: true, seleccionada: true })
  );
  if (preview) preview.hidden = true;

  try {
    let libros = await obtenerTodosLosLibros();
    if (turno !== estado.turnoLibros) return;

    if (preseleccionar && !libros.some((libro) => String(libro.id) === String(preseleccionar))) {
      try {
        const { datos } = await consultarApi(
          `/api/libros/${encodeURIComponent(preseleccionar)}`
        );

        if (datos && String(datos.id) === String(preseleccionar)) {
          libros = [datos, ...libros];
        }
      } catch (error) {
        if (avisarSiFalta) {
          mostrarAlerta(
            error?.estado === 404
              ? 'El libro seleccionado ya no está disponible en el catálogo. Elige otro título.'
              : 'No pudimos cargar el libro seleccionado. Elige otro título de la lista.'
          );
        }
      }

      if (turno !== estado.turnoLibros) return;
    }

    estado.libros = new Map(libros.map((libro) => [String(libro.id), libro]));

    const opciones = [
      crearOpcion('', 'Selecciona un libro', { deshabilitada: true, seleccionada: true })
    ];

    for (const libro of libros) {
      const disponibles = Number(libro.ejemplaresDisponibles) || 0;
      const disponibilidad =
        disponibles > 0
          ? `${formatearNumero(disponibles)} ${pluralizar(disponibles, 'disponible', 'disponibles')}`
          : 'sin ejemplares disponibles';
      opciones.push(
        crearOpcion(
          String(libro.id),
          `${libro.titulo} — ${libro.autor || 'Autor no registrado'} (${disponibilidad})`
        )
      );
    }

    campoLibro.replaceChildren(...opciones);
    campoLibro.disabled = false;

    if (preseleccionar && estado.libros.has(String(preseleccionar))) {
      campoLibro.value = String(preseleccionar);
    }

    actualizarPreview();
  } catch {
    if (turno !== estado.turnoLibros) return;
    campoLibro.replaceChildren(
      crearOpcion('', 'No se pudo cargar el catálogo', {
        deshabilitada: true,
        seleccionada: true
      })
    );
    mostrarAlerta(
      'No pudimos cargar la lista de libros. Recarga la página o inténtalo de nuevo en unos momentos.'
    );
  }
}

/* ------------------------------------------------------------------ */
/* Envío de la solicitud                                               */
/* ------------------------------------------------------------------ */

function construirCuerpo() {
  const cuerpo = {
    solicitudId: estado.solicitudId,
    cedula: (campoCedula?.value ?? '').trim(),
    nombres: (campoNombres?.value ?? '').trim(),
    apellidos: (campoApellidos?.value ?? '').trim(),
    curso: campoCurso?.value ?? '',
    libroId: Number(campoLibro?.value)
  };

  const diasTexto = (campoDias?.value ?? '').trim();
  if (diasTexto) cuerpo.dias = Number(diasTexto);

  return cuerpo;
}

function agregarDato(lista, etiqueta, valor) {
  const bloque = crearElemento('div', 'resultado-dato');
  bloque.append(crearElemento('dt', '', etiqueta), crearElemento('dd', '', valor));
  lista.append(bloque);
}

function crearBloqueLectura(lectura, prestamo) {
  const disponible =
    lectura?.disponible === true &&
    typeof lectura?.url === 'string' &&
    lectura.url.length > 0;

  const bloque = crearElemento(
    'div',
    `resultado-lectura ${disponible ? 'resultado-lectura--disponible' : 'resultado-lectura--bloqueada'}`
  );

  bloque.append(
    crearElemento(
      'p',
      'resultado-lectura__titulo',
      disponible ? 'Lectura digital disponible' : 'Lectura digital'
    ),
    crearElemento(
      'p',
      'resultado-lectura__texto',
      disponible
        ? 'Tu enlace de lectura es personal y está vinculado a este préstamo. Funciona mientras el préstamo siga vigente; si consultas el préstamo de nuevo, se generará un enlace nuevo.'
        : mensajeLectura(lectura?.motivo)
    )
  );

  const acciones = crearElemento('div', 'resultado-lectura__acciones');

  if (disponible) {
    const enlace = crearElemento('a', 'boton boton--pequeno', 'Leer libro');
    enlace.href = lectura.url;
    enlace.target = '_blank';
    enlace.rel = 'noopener';
    const icono = crearElemento('span', '', '↗');
    icono.setAttribute('aria-hidden', 'true');
    enlace.append(' ', icono);
    acciones.append(enlace);
  } else if (lectura?.motivo === 'SOLICITUD_REPETIDA') {
    const enlace = crearElemento('a', 'boton boton--pequeno', 'Consultar mi préstamo');
    enlace.href = `/pages/consulta-prestamo?codigo=${encodeURIComponent(prestamo.codigo)}`;
    acciones.append(enlace);
  }

  if (acciones.childElementCount > 0) bloque.append(acciones);
  return bloque;
}

function reiniciarFormulario() {
  if (!formulario) return;

  formulario.reset();
  estado.solicitudId = generarSolicitudId();
  ocultarAlerta();

  if (resultado) {
    resultado.hidden = true;
    resultado.replaceChildren();
  }

  if (panelFormulario) panelFormulario.hidden = false;
  if (preview) preview.hidden = true;
  if (estado.reglas) aplicarReglas(estado.reglas);

  cargarLibros();
  campoCedula?.focus();
}

function mostrarResultado(datos) {
  if (!resultado) return;

  const { prestamo, lectura, repetido } = datos;
  const estadoActual = estadoPrestamo(prestamo);
  const fragmento = document.createDocumentFragment();

  const cabecera = crearElemento('div', 'resultado-prestamo__cabecera');
  const bloqueCodigo = crearElemento('div');
  bloqueCodigo.append(
    crearElemento(
      'p',
      'resultado-prestamo__rotulo',
      repetido ? 'Solicitud ya registrada' : 'Solicitud registrada'
    ),
    crearElemento('p', 'resultado-prestamo__codigo', prestamo.codigo)
  );
  cabecera.append(
    bloqueCodigo,
    crearElemento('span', `chip ${estadoActual.clase}`, estadoActual.texto)
  );
  fragmento.append(cabecera);

  const rejilla = crearElemento('div', 'resultado-prestamo__rejilla');

  const portada = crearElemento('div', 'resultado-prestamo__portada');
  const imagen = document.createElement('img');
  imagen.src = prestamo.libro?.portada || PORTADA_PROVISIONAL;
  imagen.alt = `Portada de ${prestamo.libro?.titulo ?? 'el libro'}`;
  imagen.width = 200;
  imagen.height = 300;
  imagen.decoding = 'async';
  imagen.addEventListener(
    'error',
    () => {
      if (imagen.dataset.respaldo === 'true') return;
      imagen.dataset.respaldo = 'true';
      imagen.src = PORTADA_PROVISIONAL;
    },
    { once: true }
  );
  portada.append(imagen);

  const cuerpo = crearElemento('div', 'resultado-prestamo__cuerpo');
  const titulo = crearElemento(
    'h2',
    'resultado-prestamo__titulo',
    prestamo.libro?.titulo ?? 'Libro'
  );
  titulo.id = 'titulo-resultado';
  cuerpo.append(
    titulo,
    crearElemento(
      'p',
      'resultado-prestamo__autor',
      prestamo.libro?.autor || 'Autor no registrado'
    )
  );

  const lista = document.createElement('dl');
  lista.className = 'resultado-prestamo__datos';
  agregarDato(
    lista,
    'Estudiante',
    `${prestamo.estudiante?.nombreCompleto || '—'} · ${prestamo.estudiante?.curso || '—'}`
  );
  agregarDato(lista, 'Ejemplar', prestamo.ejemplar?.codigo || '—');
  agregarDato(lista, 'Fecha de préstamo', formatearFecha(prestamo.fechaPrestamo));
  agregarDato(lista, 'Fecha límite', formatearFecha(prestamo.fechaLimite));
  agregarDato(lista, 'Vigencia', textoDiasRestantes(prestamo));
  const renovaciones = Number(prestamo.renovaciones) || 0;
  agregarDato(
    lista,
    'Renovaciones',
    `${formatearNumero(renovaciones)} ${pluralizar(renovaciones, 'renovación', 'renovaciones')}`
  );
  cuerpo.append(lista);

  rejilla.append(portada, cuerpo);
  fragmento.append(rejilla, crearBloqueLectura(lectura, prestamo));

  const acciones = crearElemento('div', 'prestamo-acciones');
  const botonOtra = crearElemento(
    'button',
    'boton boton--secundario',
    'Hacer otra solicitud'
  );
  botonOtra.type = 'button';
  botonOtra.addEventListener('click', reiniciarFormulario);
  const enlaceConsulta = crearElemento('a', 'boton boton--fantasma', 'Consultar mi préstamo');
  enlaceConsulta.href = `/pages/consulta-prestamo?codigo=${encodeURIComponent(prestamo.codigo)}`;
  acciones.append(botonOtra, enlaceConsulta);
  fragmento.append(acciones);

  resultado.replaceChildren(fragmento);
  resultado.setAttribute('aria-labelledby', 'titulo-resultado');
  resultado.hidden = false;
  if (panelFormulario) panelFormulario.hidden = true;
  resultado.focus();
}

async function enviarSolicitud(evento) {
  evento.preventDefault();
  if (estado.enviando || !formulario) return;

  ocultarAlerta();

  if (!formulario.checkValidity()) {
    formulario.reportValidity();
    return;
  }

  estado.enviando = true;
  formulario.setAttribute('aria-busy', 'true');

  if (botonEnviar) {
    botonEnviar.disabled = true;
    botonEnviar.textContent = 'Enviando solicitud…';
  }

  try {
    const respuesta = await fetch('/api/prestamos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(construirCuerpo())
    });

    let cuerpo = null;

    try {
      cuerpo = await respuesta.json();
    } catch {
      cuerpo = null;
    }

    if (!respuesta.ok) {
      if (cuerpo?.error?.codigo === 'SOLICITUD_CONFLICTIVA') {
        estado.solicitudId = generarSolicitudId();
      }

      mostrarAlerta(
        cuerpo?.error?.mensaje ??
          'No pudimos registrar la solicitud. Revisa tus datos e inténtalo de nuevo.'
      );
      alerta?.focus();
      return;
    }

    mostrarResultado(cuerpo.datos);
  } catch {
    mostrarAlerta(
      'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'
    );
    alerta?.focus();
  } finally {
    estado.enviando = false;
    formulario.removeAttribute('aria-busy');

    if (botonEnviar) {
      botonEnviar.disabled = false;
      botonEnviar.textContent = 'Confirmar solicitud';
    }
  }
}

if (formulario) {
  formulario.addEventListener('submit', enviarSolicitud);
  campoLibro?.addEventListener('change', actualizarPreview);
  campoCedula?.addEventListener('input', () => {
    const limpio = campoCedula.value.replace(/\D/g, '').slice(0, 10);
    if (limpio !== campoCedula.value) campoCedula.value = limpio;
  });

  cargarCursos();
  cargarReglas();
  cargarLibros({
    preseleccionar: idLibroParametro || null,
    avisarSiFalta: Boolean(idLibroParametro)
  });
}
