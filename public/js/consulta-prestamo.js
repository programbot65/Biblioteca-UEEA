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
  mensajeLectura,
  textoDiasRestantes
} from './prestamos-comun.js';

const formulario = document.querySelector('[data-form-consulta]');
const panelFormulario = document.querySelector('[data-panel-consulta]');
const resultado = document.querySelector('[data-resultado-consulta]');
const alertaFormulario = document.querySelector('[data-error-consulta]');
const botonEnviar = document.querySelector('[data-enviar-consulta]');
const campoCedula = document.querySelector('#consulta-cedula');
const campoCodigo = document.querySelector('#consulta-codigo');
const contenedorReglas = document.querySelector('[data-reglas]');

const codigoParametro = (() => {
  const valor = (new URLSearchParams(window.location.search).get('codigo') ?? '').trim();
  return /^[A-Za-z0-9][A-Za-z0-9._-]{3,39}$/.test(valor) ? valor.toUpperCase() : '';
})();

const estado = {
  reglas: null,
  cedula: '',
  codigo: '',
  datos: null,
  aviso: null,
  consultando: false,
  renovando: false
};

/* ------------------------------------------------------------------ */
/* Reglas vigentes                                                     */
/* ------------------------------------------------------------------ */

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

    if (contenedorReglas) {
      contenedorReglas.replaceChildren(...crearListaReglas(estado.reglas));
    }

    // Si la consulta ya estaba en pantalla, se actualizan las acciones
    // disponibles (por ejemplo, el botón de renovar) sin mover el foco.
    if (estado.datos && resultado && !resultado.hidden) {
      mostrarResultado(estado.datos, estado.aviso, { enfocar: false });
    }
  } catch {
    mostrarErrorReglas();
  }
}

/* ------------------------------------------------------------------ */
/* Formulario                                                          */
/* ------------------------------------------------------------------ */

function mostrarAlertaFormulario(mensaje) {
  if (!alertaFormulario) return;
  alertaFormulario.textContent = mensaje;
  alertaFormulario.hidden = false;
}

function ocultarAlertaFormulario() {
  if (!alertaFormulario) return;
  alertaFormulario.hidden = true;
  alertaFormulario.textContent = '';
}

function ejecutarConsulta(cedula, codigo) {
  const parametros = new URLSearchParams({ cedula, codigo });
  return consultarApi(`/api/prestamos/consulta?${parametros.toString()}`);
}

async function intentarConsultaActual() {
  try {
    const { datos } = await ejecutarConsulta(estado.cedula, estado.codigo);
    return datos;
  } catch {
    return null;
  }
}

function puedeRenovar(prestamo, reglas) {
  if (!prestamo || !reglas) return false;
  if (prestamo.estado !== 'activo' || prestamo.vencido) return false;
  if (!reglas.renovacionPermitida) return false;

  const maximo = Number(reglas.maxRenovaciones) || 0;
  const usadas = Number(prestamo.renovaciones) || 0;
  return maximo > 0 && usadas < maximo;
}

/* ------------------------------------------------------------------ */
/* Resultado de la consulta                                            */
/* ------------------------------------------------------------------ */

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
        ? 'Tu enlace de lectura es personal y está vinculado a este préstamo. Ábrelo mientras el préstamo siga vigente; si vuelves a consultar tu préstamo, se generará un enlace nuevo y el anterior dejará de funcionar.'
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
  }

  if (acciones.childElementCount > 0) bloque.append(acciones);
  return bloque;
}

function crearAviso(aviso) {
  const elemento = crearElemento(
    'p',
    `prestamo-alerta ${aviso.tipo === 'exito' ? 'prestamo-alerta--exito' : 'prestamo-alerta--error'}`,
    aviso.texto
  );
  elemento.setAttribute('role', aviso.tipo === 'exito' ? 'status' : 'alert');
  elemento.tabIndex = -1;
  return elemento;
}

function crearBotonRenovar() {
  const diasRenovacion = Math.max(1, Number(estado.reglas?.diasRenovacion) || 0);
  const etiqueta = `Renovar préstamo (+${formatearNumero(diasRenovacion)} ${pluralizar(diasRenovacion, 'día', 'días')})`;
  const boton = crearElemento('button', 'boton', etiqueta);
  boton.type = 'button';
  boton.dataset.renovar = '';
  boton.addEventListener('click', renovarPrestamo);
  return boton;
}

function mostrarResultado(datos, aviso = null, { enfocar = true } = {}) {
  if (!resultado || !datos) return;

  estado.datos = datos;
  estado.aviso = aviso;

  const { prestamo, lectura } = datos;
  const estadoActual = estadoPrestamo(prestamo);
  const fragmento = document.createDocumentFragment();

  const cabecera = crearElemento('div', 'resultado-prestamo__cabecera');
  const bloqueCodigo = crearElemento('div');
  bloqueCodigo.append(
    crearElemento('p', 'resultado-prestamo__rotulo', 'Resultado de la consulta'),
    crearElemento('p', 'resultado-prestamo__codigo', prestamo.codigo)
  );
  cabecera.append(
    bloqueCodigo,
    crearElemento('span', `chip ${estadoActual.clase}`, estadoActual.texto)
  );
  fragmento.append(cabecera);

  let elementoAviso = null;
  if (aviso?.texto) {
    elementoAviso = crearAviso(aviso);
    fragmento.append(elementoAviso);
  }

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
  titulo.id = 'titulo-resultado-consulta';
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

  const fechaRenovacion =
    typeof prestamo.renovadoEn === 'string' ? prestamo.renovadoEn.slice(0, 10) : '';
  if (fechaRenovacion) {
    agregarDato(lista, 'Última renovación', formatearFecha(fechaRenovacion));
  }

  if (prestamo.devolucion) {
    const textoDevolucion = [
      formatearFecha(prestamo.devolucion.fecha),
      prestamo.devolucion.observaciones
    ]
      .filter(Boolean)
      .join(' · ');
    agregarDato(lista, 'Devolución', textoDevolucion);
  }

  cuerpo.append(lista);
  rejilla.append(portada, cuerpo);
  fragmento.append(rejilla, crearBloqueLectura(lectura, prestamo));

  const acciones = crearElemento('div', 'prestamo-acciones');

  if (puedeRenovar(prestamo, estado.reglas)) {
    acciones.append(crearBotonRenovar());
  }

  const botonOtra = crearElemento(
    'button',
    'boton boton--secundario',
    'Hacer otra consulta'
  );
  botonOtra.type = 'button';
  botonOtra.addEventListener('click', volverAlFormulario);

  const enlaceSolicitud = crearElemento('a', 'boton boton--fantasma', 'Solicitar un préstamo');
  enlaceSolicitud.href = '/pages/solicitar-prestamo';

  acciones.append(botonOtra, enlaceSolicitud);
  fragmento.append(acciones);

  resultado.replaceChildren(fragmento);
  resultado.setAttribute('aria-labelledby', 'titulo-resultado-consulta');
  resultado.hidden = false;
  if (panelFormulario) panelFormulario.hidden = true;

  if (enfocar) {
    if (elementoAviso) {
      elementoAviso.focus();
    } else {
      resultado.focus();
    }
  }
}

function volverAlFormulario() {
  estado.datos = null;
  estado.aviso = null;

  if (resultado) {
    resultado.hidden = true;
    resultado.replaceChildren();
  }

  if (panelFormulario) panelFormulario.hidden = false;
  ocultarAlertaFormulario();
  campoCedula?.focus();
}

/* ------------------------------------------------------------------ */
/* Envío de la consulta                                                */
/* ------------------------------------------------------------------ */

async function enviarConsulta(evento) {
  evento.preventDefault();
  if (estado.consultando || estado.renovando || !formulario) return;

  ocultarAlertaFormulario();

  if (!formulario.checkValidity()) {
    formulario.reportValidity();
    return;
  }

  const cedula = (campoCedula?.value ?? '').replace(/\D/g, '');
  const codigo = (campoCodigo?.value ?? '').trim().toUpperCase();

  estado.consultando = true;
  formulario.setAttribute('aria-busy', 'true');

  if (botonEnviar) {
    botonEnviar.disabled = true;
    botonEnviar.textContent = 'Consultando…';
  }

  try {
    const { datos } = await ejecutarConsulta(cedula, codigo);
    estado.cedula = cedula;
    estado.codigo = codigo;
    mostrarResultado(datos);
  } catch (error) {
    if (error?.estado) {
      mostrarAlertaFormulario(
        error.message || 'No pudimos consultar el préstamo. Revisa los datos e inténtalo de nuevo.'
      );
    } else {
      mostrarAlertaFormulario(
        'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'
      );
    }
    alertaFormulario?.focus();
  } finally {
    estado.consultando = false;
    formulario.removeAttribute('aria-busy');

    if (botonEnviar) {
      botonEnviar.disabled = false;
      botonEnviar.textContent = 'Consultar préstamo';
    }
  }
}

/* ------------------------------------------------------------------ */
/* Renovación                                                          */
/* ------------------------------------------------------------------ */

async function renovarPrestamo() {
  if (estado.renovando || !estado.datos) return;

  estado.renovando = true;
  const boton = resultado?.querySelector('[data-renovar]');
  if (boton) {
    boton.disabled = true;
    boton.textContent = 'Renovando…';
  }

  try {
    let respuesta;

    try {
      respuesta = await fetch('/api/prestamos/renovar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ cedula: estado.cedula, codigo: estado.codigo })
      });
    } catch {
      mostrarResultado(estado.datos, {
        tipo: 'error',
        texto: 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'
      });
      return;
    }

    let cuerpo = null;
    try {
      cuerpo = await respuesta.json();
    } catch {
      cuerpo = null;
    }

    if (!respuesta.ok) {
      const mensaje =
        cuerpo?.error?.mensaje ?? 'No pudimos renovar el préstamo en este momento.';
      const datosActualizados = await intentarConsultaActual();
      mostrarResultado(datosActualizados ?? estado.datos, { tipo: 'error', texto: mensaje });
      return;
    }

    // Se vuelve a consultar para refrescar fechas, renovaciones y el enlace
    // de lectura, que rota en cada consulta vigente.
    const datosNuevos = await intentarConsultaActual();

    if (datosNuevos) {
      mostrarResultado(datosNuevos, {
        tipo: 'exito',
        texto: `Préstamo renovado. Nueva fecha límite: ${formatearFecha(datosNuevos.prestamo?.fechaLimite)}.`
      });
    } else {
      mostrarResultado(estado.datos, {
        tipo: 'error',
        texto:
          'La renovación se registró, pero no pudimos actualizar la vista. Vuelve a consultar tu préstamo para ver los datos nuevos.'
      });
    }
  } finally {
    estado.renovando = false;
  }
}

/* ------------------------------------------------------------------ */
/* Inicialización                                                      */
/* ------------------------------------------------------------------ */

if (formulario) {
  if (codigoParametro && campoCodigo) campoCodigo.value = codigoParametro;

  formulario.addEventListener('submit', enviarConsulta);
  campoCedula?.addEventListener('input', () => {
    const limpio = campoCedula.value.replace(/\D/g, '').slice(0, 10);
    if (limpio !== campoCedula.value) campoCedula.value = limpio;
  });
  campoCodigo?.addEventListener('input', () => {
    campoCodigo.value = campoCodigo.value.toUpperCase();
  });

  cargarReglas();

  if (codigoParametro) campoCedula?.focus();
}
