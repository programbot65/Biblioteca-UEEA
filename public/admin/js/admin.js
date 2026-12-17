/**
 * Panel administrativo de la Biblioteca UEEA.
 * Toda la interfaz se construye con nodos y textContent (nunca innerHTML con
 * datos de la API). Las mutaciones envían el token CSRF de la sesión.
 */

const $ = (selector, raiz = document) => raiz.querySelector(selector);
const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];

const SECCIONES = new Set([
  'resumen',
  'libros',
  'categorias',
  'estudiantes',
  'prestamos',
  'reglas',
  'historial'
]);

const LIMITE_LIBROS = 10;
const LIMITE_ESTUDIANTES = 10;
const LIMITE_PRESTAMOS = 10;
const LIMITE_HISTORIAL = 15;

const TIPOS_PORTADA = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const MAX_PORTADA_BYTES = 5 * 1024 * 1024;

const ETIQUETAS_HISTORIAL = {
  libro_creado: 'Libro creado',
  libro_actualizado: 'Libro actualizado',
  libro_desactivado: 'Libro dado de baja',
  libro_restaurado: 'Libro restaurado',
  libro_eliminado: 'Libro eliminado',
  portada_actualizada: 'Portada actualizada',
  portada_eliminada: 'Portada eliminada',
  documento_actualizado: 'Documento actualizado',
  documento_eliminado: 'Documento eliminado',
  ejemplar_creado: 'Ejemplar creado',
  ejemplar_actualizado: 'Ejemplar actualizado',
  ejemplar_eliminado: 'Ejemplar eliminado',
  categoria_creada: 'Categoría creada',
  categoria_actualizada: 'Categoría actualizada',
  categoria_eliminada: 'Categoría eliminada',
  estudiante_creado: 'Estudiante creado',
  estudiante_actualizado: 'Estudiante actualizado',
  estudiante_eliminado: 'Estudiante eliminado',
  prestamo_creado: 'Préstamo creado',
  prestamo_renovado: 'Préstamo renovado',
  prestamo_devuelto: 'Préstamo devuelto',
  lectura_habilitada: 'Lectura habilitada',
  configuracion_actualizada: 'Reglas actualizadas'
};

const estado = {
  csrfToken: '',
  administrador: null,
  seccion: 'resumen',
  categorias: [],
  cursos: [],
  configuracion: null,
  gestionandoLibro: null,
  detallePrestamo: null,
  paginas: { libros: 1, estudiantes: 1, prestamos: 1, historial: 1 },
  filtros: {
    libros: { q: '', categoria: '', estado: 'todos' },
    estudiantes: { q: '', curso: '' },
    prestamos: { q: '', estado: 'todos' },
    historial: { q: '', tipo: '' }
  }
};

const portadaFormulario = { actual: null, objetoUrl: null, quitar: false };

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function el(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);

  if (clase) nodo.className = clase;
  if (texto !== undefined && texto !== null) nodo.textContent = String(texto);

  return nodo;
}

function campo(formulario, nombre) {
  return formulario.elements.namedItem(nombre);
}

function botonMini(texto, clase, alPulsar, { disabled = false, title } = {}) {
  const boton = el('button', `admin-boton-mini${clase ? ` ${clase}` : ''}`, texto);
  boton.type = 'button';
  if (title) boton.title = title;
  boton.disabled = Boolean(disabled);
  boton.addEventListener('click', alPulsar);
  return boton;
}

function formatearNumero(valor) {
  return new Intl.NumberFormat('es-EC').format(Number(valor) || 0);
}

function formatearFecha(valor) {
  if (!valor) return '—';

  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [anio, mes, dia] = valor.split('-');
    return `${dia}/${mes}/${anio}`;
  }

  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);

  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(fecha);
}

function formatearFechaHora(valor) {
  if (!valor) return '—';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);

  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(fecha);
}

function formatearTamano(bytes) {
  const total = Number(bytes) || 0;
  if (total < 1024) return `${total} B`;
  if (total < 1024 * 1024) return `${(total / 1024).toFixed(1)} KB`;
  return `${(total / (1024 * 1024)).toFixed(2)} MB`;
}

function mostrarError(nodo, mensaje) {
  if (!nodo) return;
  nodo.textContent = mensaje || '';
  nodo.hidden = !mensaje;
}

function abrir(dialogo) {
  if (dialogo && !dialogo.open) dialogo.showModal();
}

function cerrar(dialogo) {
  if (dialogo?.open) dialogo.close();
}

function notificar(mensaje, tipo = 'exito') {
  const contenedor = $('[data-toasts]');
  if (!contenedor) return;

  const aviso = el('div', `admin-toast${tipo === 'error' ? ' admin-toast--error' : ''}`, mensaje);
  aviso.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  contenedor.append(aviso);
  window.setTimeout(() => aviso.remove(), 4800);
}

function manejarErrorCarga(error) {
  if (error?.estado === 401 || error?.codigo === 'NO_AUTENTICADO') return;
  notificar(error?.message ?? 'No se pudo cargar la información.', 'error');
}

async function conBotonOcupado(boton, textoOcupado, accion) {
  const textoOriginal = boton?.textContent ?? '';
  if (boton) {
    boton.disabled = true;
    if (textoOcupado) boton.textContent = textoOcupado;
  }

  try {
    return await accion();
  } finally {
    if (boton) {
      boton.disabled = false;
      boton.textContent = textoOriginal;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Cliente API                                                         */
/* ------------------------------------------------------------------ */

async function interpretarRespuesta(respuesta) {
  let cuerpo = null;

  try {
    cuerpo = await respuesta.json();
  } catch {
    cuerpo = null;
  }

  if (respuesta.status === 401) {
    window.location.replace('/admin/login');
    const error = new Error('Tu sesión expiró. Vuelve a iniciar sesión.');
    error.codigo = 'NO_AUTENTICADO';
    error.estado = 401;
    throw error;
  }

  if (!respuesta.ok) {
    const error = new Error(
      cuerpo?.error?.mensaje ?? 'No se pudo completar la operación. Inténtalo nuevamente.'
    );
    error.codigo = cuerpo?.error?.codigo ?? 'ERROR_HTTP';
    error.estado = respuesta.status;
    throw error;
  }

  return cuerpo;
}

async function api(ruta, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  const mutante = method !== 'GET' && method !== 'HEAD';

  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (mutante && estado.csrfToken) headers['X-CSRF-Token'] = estado.csrfToken;

  let respuesta;

  try {
    respuesta = await fetch(ruta, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    const error = new Error('No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
    error.codigo = 'RED';
    throw error;
  }

  return interpretarRespuesta(respuesta);
}

async function apiArchivo(ruta, formulario, method = 'POST') {
  const headers = { Accept: 'application/json' };
  if (estado.csrfToken) headers['X-CSRF-Token'] = estado.csrfToken;

  let respuesta;

  try {
    respuesta = await fetch(ruta, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      body: formulario
    });
  } catch {
    const error = new Error('No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
    error.codigo = 'RED';
    throw error;
  }

  return interpretarRespuesta(respuesta);
}

/* ------------------------------------------------------------------ */
/* Confirmaciones                                                      */
/* ------------------------------------------------------------------ */

function confirmar({ titulo, texto, aceptar = 'Confirmar', peligro = false }) {
  return new Promise((resolver) => {
    const dialogo = $('#dialogo-confirmar');
    const botonAceptar = $('[data-confirmar-aceptar]', dialogo);

    $('[data-confirmar-titulo]', dialogo).textContent = titulo;
    $('[data-confirmar-texto]', dialogo).textContent = texto;
    botonAceptar.textContent = aceptar;
    botonAceptar.classList.toggle('boton--peligro', Boolean(peligro));

    let resuelto = false;

    const finalizar = (valor) => {
      if (resuelto) return;
      resuelto = true;
      botonAceptar.removeEventListener('click', alAceptar);
      dialogo.removeEventListener('close', alCerrar);
      cerrar(dialogo);
      resolver(valor);
    };

    const alAceptar = () => finalizar(true);
    const alCerrar = () => finalizar(false);

    botonAceptar.addEventListener('click', alAceptar);
    dialogo.addEventListener('close', alCerrar);
    abrir(dialogo);
  });
}

/* ------------------------------------------------------------------ */
/* Paginación y tablas                                                 */
/* ------------------------------------------------------------------ */

function filaVacia(tbody, mensaje, columnas) {
  const fila = el('tr');
  const celda = el('td', 'admin-tabla__vacio', mensaje);
  celda.colSpan = columnas;
  fila.append(celda);
  tbody.append(fila);
}

function renderizarPaginacion(contenedor, paginacion, alCambiar) {
  if (!contenedor) return;
  contenedor.replaceChildren();

  if (!paginacion) return;

  const total = Number(paginacion.total) || 0;
  const paginas = Number(paginacion.paginas) || 0;

  if (paginas <= 1) {
    contenedor.append(el('p', '', `${formatearNumero(total)} ${total === 1 ? 'registro' : 'registros'}`));
    return;
  }

  const info = el(
    'p',
    '',
    `Página ${formatearNumero(paginacion.pagina)} de ${formatearNumero(paginas)} · ${formatearNumero(total)} registros`
  );
  const botones = el('div', 'admin-paginacion__botones');
  botones.append(
    botonMini('← Anterior', '', () => alCambiar(paginacion.pagina - 1), {
      disabled: !paginacion.hayAnterior
    }),
    botonMini('Siguiente →', '', () => alCambiar(paginacion.pagina + 1), {
      disabled: !paginacion.haySiguiente
    })
  );

  contenedor.append(info, botones);
}

function chipPrestamo(prestamo) {
  if (prestamo.estado === 'devuelto') {
    return el('span', 'admin-chip admin-chip--devuelto', 'Devuelto');
  }

  if (prestamo.vencido) {
    return el('span', 'admin-chip admin-chip--vencido', 'Vencido');
  }

  return el('span', 'admin-chip admin-chip--vigente', 'Vigente');
}

function chipEstadoEjemplar(estadoEjemplar) {
  const etiquetas = {
    disponible: 'Disponible',
    prestado: 'Prestado',
    mantenimiento: 'Mantenimiento',
    baja: 'Baja'
  };
  const clases = {
    disponible: 'disponible',
    prestado: 'prestado',
    mantenimiento: 'mantenimiento',
    baja: 'baja'
  };

  return el(
    'span',
    `admin-chip admin-chip--${clases[estadoEjemplar] ?? 'neutro'}`,
    etiquetas[estadoEjemplar] ?? estadoEjemplar
  );
}

function textoDiasRestantes(prestamo) {
  if (prestamo.estado !== 'activo') return '';

  const dias = Number(prestamo.diasRestantes);

  if (!Number.isFinite(dias)) return '';

  if (dias < 0) {
    const atraso = Math.abs(dias);
    return `Vencido hace ${atraso} ${atraso === 1 ? 'día' : 'días'}`;
  }

  if (dias === 0) return 'Vence hoy';
  return `Quedan ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

/* ------------------------------------------------------------------ */
/* Sección: Resumen                                                    */
/* ------------------------------------------------------------------ */

function crearEstadistica(clave, rotulo, valor, detalle) {
  const tarjeta = el('article', 'admin-estadistica');
  tarjeta.dataset.estadistica = clave;

  const valorNodo = el('span', 'admin-estadistica__valor', formatearNumero(valor));
  valorNodo.dataset.valor = String(Number(valor) || 0);

  tarjeta.append(
    el('p', 'admin-estadistica__rotulo', rotulo),
    valorNodo,
    el('span', 'admin-estadistica__detalle', detalle)
  );

  return tarjeta;
}

function renderizarResumen(datos) {
  const contenedor = $('[data-resumen-estadisticas]');
  if (contenedor) {
    const prestamos = datos.prestamos ?? {};
    contenedor.replaceChildren(
      crearEstadistica('librosActivos', 'Libros activos', datos.librosActivos, `${formatearNumero(datos.librosTotales)} en total`),
      crearEstadistica('ejemplaresDisponibles', 'Ejemplares disponibles', datos.ejemplaresDisponibles, `${formatearNumero(datos.ejemplaresTotales)} ejemplares activos`),
      crearEstadistica('ejemplaresPrestados', 'Ejemplares prestados', datos.ejemplaresPrestados, `${formatearNumero(datos.ejemplaresMantenimiento)} en mantenimiento`),
      crearEstadistica('prestamosActivos', 'Préstamos activos', prestamos.activos, `${formatearNumero(prestamos.vigentes)} vigentes · ${formatearNumero(prestamos.vencidos)} vencidos`),
      crearEstadistica('prestamosDevueltos', 'Préstamos devueltos', prestamos.devueltos, `${formatearNumero(prestamos.total)} préstamos registrados`),
      crearEstadistica('estudiantes', 'Estudiantes', datos.estudiantes, 'registrados en la biblioteca'),
      crearEstadistica('categorias', 'Categorías', datos.categorias, 'activas en el catálogo'),
      crearEstadistica('documentosDigitales', 'Documentos digitales', datos.documentosDigitales, `${formatearNumero(datos.portadasRegistradas)} portadas registradas`)
    );
  }

  const fecha = $('[data-resumen-fecha]');
  if (fecha) fecha.textContent = formatearFecha(datos.fecha);

  const lista = $('[data-resumen-reglas]');
  const reglas = datos.reglas ?? {};

  if (lista) {
    const elementos = [
      ['Máximo de préstamos activos', `${formatearNumero(reglas.maxLibrosPorEstudiante)} por estudiante`],
      ['Plazo de préstamo', `${formatearNumero(reglas.diasPrestamo)} días`],
      [
        'Renovaciones',
        reglas.renovacionPermitida
          ? `Hasta ${formatearNumero(reglas.maxRenovaciones)} de ${formatearNumero(reglas.diasRenovacion)} días`
          : 'No permitidas'
      ],
      [
        'Préstamos vencidos',
        reglas.bloquearVencidos ? 'Bloquean nuevas solicitudes' : 'No bloquean nuevas solicitudes'
      ]
    ];

    lista.replaceChildren(
      ...elementos.map(([rotulo, valor]) => {
        const item = el('li');
        item.append(el('span', '', rotulo), el('strong', '', valor));
        return item;
      })
    );
  }
}

async function cargarResumen() {
  const { datos } = await api('/api/admin/resumen');
  renderizarResumen(datos);
}

/* ------------------------------------------------------------------ */
/* Sección: Categorías                                                 */
/* ------------------------------------------------------------------ */

function actualizarSelectCategoriasFiltro(categorias) {
  const select = $('[data-libros-categoria]');
  if (!select) return;

  const actual = estado.filtros.libros.categoria;
  select.replaceChildren(
    new Option('Todas las categorías', ''),
    ...categorias.map((categoria) => new Option(categoria.nombre, String(categoria.id)))
  );
  select.value = categorias.some((categoria) => String(categoria.id) === String(actual)) ? String(actual) : '';
}

async function cargarCategorias() {
  const { datos } = await api('/api/admin/categorias');
  estado.categorias = datos;
  actualizarSelectCategoriasFiltro(datos);

  const tbody = $('[data-tabla-categorias]');
  if (!tbody) return;
  tbody.replaceChildren();

  if (!datos.length) {
    filaVacia(tbody, 'Todavía no hay categorías registradas. Crea la primera para empezar a organizar el catálogo.', 5);
    return;
  }

  for (const categoria of datos) {
    const fila = el('tr');
    const celdaNombre = el('td');
    celdaNombre.append(el('strong', '', categoria.nombre));
    fila.append(
      celdaNombre,
      el('td', '', categoria.descripcion || '—'),
      el('td', '', formatearNumero(categoria.cantidadLibrosActivos)),
      el('td', '', formatearNumero(categoria.cantidadLibros))
    );

    const celdaAcciones = el('td');
    const acciones = el('div', 'admin-tabla__acciones');
    acciones.append(
      botonMini('Editar', '', () => abrirDialogoCategoria(categoria)),
      botonMini('Eliminar', 'admin-boton-mini--peligro', () => eliminarCategoria(categoria))
    );
    celdaAcciones.append(acciones);
    fila.append(celdaAcciones);
    tbody.append(fila);
  }
}

function abrirDialogoCategoria(categoria = null) {
  const dialogo = $('#dialogo-categoria');
  const formulario = $('[data-form-categoria]', dialogo);
  formulario.reset();
  campo(formulario, 'id').value = categoria?.id ?? '';
  campo(formulario, 'nombre').value = categoria?.nombre ?? '';
  campo(formulario, 'descripcion').value = categoria?.descripcion ?? '';
  $('[data-titulo-dialogo-categoria]', dialogo).textContent = categoria ? 'Editar categoría' : 'Nueva categoría';
  mostrarError($('[data-error-categoria]', dialogo), '');
  abrir(dialogo);
  campo(formulario, 'nombre').focus();
}

async function eliminarCategoria(categoria) {
  const confirmado = await confirmar({
    titulo: 'Eliminar categoría',
    texto: `¿Eliminar la categoría «${categoria.nombre}»? Solo es posible si no tiene libros asociados.`,
    aceptar: 'Eliminar',
    peligro: true
  });

  if (!confirmado) return;

  try {
    await api(`/api/admin/categorias/${categoria.id}`, { method: 'DELETE' });
    notificar('Categoría eliminada.');
    await cargarCategorias();
  } catch (error) {
    notificar(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/* Sección: Libros                                                     */
/* ------------------------------------------------------------------ */

function renderizarTablaLibros(libros) {
  const tbody = $('[data-tabla-libros]');
  if (!tbody) return;
  tbody.replaceChildren();

  if (!libros.length) {
    filaVacia(tbody, 'No se encontraron libros con los filtros seleccionados.', 6);
    return;
  }

  for (const libro of libros) {
    const fila = el('tr');

    const celdaTitulo = el('td');
    if (libro.portada) {
      const miniatura = el('img', 'admin-tabla__portada');
      miniatura.src = libro.portada;
      miniatura.alt = '';
      miniatura.loading = 'lazy';
      celdaTitulo.append(miniatura);
    }
    celdaTitulo.append(
      el('strong', '', libro.titulo),
      el('small', '', `${libro.autor} · ${libro.codigo}`)
    );
    fila.append(celdaTitulo);

    fila.append(el('td', '', libro.categoria?.nombre ?? 'Sin categoría'));

    const celdaEjemplares = el('td');
    const total = Number(libro.ejemplares?.total) || 0;
    celdaEjemplares.append(
      el('strong', '', `${formatearNumero(libro.ejemplares?.disponibles ?? 0)} disp. / ${formatearNumero(total)}`),
      el(
        'small',
        '',
        `${formatearNumero(libro.ejemplares?.prestados ?? 0)} prestados · ${formatearNumero(libro.ejemplares?.mantenimiento ?? 0)} mant.`
      )
    );
    fila.append(celdaEjemplares);

    const celdaDigital = el('td');
    if (libro.documento) {
      celdaDigital.append(el('span', 'admin-chip admin-chip--exito', 'PDF'));
    } else {
      celdaDigital.textContent = '—';
    }
    fila.append(celdaDigital);

    const celdaEstado = el('td');
    celdaEstado.append(
      libro.activo
        ? el('span', 'admin-chip admin-chip--activo', 'Activo')
        : el('span', 'admin-chip admin-chip--inactivo', 'Inactivo')
    );
    fila.append(celdaEstado);

    const celdaAcciones = el('td');
    const acciones = el('div', 'admin-tabla__acciones');
    acciones.append(
      botonMini('Gestionar', '', () => abrirGestionarLibro(libro.id)),
      botonMini('Editar', '', () => abrirDialogoLibro(libro)),
      libro.activo
        ? botonMini('Baja', 'admin-boton-mini--peligro', () => cambiarEstadoLibro(libro, false))
        : botonMini('Restaurar', 'admin-boton-mini--exito', () => cambiarEstadoLibro(libro, true)),
      botonMini('Eliminar', 'admin-boton-mini--peligro', () => eliminarLibro(libro))
    );
    celdaAcciones.append(acciones);
    fila.append(celdaAcciones);

    tbody.append(fila);
  }
}

async function cargarLibros() {
  const filtros = estado.filtros.libros;
  const parametros = new URLSearchParams();

  if (filtros.q) parametros.set('q', filtros.q);
  if (filtros.categoria) parametros.set('categoria', filtros.categoria);
  if (filtros.estado && filtros.estado !== 'todos') parametros.set('estado', filtros.estado);
  parametros.set('pagina', String(estado.paginas.libros));
  parametros.set('limite', String(LIMITE_LIBROS));

  const [categoriasRespuesta, librosRespuesta] = await Promise.all([
    api('/api/admin/categorias'),
    api(`/api/admin/libros?${parametros.toString()}`)
  ]);

  estado.categorias = categoriasRespuesta.datos;
  actualizarSelectCategoriasFiltro(estado.categorias);

  const paginacion = librosRespuesta.paginacion;

  if (
    librosRespuesta.datos.length === 0 &&
    paginacion.paginas > 0 &&
    estado.paginas.libros > paginacion.paginas
  ) {
    estado.paginas.libros = paginacion.paginas;
    return cargarLibros();
  }

  renderizarTablaLibros(librosRespuesta.datos);
  renderizarPaginacion($('[data-paginacion-libros]'), paginacion, (pagina) => {
    estado.paginas.libros = pagina;
    cargarLibros().catch(manejarErrorCarga);
  });
}

function liberarPreviaPortada() {
  if (!portadaFormulario.objetoUrl) return;
  URL.revokeObjectURL(portadaFormulario.objetoUrl);
  portadaFormulario.objetoUrl = null;
}

function refrescarPreviaPortada() {
  const dialogo = $('#dialogo-libro');
  if (!dialogo) return;

  const imagen = $('[data-portada-previa]', dialogo);
  const vacia = $('[data-portada-vacia]', dialogo);
  const boton = $('[data-quitar-portada-form]', dialogo);
  const url = portadaFormulario.objetoUrl || (portadaFormulario.quitar ? null : portadaFormulario.actual);

  if (url) {
    imagen.src = url;
    imagen.hidden = false;
    vacia.hidden = true;
  } else {
    imagen.removeAttribute('src');
    imagen.hidden = true;
    vacia.hidden = false;
    vacia.textContent =
      portadaFormulario.quitar && portadaFormulario.actual
        ? 'La portada se quitará al guardar'
        : 'Sin portada seleccionada';
  }

  if (boton) boton.disabled = !url && !portadaFormulario.quitar;
}

async function abrirDialogoLibro(libro = null) {
  try {
    const { datos: categorias } = await api('/api/admin/categorias');
    estado.categorias = categorias;

    if (!categorias.length) {
      notificar('Primero crea al menos una categoría para poder registrar libros.', 'error');
      return;
    }

    const dialogo = $('#dialogo-libro');
    const formulario = $('[data-form-libro]', dialogo);
    const selectCategoria = $('[data-campo-categoria]', formulario);

    selectCategoria.replaceChildren(
      ...categorias.map((categoria) => new Option(categoria.nombre, String(categoria.id)))
    );

    formulario.reset();
    campo(formulario, 'id').value = libro?.id ?? '';
    campo(formulario, 'codigo').value = libro?.codigo ?? '';
    campo(formulario, 'titulo').value = libro?.titulo ?? '';
    campo(formulario, 'autor').value = libro?.autor ?? '';
    campo(formulario, 'editorial').value = libro?.editorial ?? '';
    campo(formulario, 'anioPublicacion').value = libro?.anioPublicacion ?? '';
    campo(formulario, 'isbn').value = libro?.isbn ?? '';
    campo(formulario, 'edicion').value = libro?.edicion ?? '';
    campo(formulario, 'paisCiudad').value = libro?.paisCiudad ?? '';
    campo(formulario, 'cdd').value = libro?.cdd ?? '';
    campo(formulario, 'cut').value = libro?.cut ?? '';
    campo(formulario, 'descripcion').value = libro?.descripcion ?? '';
    selectCategoria.value = libro?.categoria?.id
      ? String(libro.categoria.id)
      : String(categorias[0].id);

    liberarPreviaPortada();
    portadaFormulario.actual = libro?.portada ?? null;
    portadaFormulario.quitar = false;
    refrescarPreviaPortada();

    $('[data-titulo-dialogo-libro]', dialogo).textContent = libro ? 'Editar libro' : 'Nuevo libro';
    mostrarError($('[data-error-libro]', dialogo), '');
    abrir(dialogo);
    campo(formulario, 'codigo').focus();
  } catch (error) {
    manejarErrorCarga(error);
  }
}

async function cambiarEstadoLibro(libro, activo) {
  if (!activo) {
    const confirmado = await confirmar({
      titulo: 'Dar de baja el libro',
      texto: `¿Dar de baja «${libro.titulo}»? Dejará de mostrarse en el catálogo público, pero su historial se conservará.`,
      aceptar: 'Dar de baja',
      peligro: true
    });

    if (!confirmado) return;
  }

  try {
    await api(`/api/admin/libros/${libro.id}/estado`, { method: 'PUT', body: { activo } });
    notificar(activo ? 'Libro restaurado en el catálogo.' : 'Libro dado de baja.');
    await cargarLibros();
  } catch (error) {
    notificar(error.message, 'error');
  }
}

async function eliminarLibro(libro) {
  const confirmado = await confirmar({
    titulo: 'Eliminar libro',
    texto: `¿Eliminar «${libro.titulo}»? Si conserva historial de préstamos se dará de baja lógica; si no tiene historial se borrará definitivamente junto con sus ejemplares y archivos.`,
    aceptar: 'Eliminar',
    peligro: true
  });

  if (!confirmado) return;

  try {
    const { datos } = await api(`/api/admin/libros/${libro.id}`, { method: 'DELETE' });
    notificar(
      datos.accion === 'eliminado'
        ? 'Libro eliminado definitivamente.'
        : 'El libro conserva historial de préstamos: se dio de baja lógica.'
    );
    await cargarLibros();
  } catch (error) {
    notificar(error.message, 'error');
  }
}

/* ---------- Gestionar libro: portada, documento y ejemplares ---------- */

function mostrarErrorGestion(mensaje) {
  mostrarError($('[data-gestionar-error]', $('#dialogo-gestionar-libro')), mensaje);
}

function renderizarEjemplaresGestion(ejemplares) {
  const tbody = $('[data-gestionar-ejemplares]');
  tbody.replaceChildren();

  if (!ejemplares.length) {
    filaVacia(tbody, 'Sin ejemplares registrados. Agrega el primero con el formulario inferior.', 4);
    return;
  }

  for (const ejemplar of ejemplares) {
    const fila = el('tr');

    const celdaCodigo = el('td');
    celdaCodigo.append(el('code', 'admin-tabla__codigo', ejemplar.codigo));
    fila.append(celdaCodigo);

    const celdaEstado = el('td');
    let selectorEstado = null;

    if (ejemplar.prestamoActivo) {
      celdaEstado.append(chipEstadoEjemplar('prestado'));
    } else {
      selectorEstado = document.createElement('select');
      selectorEstado.className = 'admin-select-mini';
      selectorEstado.setAttribute('aria-label', `Estado del ejemplar ${ejemplar.codigo}`);
      for (const [valor, etiqueta] of [
        ['disponible', 'Disponible'],
        ['mantenimiento', 'Mantenimiento'],
        ['baja', 'Baja']
      ]) {
        selectorEstado.append(new Option(etiqueta, valor));
      }
      selectorEstado.value = ejemplar.estado;
      celdaEstado.append(selectorEstado);
    }

    fila.append(celdaEstado);

    const celdaPrestamo = el('td');
    if (ejemplar.prestamoActivo) {
      const activo = ejemplar.prestamoActivo;
      celdaPrestamo.append(
        el('strong', '', activo.estudiante?.nombreCompleto || 'Estudiante'),
        el(
          'small',
          '',
          `Préstamo ${activo.codigo} · vence ${formatearFecha(activo.fechaLimite)}${activo.vencido ? ' (vencido)' : ''}`
        )
      );
    } else {
      celdaPrestamo.textContent = '—';
    }
    fila.append(celdaPrestamo);

    const celdaAcciones = el('td');
    const acciones = el('div', 'admin-tabla__acciones');

    if (ejemplar.prestamoActivo) {
      acciones.append(el('small', '', 'Se libera al registrar la devolución'));
    } else {
      acciones.append(
        botonMini('Guardar estado', 'admin-boton-mini--exito', () =>
          actualizarEjemplar(ejemplar, selectorEstado.value)
        ),
        botonMini('Eliminar', 'admin-boton-mini--peligro', () => eliminarEjemplar(ejemplar))
      );
    }

    celdaAcciones.append(acciones);
    fila.append(celdaAcciones);
    tbody.append(fila);
  }
}

async function cargarGestionarLibro(id) {
  const { datos } = await api(`/api/admin/libros/${id}`);
  estado.gestionandoLibro = datos;

  const dialogo = $('#dialogo-gestionar-libro');
  $('[data-gestionar-titulo]', dialogo).textContent = `${datos.titulo} · ${datos.codigo}`;

  const imagen = $('[data-gestionar-portada]', dialogo);
  const portadaVacia = $('[data-gestionar-portada-vacia]', dialogo);

  if (datos.portada) {
    imagen.src = datos.portada;
    imagen.hidden = false;
    portadaVacia.hidden = true;
  } else {
    imagen.removeAttribute('src');
    imagen.hidden = true;
    portadaVacia.hidden = false;
  }

  $('[data-quitar-portada]', dialogo).disabled = !datos.portada;

  $('[data-gestionar-documento]', dialogo).textContent = datos.documento
    ? `${datos.documento.nombre} · PDF · ${formatearTamano(datos.documento.tamano)}`
    : 'Sin documento registrado.';
  $('[data-quitar-documento]', dialogo).disabled = !datos.documento;

  renderizarEjemplaresGestion(datos.ejemplaresLista ?? []);
  mostrarErrorGestion('');
}

async function refrescarGestion() {
  const libro = estado.gestionandoLibro;
  if (!libro) return;

  await cargarGestionarLibro(libro.id);
  if (estado.seccion === 'libros') {
    cargarLibros().catch(() => {});
  }
}

async function abrirGestionarLibro(id) {
  const dialogo = $('#dialogo-gestionar-libro');
  $('[data-form-portada]', dialogo).reset();
  $('[data-form-documento]', dialogo).reset();
  $('[data-form-ejemplar]', dialogo).reset();
  $('[data-gestionar-ejemplares]', dialogo).replaceChildren();
  $('[data-gestionar-titulo]', dialogo).textContent = 'Cargando libro…';
  estado.gestionandoLibro = null;
  mostrarErrorGestion('');
  abrir(dialogo);

  try {
    await cargarGestionarLibro(id);
  } catch (error) {
    cerrar(dialogo);
    manejarErrorCarga(error);
  }
}

async function actualizarEjemplar(ejemplar, nuevoEstado) {
  if (!estado.gestionandoLibro) return;
  mostrarErrorGestion('');

  try {
    await api(`/api/admin/ejemplares/${ejemplar.id}`, {
      method: 'PUT',
      body: { codigo: ejemplar.codigo, estado: nuevoEstado }
    });
    notificar('Ejemplar actualizado.');
    await refrescarGestion();
  } catch (error) {
    mostrarErrorGestion(error.message);
  }
}

async function eliminarEjemplar(ejemplar) {
  if (!estado.gestionandoLibro) return;

  const confirmado = await confirmar({
    titulo: 'Eliminar ejemplar',
    texto: `¿Eliminar el ejemplar ${ejemplar.codigo}? Solo es posible si no tiene préstamos registrados.`,
    aceptar: 'Eliminar',
    peligro: true
  });

  if (!confirmado) return;

  mostrarErrorGestion('');

  try {
    await api(`/api/admin/ejemplares/${ejemplar.id}`, { method: 'DELETE' });
    notificar('Ejemplar eliminado.');
    await refrescarGestion();
  } catch (error) {
    mostrarErrorGestion(error.message);
  }
}

async function quitarPortada() {
  const libro = estado.gestionandoLibro;
  if (!libro) return;

  const confirmado = await confirmar({
    titulo: 'Quitar portada',
    texto: `¿Quitar la portada de «${libro.titulo}»? El catálogo usará la portada provisional.`,
    aceptar: 'Quitar portada',
    peligro: true
  });

  if (!confirmado) return;

  mostrarErrorGestion('');

  try {
    await api(`/api/admin/libros/${libro.id}/portada`, { method: 'DELETE' });
    notificar('Portada eliminada.');
    await refrescarGestion();
  } catch (error) {
    mostrarErrorGestion(error.message);
  }
}

async function quitarDocumento() {
  const libro = estado.gestionandoLibro;
  if (!libro) return;

  const confirmado = await confirmar({
    titulo: 'Quitar documento digital',
    texto: `¿Quitar el documento digital de «${libro.titulo}»? Los préstamos vigentes ya no podrán abrir el lector.`,
    aceptar: 'Quitar documento',
    peligro: true
  });

  if (!confirmado) return;

  mostrarErrorGestion('');

  try {
    await api(`/api/admin/libros/${libro.id}/documento`, { method: 'DELETE' });
    notificar('Documento digital eliminado.');
    await refrescarGestion();
  } catch (error) {
    mostrarErrorGestion(error.message);
  }
}

/* ------------------------------------------------------------------ */
/* Sección: Estudiantes                                                */
/* ------------------------------------------------------------------ */

async function cargarCursos() {
  if (estado.cursos.length) return estado.cursos;
  const { datos } = await api('/api/cursos');
  estado.cursos = datos;
  return datos;
}

function llenarSelectCursos(select, { incluirTodos = false, etiquetaTodos = 'Todos los cursos' } = {}) {
  if (!select) return;
  const valorActual = select.value;
  const opciones = [
    ...(incluirTodos ? [new Option(etiquetaTodos, '')] : []),
    ...estado.cursos.map((curso) => new Option(curso, curso))
  ];
  select.replaceChildren(...opciones);

  if ([...select.options].some((opcion) => opcion.value === valorActual)) {
    select.value = valorActual;
  }
}

async function cargarEstudiantes() {
  await cargarCursos();
  llenarSelectCursos($('[data-estudiantes-curso]'), { incluirTodos: true });

  const filtros = estado.filtros.estudiantes;
  const parametros = new URLSearchParams();

  if (filtros.q) parametros.set('q', filtros.q);
  if (filtros.curso) parametros.set('curso', filtros.curso);
  parametros.set('pagina', String(estado.paginas.estudiantes));
  parametros.set('limite', String(LIMITE_ESTUDIANTES));

  const respuesta = await api(`/api/admin/estudiantes?${parametros.toString()}`);
  const tbody = $('[data-tabla-estudiantes]');
  tbody.replaceChildren();

  if (!respuesta.datos.length) {
    filaVacia(tbody, 'No hay estudiantes que coincidan con la búsqueda.', 5);
  } else {
    for (const estudiante of respuesta.datos) {
      const fila = el('tr');

      const celdaCedula = el('td');
      celdaCedula.append(el('code', 'admin-tabla__codigo', estudiante.cedula));
      fila.append(celdaCedula);

      const celdaNombre = el('td');
      celdaNombre.append(el('strong', '', estudiante.nombreCompleto));
      fila.append(celdaNombre);

      fila.append(el('td', '', estudiante.curso));

      const celdaPrestamos = el('td');
      celdaPrestamos.append(el('strong', '', `${formatearNumero(estudiante.prestamosActivos)} activos`));
      if (Number(estudiante.prestamosVencidos) > 0) {
        celdaPrestamos.append(
          el('small', '', `${formatearNumero(estudiante.prestamosVencidos)} vencidos`)
        );
      }
      fila.append(celdaPrestamos);

      const celdaAcciones = el('td');
      const acciones = el('div', 'admin-tabla__acciones');
      acciones.append(
        botonMini('Editar', '', () => abrirDialogoEstudiante(estudiante)),
        botonMini('Eliminar', 'admin-boton-mini--peligro', () => eliminarEstudiante(estudiante))
      );
      celdaAcciones.append(acciones);
      fila.append(celdaAcciones);
      tbody.append(fila);
    }
  }

  renderizarPaginacion($('[data-paginacion-estudiantes]'), respuesta.paginacion, (pagina) => {
    estado.paginas.estudiantes = pagina;
    cargarEstudiantes().catch(manejarErrorCarga);
  });
}

async function abrirDialogoEstudiante(estudiante = null) {
  try {
    await cargarCursos();
    const dialogo = $('#dialogo-estudiante');
    const formulario = $('[data-form-estudiante]', dialogo);
    llenarSelectCursos($('[data-campo-curso]', formulario));

    formulario.reset();
    campo(formulario, 'id').value = estudiante?.id ?? '';
    campo(formulario, 'cedula').value = estudiante?.cedula ?? '';
    campo(formulario, 'nombres').value = estudiante?.nombres ?? '';
    campo(formulario, 'apellidos').value = estudiante?.apellidos ?? '';
    campo(formulario, 'curso').value = estudiante?.curso ?? estado.cursos[0] ?? '';

    $('[data-titulo-dialogo-estudiante]', dialogo).textContent = estudiante
      ? 'Editar estudiante'
      : 'Nuevo estudiante';
    mostrarError($('[data-error-estudiante]', dialogo), '');
    abrir(dialogo);
    campo(formulario, 'cedula').focus();
  } catch (error) {
    manejarErrorCarga(error);
  }
}

async function eliminarEstudiante(estudiante) {
  const confirmado = await confirmar({
    titulo: 'Eliminar estudiante',
    texto: `¿Eliminar a ${estudiante.nombreCompleto}? Solo es posible si no tiene préstamos registrados.`,
    aceptar: 'Eliminar',
    peligro: true
  });

  if (!confirmado) return;

  try {
    await api(`/api/admin/estudiantes/${estudiante.id}`, { method: 'DELETE' });
    notificar('Estudiante eliminado.');
    await cargarEstudiantes();
  } catch (error) {
    notificar(error.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/* Sección: Préstamos                                                  */
/* ------------------------------------------------------------------ */

async function cargarPrestamos() {
  const filtros = estado.filtros.prestamos;
  const parametros = new URLSearchParams();

  if (filtros.q) parametros.set('q', filtros.q);
  if (filtros.estado && filtros.estado !== 'todos') parametros.set('estado', filtros.estado);
  parametros.set('pagina', String(estado.paginas.prestamos));
  parametros.set('limite', String(LIMITE_PRESTAMOS));

  const respuesta = await api(`/api/admin/prestamos?${parametros.toString()}`);
  const tbody = $('[data-tabla-prestamos]');
  tbody.replaceChildren();

  if (!respuesta.datos.length) {
    filaVacia(tbody, 'No hay préstamos que coincidan con los filtros seleccionados.', 7);
  } else {
    for (const prestamo of respuesta.datos) {
      const fila = el('tr');

      const celdaCodigo = el('td');
      celdaCodigo.append(el('code', 'admin-tabla__codigo', prestamo.codigo));
      fila.append(celdaCodigo);

      const celdaEstudiante = el('td');
      celdaEstudiante.append(
        el('strong', '', prestamo.estudiante.nombreCompleto),
        el(
          'small',
          '',
          `${prestamo.estudiante.cedula ?? ''} · ${prestamo.estudiante.curso ?? ''}`
        )
      );
      fila.append(celdaEstudiante);

      const celdaLibro = el('td');
      celdaLibro.append(
        el('strong', '', prestamo.libro.titulo),
        el('small', '', `Ejemplar ${prestamo.ejemplar.codigo} · ${prestamo.libro.codigo}`)
      );
      fila.append(celdaLibro);

      const celdaFechas = el('td');
      celdaFechas.append(
        el('strong', '', `${formatearFecha(prestamo.fechaPrestamo)} → ${formatearFecha(prestamo.fechaLimite)}`)
      );
      if (prestamo.estado === 'devuelto' && prestamo.devolucion?.fecha) {
        celdaFechas.append(el('small', '', `Devuelto el ${formatearFecha(prestamo.devolucion.fecha)}`));
      } else {
        const textoDias = textoDiasRestantes(prestamo);
        if (textoDias) celdaFechas.append(el('small', '', textoDias));
      }
      fila.append(celdaFechas);

      const celdaEstado = el('td');
      celdaEstado.append(chipPrestamo(prestamo));
      fila.append(celdaEstado);

      fila.append(el('td', '', formatearNumero(prestamo.renovaciones)));

      const celdaAcciones = el('td');
      const acciones = el('div', 'admin-tabla__acciones');
      acciones.append(botonMini('Ver detalle', '', () => abrirDetallePrestamo(prestamo.id)));
      celdaAcciones.append(acciones);
      fila.append(celdaAcciones);
      tbody.append(fila);
    }
  }

  renderizarPaginacion($('[data-paginacion-prestamos]'), respuesta.paginacion, (pagina) => {
    estado.paginas.prestamos = pagina;
    cargarPrestamos().catch(manejarErrorCarga);
  });
}

async function abrirDialogoPrestamo() {
  const dialogo = $('#dialogo-prestamo');
  const formulario = $('[data-form-prestamo]', dialogo);
  const selectLibro = $('[data-campo-libro]', formulario);

  formulario.reset();
  mostrarError($('[data-error-prestamo]', dialogo), '');

  try {
    const [librosRespuesta, configuracionRespuesta] = await Promise.all([
      api('/api/admin/libros?estado=activos&limite=50'),
      api('/api/admin/configuracion')
    ]);

    if (!librosRespuesta.datos.length) {
      notificar('No hay libros activos registrados. Crea un libro con ejemplares disponibles primero.', 'error');
      return;
    }

    selectLibro.replaceChildren(
      ...librosRespuesta.datos.map((libro) => {
        const disponibles = Number(libro.ejemplares?.disponibles) || 0;
        const opcion = new Option(
          `${libro.titulo} (${libro.codigo}) — ${disponibles} ${disponibles === 1 ? 'disponible' : 'disponibles'}`,
          String(libro.id)
        );
        opcion.disabled = disponibles === 0;
        return opcion;
      })
    );

    const primeraDisponible = [...selectLibro.options].find((opcion) => !opcion.disabled);
    if (!primeraDisponible) {
      notificar('Ningún libro activo tiene ejemplares disponibles en este momento.', 'error');
      return;
    }
    selectLibro.value = primeraDisponible.value;

    const maxDias = Number(configuracionRespuesta.datos.diasPrestamo) || 7;
    const campoDias = campo(formulario, 'dias');
    campoDias.max = String(maxDias);
    campoDias.value = String(maxDias);

    abrir(dialogo);
    campo(formulario, 'cedula').focus();
  } catch (error) {
    manejarErrorCarga(error);
  }
}

function agregarDatoDetalle(lista, etiqueta, valor) {
  const bloque = el('div', 'admin-detalle-dato');
  bloque.append(el('dt', '', etiqueta));

  const dd = el('dd');
  if (valor instanceof Node) {
    dd.append(valor);
  } else {
    dd.textContent = valor;
  }

  bloque.append(dd);
  lista.append(bloque);
}

function renderizarDetallePrestamo(prestamo) {
  const dialogo = $('#dialogo-prestamo-detalle');
  $('[data-detalle-titulo]', dialogo).textContent = `Préstamo ${prestamo.codigo}`;

  const lista = $('[data-detalle-prestamo]', dialogo);
  lista.replaceChildren();

  agregarDatoDetalle(lista, 'Estado', chipPrestamo(prestamo));

  const estudiante = el('span', '', prestamo.estudiante.nombreCompleto);
  estudiante.append(
    el('small', '', `${prestamo.estudiante.cedula ?? ''} · ${prestamo.estudiante.curso ?? ''}`)
  );
  agregarDatoDetalle(lista, 'Estudiante', estudiante);

  const libro = el('span', '', prestamo.libro.titulo);
  libro.append(el('small', '', `${prestamo.libro.codigo} · ${prestamo.libro.autor ?? ''}`));
  agregarDatoDetalle(lista, 'Libro', libro);

  agregarDatoDetalle(lista, 'Ejemplar', prestamo.ejemplar.codigo);
  agregarDatoDetalle(lista, 'Fecha de préstamo', formatearFecha(prestamo.fechaPrestamo));

  const limite = el('span', '', formatearFecha(prestamo.fechaLimite));
  const textoDias = textoDiasRestantes(prestamo);
  if (textoDias) limite.append(el('small', '', textoDias));
  agregarDatoDetalle(lista, 'Fecha límite', limite);

  agregarDatoDetalle(
    lista,
    'Renovaciones',
    `${formatearNumero(prestamo.renovaciones)}${prestamo.renovadoEn ? ` · última: ${formatearFechaHora(prestamo.renovadoEn)}` : ''}`
  );

  agregarDatoDetalle(
    lista,
    'Lectura digital',
    prestamo.lecturaHabilitada
      ? 'Disponible mientras el préstamo siga vigente'
      : 'No disponible'
  );

  if (prestamo.devolucion) {
    const devolucion = el('span', '', formatearFecha(prestamo.devolucion.fecha));
    if (prestamo.devolucion.observaciones) {
      devolucion.append(el('small', '', prestamo.devolucion.observaciones));
    }
    agregarDatoDetalle(lista, 'Devolución', devolucion);
  } else {
    agregarDatoDetalle(lista, 'Devolución', 'Pendiente');
  }

  const aviso = $('[data-detalle-aviso]', dialogo);
  if (prestamo.estado === 'devuelto') {
    aviso.textContent = 'Este préstamo ya fue devuelto y el acceso a la lectura digital quedó revocado.';
    aviso.hidden = false;
  } else if (prestamo.vencido) {
    aviso.textContent = 'El préstamo está vencido: no puede renovarse y el lector digital quedó bloqueado hasta regularizar la devolución.';
    aviso.hidden = false;
  } else {
    aviso.hidden = true;
    aviso.textContent = '';
  }

  const botonRenovar = $('[data-accion-renovar]', dialogo);
  botonRenovar.hidden = prestamo.estado !== 'activo' || prestamo.vencido;

  const formularioDevolucion = $('[data-form-devolucion]', dialogo);
  formularioDevolucion.hidden = prestamo.estado !== 'activo';
  $('[data-accion-devolver]', formularioDevolucion).hidden = prestamo.estado !== 'activo';
  $('[data-accion-devolver]', formularioDevolucion).textContent = 'Registrar devolución';

  mostrarError($('[data-error-detalle]', dialogo), '');
}

async function cargarDetalleActual() {
  const prestamo = estado.detallePrestamo;
  if (!prestamo) return;

  const { datos } = await api(`/api/admin/prestamos/${prestamo.id}`);
  estado.detallePrestamo = datos;
  renderizarDetallePrestamo(datos);
}

async function abrirDetallePrestamo(id) {
  const dialogo = $('#dialogo-prestamo-detalle');
  const formularioDevolucion = $('[data-form-devolucion]', dialogo);
  formularioDevolucion.reset();
  $('[data-detalle-titulo]', dialogo).textContent = 'Cargando préstamo…';
  $('[data-detalle-prestamo]', dialogo).replaceChildren();
  $('[data-detalle-aviso]', dialogo).hidden = true;
  $('[data-accion-renovar]', dialogo).hidden = true;
  formularioDevolucion.hidden = true;
  mostrarError($('[data-error-detalle]', dialogo), '');
  estado.detallePrestamo = null;
  abrir(dialogo);

  try {
    const { datos } = await api(`/api/admin/prestamos/${id}`);
    estado.detallePrestamo = datos;
    renderizarDetallePrestamo(datos);
  } catch (error) {
    cerrar(dialogo);
    manejarErrorCarga(error);
  }
}

/* ------------------------------------------------------------------ */
/* Sección: Reglas                                                     */
/* ------------------------------------------------------------------ */

function aplicarConfiguracionFormulario(configuracion) {
  const formulario = $('[data-form-reglas]');
  if (!formulario) return;

  for (const nombre of ['maxLibrosPorEstudiante', 'diasPrestamo', 'maxRenovaciones', 'diasRenovacion']) {
    const control = campo(formulario, nombre);
    if (control) control.value = String(configuracion[nombre] ?? '');
  }

  for (const nombre of ['renovacionPermitida', 'bloquearVencidos']) {
    const control = campo(formulario, nombre);
    if (control) control.checked = Boolean(configuracion[nombre]);
  }

  const actualizado = $('[data-reglas-actualizado]');
  if (actualizado) {
    actualizado.textContent = configuracion.actualizadoEn
      ? `Última actualización: ${formatearFechaHora(configuracion.actualizadoEn)}`
      : 'Configuración predeterminada sin cambios registrados.';
  }

  mostrarError($('[data-error-reglas]'), '');
}

async function cargarReglas() {
  const { datos } = await api('/api/admin/configuracion');
  estado.configuracion = datos;
  aplicarConfiguracionFormulario(datos);
}

/* ------------------------------------------------------------------ */
/* Sección: Historial                                                  */
/* ------------------------------------------------------------------ */

function etiquetaHistorial(tipo) {
  return (
    ETIQUETAS_HISTORIAL[tipo] ??
    String(tipo ?? '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (letra) => letra.toUpperCase())
  );
}

async function cargarHistorial() {
  const filtros = estado.filtros.historial;
  const parametros = new URLSearchParams();

  if (filtros.q) parametros.set('q', filtros.q);
  if (filtros.tipo) parametros.set('tipo', filtros.tipo);
  parametros.set('pagina', String(estado.paginas.historial));
  parametros.set('limite', String(LIMITE_HISTORIAL));

  const respuesta = await api(`/api/admin/historial?${parametros.toString()}`);

  const selectTipo = $('[data-historial-tipo]');
  if (selectTipo && Array.isArray(respuesta.tipos)) {
    const actual = estado.filtros.historial.tipo;
    selectTipo.replaceChildren(
      new Option('Todos los tipos', ''),
      ...respuesta.tipos.map((tipo) => new Option(etiquetaHistorial(tipo), tipo))
    );
    selectTipo.value = respuesta.tipos.includes(actual) ? actual : '';
  }

  const tbody = $('[data-tabla-historial]');
  tbody.replaceChildren();

  if (!respuesta.datos.length) {
    filaVacia(tbody, 'No hay movimientos que coincidan con los filtros seleccionados.', 4);
  } else {
    for (const movimiento of respuesta.datos) {
      const fila = el('tr');
      fila.append(el('td', '', formatearFechaHora(movimiento.creadoEn)));

      const celdaTipo = el('td');
      celdaTipo.append(el('span', 'admin-chip admin-chip--neutro', etiquetaHistorial(movimiento.tipo)));
      fila.append(celdaTipo);

      const celdaDescripcion = el('td');
      celdaDescripcion.append(el('strong', '', movimiento.descripcion));

      if (movimiento.detalles && typeof movimiento.detalles === 'object') {
        const resumen = Object.entries(movimiento.detalles)
          .filter(([, valor]) => valor !== null && valor !== undefined && typeof valor !== 'object')
          .map(([clave, valor]) => `${clave}: ${valor}`)
          .join(' · ');
        if (resumen) celdaDescripcion.append(el('small', '', resumen));
      }
      fila.append(celdaDescripcion);

      fila.append(
        el('td', '', movimiento.administrador?.nombre || movimiento.administrador?.usuario || 'Sistema')
      );
      tbody.append(fila);
    }
  }

  renderizarPaginacion($('[data-paginacion-historial]'), respuesta.paginacion, (pagina) => {
    estado.paginas.historial = pagina;
    cargarHistorial().catch(manejarErrorCarga);
  });
}

/* ------------------------------------------------------------------ */
/* Navegación y eventos                                                */
/* ------------------------------------------------------------------ */

const CARGADORES = {
  resumen: cargarResumen,
  libros: cargarLibros,
  categorias: cargarCategorias,
  estudiantes: cargarEstudiantes,
  prestamos: cargarPrestamos,
  reglas: cargarReglas,
  historial: cargarHistorial
};

async function activarSeccion(nombre, { actualizarHash = true } = {}) {
  const seccion = SECCIONES.has(nombre) ? nombre : 'resumen';
  estado.seccion = seccion;

  for (const nodo of $$('.admin-seccion')) {
    nodo.hidden = nodo.dataset.seccion !== seccion;
  }

  for (const boton of $$('.admin-menu__boton')) {
    if (boton.dataset.nav === seccion) {
      boton.setAttribute('aria-current', 'true');
    } else {
      boton.removeAttribute('aria-current');
    }
  }

  if (actualizarHash) {
    window.history.replaceState(null, '', `${window.location.pathname}#${seccion}`);
  }

  try {
    await CARGADORES[seccion]();
  } catch (error) {
    manejarErrorCarga(error);
  }
}

function enlazarEventos() {
  /* Navegación lateral */
  for (const boton of $$('.admin-menu__boton')) {
    boton.addEventListener('click', () => {
      activarSeccion(boton.dataset.nav);
    });
  }

  for (const boton of $$('[data-ir]')) {
    boton.addEventListener('click', () => activarSeccion(boton.dataset.ir));
  }

  /* Diálogos: cerrar con botones y con clic en el fondo */
  document.addEventListener('click', (evento) => {
    const botonCerrar = evento.target.closest('[data-cerrar-dialogo]');
    if (botonCerrar) {
      const dialogo = botonCerrar.closest('dialog');
      cerrar(dialogo);
    }
  });

  for (const dialogo of $$('dialog.admin-dialogo')) {
    dialogo.addEventListener('click', (evento) => {
      if (evento.target === dialogo) cerrar(dialogo);
    });
  }

  /* Sesión */
  const botonSalir = $('[data-cerrar-sesion]');
  botonSalir?.addEventListener('click', async () => {
    if (botonSalir.disabled) return;
    botonSalir.disabled = true;

    try {
      await api('/api/admin/logout', { method: 'POST', body: {} });
    } catch {
      // Aunque la sesión ya no exista, volvemos al inicio de sesión.
    }

    window.location.replace('/admin/login');
  });

  /* Resumen */
  $('[data-actualizar-resumen]')?.addEventListener('click', () => {
    cargarResumen().then(() => notificar('Resumen actualizado.')).catch(manejarErrorCarga);
  });

  /* Categorías */
  $('[data-nueva-categoria]')?.addEventListener('click', () => abrirDialogoCategoria());

  const formCategoria = $('[data-form-categoria]');
  formCategoria?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const dialogo = $('#dialogo-categoria');
    const cajaError = $('[data-error-categoria]', dialogo);
    const nombre = campo(formCategoria, 'nombre').value.trim();
    const descripcion = campo(formCategoria, 'descripcion').value.trim();
    const id = campo(formCategoria, 'id').value;

    if (nombre.length < 2) {
      mostrarError(cajaError, 'El nombre de la categoría debe tener al menos 2 caracteres.');
      campo(formCategoria, 'nombre').focus();
      return;
    }

    const boton = $('button[type="submit"]', formCategoria);
    mostrarError(cajaError, '');

    try {
      await conBotonOcupado(boton, 'Guardando…', () =>
        api(id ? `/api/admin/categorias/${id}` : '/api/admin/categorias', {
          method: id ? 'PUT' : 'POST',
          body: { nombre, descripcion }
        })
      );
      cerrar(dialogo);
      notificar(id ? 'Categoría actualizada.' : 'Categoría creada.');
      await cargarCategorias();
    } catch (error) {
      mostrarError(cajaError, error.message);
    }
  });

  /* Libros */
  $('[data-nuevo-libro]')?.addEventListener('click', () => abrirDialogoLibro());

  const inputPortadaLibro = $('[data-form-libro] input[name="portada"]');
  inputPortadaLibro?.addEventListener('change', () => {
    liberarPreviaPortada();
    if (inputPortadaLibro.files?.length) {
      portadaFormulario.quitar = false;
      portadaFormulario.objetoUrl = URL.createObjectURL(inputPortadaLibro.files[0]);
    }
    refrescarPreviaPortada();
  });

  $('[data-quitar-portada-form]')?.addEventListener('click', () => {
    if (inputPortadaLibro?.files?.length) {
      inputPortadaLibro.value = '';
      liberarPreviaPortada();
    } else if (portadaFormulario.actual) {
      portadaFormulario.quitar = !portadaFormulario.quitar;
    }
    refrescarPreviaPortada();
  });

  $('#dialogo-libro')?.addEventListener('close', liberarPreviaPortada);

  const formFiltrosLibros = $('[data-form-filtros-libros]');
  formFiltrosLibros?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    estado.filtros.libros.q = campo(formFiltrosLibros, 'q').value.trim();
    estado.filtros.libros.categoria = campo(formFiltrosLibros, 'categoria').value;
    estado.filtros.libros.estado = campo(formFiltrosLibros, 'estado').value;
    estado.paginas.libros = 1;
    cargarLibros().catch(manejarErrorCarga);
  });

  $('[data-limpiar-filtros-libros]')?.addEventListener('click', () => {
    estado.filtros.libros = { q: '', categoria: '', estado: 'todos' };
    estado.paginas.libros = 1;
    formFiltrosLibros?.reset();
    cargarLibros().catch(manejarErrorCarga);
  });

  const formLibro = $('[data-form-libro]');
  formLibro?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const dialogo = $('#dialogo-libro');
    const cajaError = $('[data-error-libro]', dialogo);
    const id = campo(formLibro, 'id').value;
    const cuerpo = {
      codigo: campo(formLibro, 'codigo').value.trim(),
      titulo: campo(formLibro, 'titulo').value.trim(),
      autor: campo(formLibro, 'autor').value.trim(),
      editorial: campo(formLibro, 'editorial').value.trim(),
      anioPublicacion: campo(formLibro, 'anioPublicacion').value.trim() || null,
      isbn: campo(formLibro, 'isbn').value.trim() || null,
      edicion: campo(formLibro, 'edicion').value.trim() || null,
      paisCiudad: campo(formLibro, 'paisCiudad').value.trim() || null,
      cdd: campo(formLibro, 'cdd').value.trim() || null,
      cut: campo(formLibro, 'cut').value.trim() || null,
      descripcion: campo(formLibro, 'descripcion').value,
      categoriaId: Number(campo(formLibro, 'categoriaId').value)
    };

    if (!cuerpo.codigo || !cuerpo.titulo || !cuerpo.autor || !cuerpo.categoriaId) {
      mostrarError(cajaError, 'Completa código, título, autor y categoría.');
      return;
    }

    const archivoPortada = campo(formLibro, 'portada').files?.[0] ?? null;

    if (archivoPortada && !TIPOS_PORTADA.has(archivoPortada.type)) {
      mostrarError(cajaError, 'La portada debe ser una imagen JPG, PNG, WebP, GIF o AVIF.');
      return;
    }

    if (archivoPortada && archivoPortada.size > MAX_PORTADA_BYTES) {
      mostrarError(cajaError, 'La portada no puede superar los 5 MB.');
      return;
    }

    const boton = $('button[type="submit"]', formLibro);
    mostrarError(cajaError, '');

    try {
      const { datos: libroGuardado } = await conBotonOcupado(boton, 'Guardando…', () =>
        api(id ? `/api/admin/libros/${id}` : '/api/admin/libros', {
          method: id ? 'PUT' : 'POST',
          body: cuerpo
        })
      );

      let errorPortada = '';

      if (archivoPortada) {
        const formularioPortada = new FormData();
        formularioPortada.append('portada', archivoPortada);
        try {
          await apiArchivo(`/api/admin/libros/${libroGuardado.id}/portada`, formularioPortada);
        } catch (error) {
          errorPortada = error.message;
        }
      } else if (portadaFormulario.quitar && portadaFormulario.actual) {
        try {
          await api(`/api/admin/libros/${libroGuardado.id}/portada`, { method: 'DELETE' });
        } catch (error) {
          errorPortada = error.message;
        }
      }

      if (errorPortada) {
        campo(formLibro, 'id').value = String(libroGuardado.id);
        $('[data-titulo-dialogo-libro]', dialogo).textContent = 'Editar libro';
        portadaFormulario.actual = libroGuardado.portada ?? portadaFormulario.actual;
        portadaFormulario.quitar = false;
        mostrarError(
          cajaError,
          `El libro se guardó, pero la portada no se pudo actualizar: ${errorPortada}`
        );
        await cargarLibros();
        return;
      }

      cerrar(dialogo);
      notificar(id ? 'Libro actualizado.' : 'Libro creado.');
      await cargarLibros();
    } catch (error) {
      mostrarError(cajaError, error.message);
    }
  });

  /* Gestionar libro */
  const dialogoGestionar = $('#dialogo-gestionar-libro');

  $('[data-form-portada]', dialogoGestionar)?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const libro = estado.gestionandoLibro;
    if (!libro) return;

    const formulario = evento.currentTarget;
    const archivo = $('input[type="file"]', formulario).files?.[0];
    if (!archivo) {
      mostrarErrorGestion('Selecciona una imagen para la portada.');
      return;
    }

    const datos = new FormData();
    datos.append('portada', archivo);
    const boton = $('button[type="submit"]', formulario);
    mostrarErrorGestion('');

    try {
      await conBotonOcupado(boton, 'Subiendo…', () =>
        apiArchivo(`/api/admin/libros/${libro.id}/portada`, datos)
      );
      formulario.reset();
      notificar('Portada actualizada.');
      await refrescarGestion();
    } catch (error) {
      mostrarErrorGestion(error.message);
    }
  });

  $('[data-quitar-portada]', dialogoGestionar)?.addEventListener('click', quitarPortada);

  $('[data-form-documento]', dialogoGestionar)?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const libro = estado.gestionandoLibro;
    if (!libro) return;

    const formulario = evento.currentTarget;
    const archivo = $('input[type="file"]', formulario).files?.[0];
    if (!archivo) {
      mostrarErrorGestion('Selecciona un archivo PDF.');
      return;
    }

    const datos = new FormData();
    datos.append('documento', archivo);
    const boton = $('button[type="submit"]', formulario);
    mostrarErrorGestion('');

    try {
      await conBotonOcupado(boton, 'Subiendo…', () =>
        apiArchivo(`/api/admin/libros/${libro.id}/documento`, datos)
      );
      formulario.reset();
      notificar('Documento digital actualizado.');
      await refrescarGestion();
    } catch (error) {
      mostrarErrorGestion(error.message);
    }
  });

  $('[data-quitar-documento]', dialogoGestionar)?.addEventListener('click', quitarDocumento);

  $('[data-form-ejemplar]', dialogoGestionar)?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const libro = estado.gestionandoLibro;
    if (!libro) return;

    const formulario = evento.currentTarget;
    const codigo = campo(formulario, 'codigo').value.trim();
    const estadoInicial = campo(formulario, 'estado').value;

    if (codigo.length < 2) {
      mostrarErrorGestion('El código del ejemplar debe tener al menos 2 caracteres.');
      return;
    }

    const boton = $('button[type="submit"]', formulario);
    mostrarErrorGestion('');

    try {
      await conBotonOcupado(boton, 'Agregando…', () =>
        api(`/api/admin/libros/${libro.id}/ejemplares`, {
          method: 'POST',
          body: { codigo, estado: estadoInicial }
        })
      );
      formulario.reset();
      notificar(`Ejemplar ${codigo} agregado.`);
      await refrescarGestion();
    } catch (error) {
      mostrarErrorGestion(error.message);
    }
  });

  /* Estudiantes */
  $('[data-nuevo-estudiante]')?.addEventListener('click', () => abrirDialogoEstudiante());

  const formFiltrosEstudiantes = $('[data-form-filtros-estudiantes]');
  formFiltrosEstudiantes?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    estado.filtros.estudiantes.q = campo(formFiltrosEstudiantes, 'q').value.trim();
    estado.filtros.estudiantes.curso = campo(formFiltrosEstudiantes, 'curso').value;
    estado.paginas.estudiantes = 1;
    cargarEstudiantes().catch(manejarErrorCarga);
  });

  $('[data-limpiar-filtros-estudiantes]')?.addEventListener('click', () => {
    estado.filtros.estudiantes = { q: '', curso: '' };
    estado.paginas.estudiantes = 1;
    formFiltrosEstudiantes?.reset();
    cargarEstudiantes().catch(manejarErrorCarga);
  });

  const formEstudiante = $('[data-form-estudiante]');
  formEstudiante?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const dialogo = $('#dialogo-estudiante');
    const cajaError = $('[data-error-estudiante]', dialogo);
    const id = campo(formEstudiante, 'id').value;
    const cuerpo = {
      cedula: campo(formEstudiante, 'cedula').value.trim(),
      nombres: campo(formEstudiante, 'nombres').value.trim(),
      apellidos: campo(formEstudiante, 'apellidos').value.trim(),
      curso: campo(formEstudiante, 'curso').value
    };

    if (!/^\d{10}$/.test(cuerpo.cedula)) {
      mostrarError(cajaError, 'La cédula debe tener exactamente 10 dígitos.');
      campo(formEstudiante, 'cedula').focus();
      return;
    }

    if (!cuerpo.nombres || !cuerpo.apellidos || !cuerpo.curso) {
      mostrarError(cajaError, 'Completa nombres, apellidos y curso.');
      return;
    }

    const boton = $('button[type="submit"]', formEstudiante);
    mostrarError(cajaError, '');

    try {
      await conBotonOcupado(boton, 'Guardando…', () =>
        api(id ? `/api/admin/estudiantes/${id}` : '/api/admin/estudiantes', {
          method: id ? 'PUT' : 'POST',
          body: cuerpo
        })
      );
      cerrar(dialogo);
      notificar(id ? 'Estudiante actualizado.' : 'Estudiante registrado.');
      await cargarEstudiantes();
    } catch (error) {
      mostrarError(cajaError, error.message);
    }
  });

  /* Préstamos */
  $('[data-nuevo-prestamo]')?.addEventListener('click', () => abrirDialogoPrestamo());

  const formFiltrosPrestamos = $('[data-form-filtros-prestamos]');
  formFiltrosPrestamos?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    estado.filtros.prestamos.q = campo(formFiltrosPrestamos, 'q').value.trim();
    estado.filtros.prestamos.estado = campo(formFiltrosPrestamos, 'estado').value;
    estado.paginas.prestamos = 1;
    cargarPrestamos().catch(manejarErrorCarga);
  });

  $('[data-limpiar-filtros-prestamos]')?.addEventListener('click', () => {
    estado.filtros.prestamos = { q: '', estado: 'todos' };
    estado.paginas.prestamos = 1;
    formFiltrosPrestamos?.reset();
    cargarPrestamos().catch(manejarErrorCarga);
  });

  const formPrestamo = $('[data-form-prestamo]');
  formPrestamo?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const dialogo = $('#dialogo-prestamo');
    const cajaError = $('[data-error-prestamo]', dialogo);
    const cedula = campo(formPrestamo, 'cedula').value.trim();
    const libroId = Number(campo(formPrestamo, 'libroId').value);
    const dias = Number(campo(formPrestamo, 'dias').value);

    if (!/^\d{10}$/.test(cedula)) {
      mostrarError(cajaError, 'Ingresa una cédula de 10 dígitos.');
      campo(formPrestamo, 'cedula').focus();
      return;
    }

    if (!libroId) {
      mostrarError(cajaError, 'Selecciona un libro.');
      return;
    }

    if (!Number.isInteger(dias) || dias < 1) {
      mostrarError(cajaError, 'Ingresa una cantidad válida de días.');
      return;
    }

    const boton = $('button[type="submit"]', formPrestamo);
    mostrarError(cajaError, '');

    try {
      const respuesta = await conBotonOcupado(boton, 'Registrando…', () =>
        api('/api/admin/prestamos', { method: 'POST', body: { cedula, libroId, dias } })
      );
      cerrar(dialogo);
      notificar(`Préstamo ${respuesta.datos.prestamo.codigo} registrado.`);
      await cargarPrestamos();
    } catch (error) {
      mostrarError(cajaError, error.message);
    }
  });

  const dialogoDetalle = $('#dialogo-prestamo-detalle');
  const cajaErrorDetalle = $('[data-error-detalle]', dialogoDetalle);

  $('[data-accion-renovar]', dialogoDetalle)?.addEventListener('click', async () => {
    const prestamo = estado.detallePrestamo;
    if (!prestamo) return;
    const boton = $('[data-accion-renovar]', dialogoDetalle);
    mostrarError(cajaErrorDetalle, '');

    try {
      await conBotonOcupado(boton, 'Renovando…', () =>
        api(`/api/admin/prestamos/${prestamo.id}/renovar`, { method: 'POST', body: {} })
      );
      notificar('Préstamo renovado.');
      await cargarDetalleActual();
      await cargarPrestamos();
    } catch (error) {
      mostrarError(cajaErrorDetalle, error.message);
    }
  });

  const formDevolucion = $('[data-form-devolucion]', dialogoDetalle);
  formDevolucion?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const prestamo = estado.detallePrestamo;
    if (!prestamo) return;
    const boton = $('[data-accion-devolver]', formDevolucion);
    const observaciones = campo(formDevolucion, 'observaciones').value.trim();
    mostrarError(cajaErrorDetalle, '');

    try {
      await conBotonOcupado(boton, 'Registrando…', () =>
        api(`/api/admin/prestamos/${prestamo.id}/devolver`, {
          method: 'POST',
          body: { observaciones }
        })
      );
      formDevolucion.reset();
      notificar('Devolución registrada. El ejemplar quedó disponible y el acceso digital fue revocado.');
      await cargarDetalleActual();
      await cargarPrestamos();
    } catch (error) {
      mostrarError(cajaErrorDetalle, error.message);
    }
  });

  /* Reglas */
  const formReglas = $('[data-form-reglas]');
  formReglas?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const cajaError = $('[data-error-reglas]');
    mostrarError(cajaError, '');

    if (!formReglas.checkValidity()) {
      mostrarError(cajaError, 'Revisa los valores: deben estar dentro de los rangos permitidos y sin campos vacíos.');
      formReglas.reportValidity();
      return;
    }

    const cuerpo = {
      maxLibrosPorEstudiante: Number(campo(formReglas, 'maxLibrosPorEstudiante').value),
      diasPrestamo: Number(campo(formReglas, 'diasPrestamo').value),
      renovacionPermitida: campo(formReglas, 'renovacionPermitida').checked,
      maxRenovaciones: Number(campo(formReglas, 'maxRenovaciones').value),
      diasRenovacion: Number(campo(formReglas, 'diasRenovacion').value),
      bloquearVencidos: campo(formReglas, 'bloquearVencidos').checked
    };

    const boton = $('[data-guardar-reglas]', formReglas);

    try {
      const respuesta = await conBotonOcupado(boton, 'Guardando…', () =>
        api('/api/admin/configuracion', { method: 'PUT', body: cuerpo })
      );
      estado.configuracion = respuesta.datos;
      aplicarConfiguracionFormulario(respuesta.datos);
      notificar('Reglas actualizadas. La página pública ya refleja los cambios.');
    } catch (error) {
      mostrarError(cajaError, error.message);
    }
  });

  $('[data-reiniciar-reglas]')?.addEventListener('click', () => {
    if (estado.configuracion) {
      aplicarConfiguracionFormulario(estado.configuracion);
      notificar('Cambios descartados.');
    }
  });

  /* Historial */
  const formFiltrosHistorial = $('[data-form-filtros-historial]');
  formFiltrosHistorial?.addEventListener('submit', (evento) => {
    evento.preventDefault();
    estado.filtros.historial.q = campo(formFiltrosHistorial, 'q').value.trim();
    estado.filtros.historial.tipo = campo(formFiltrosHistorial, 'tipo').value;
    estado.paginas.historial = 1;
    cargarHistorial().catch(manejarErrorCarga);
  });

  $('[data-limpiar-filtros-historial]')?.addEventListener('click', () => {
    estado.filtros.historial = { q: '', tipo: '' };
    estado.paginas.historial = 1;
    formFiltrosHistorial?.reset();
    cargarHistorial().catch(manejarErrorCarga);
  });

  /* Hash del navegador */
  window.addEventListener('hashchange', () => {
    const nombre = window.location.hash.slice(1);
    if (SECCIONES.has(nombre) && nombre !== estado.seccion) {
      activarSeccion(nombre, { actualizarHash: false });
    }
  });
}

/* ------------------------------------------------------------------ */
/* Inicio                                                              */
/* ------------------------------------------------------------------ */

function mostrarDatosAdministrador(administrador) {
  const nombre = $('[data-admin-nombre]');
  const usuario = $('[data-admin-usuario]');

  if (nombre) nombre.textContent = administrador?.nombre || administrador?.usuario || 'Administrador';
  if (usuario) usuario.textContent = administrador?.usuario ? `@${administrador.usuario}` : '';
}

async function iniciar() {
  const { datos } = await api('/api/admin/sesion');
  estado.csrfToken = datos.csrfToken;
  estado.administrador = datos.administrador;
  mostrarDatosAdministrador(datos.administrador);
  enlazarEventos();

  const solicitada = window.location.hash.slice(1);
  await activarSeccion(SECCIONES.has(solicitada) ? solicitada : 'resumen');
}

iniciar().catch((error) => {
  if (error?.estado !== 401 && error?.codigo !== 'NO_AUTENTICADO') {
    manejarErrorCarga(error);
  }
});
