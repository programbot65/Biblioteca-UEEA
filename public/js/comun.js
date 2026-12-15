/**
 * Utilidades compartidas por las páginas públicas.
 * Construye todo el contenido dinámico con nodos de texto para evitar
 * interpretar como HTML los datos que llegan de la API.
 */

export const RUTA_CATALOGO = '/pages/catalogo';
export const RUTA_DETALLE = '/pages/detalle-libro';
export const PORTADA_PROVISIONAL = '/img/portada-provisional.svg';

const formatoNumero = new Intl.NumberFormat('es-EC');

export function formatearNumero(valor) {
  const numero = Number(valor);
  return formatoNumero.format(Number.isFinite(numero) ? numero : 0);
}

export function pluralizar(cantidad, singular, plural) {
  return Number(cantidad) === 1 ? singular : plural;
}

export function prefiereMovimientoReducido() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function crearElemento(etiqueta, clase, texto) {
  const elemento = document.createElement(etiqueta);

  if (clase) elemento.className = clase;
  if (texto !== undefined && texto !== null) elemento.textContent = String(texto);

  return elemento;
}

export async function consultarApi(ruta, { signal } = {}) {
  const respuesta = await fetch(ruta, {
    headers: { Accept: 'application/json' },
    signal
  });

  let cuerpo = null;

  try {
    cuerpo = await respuesta.json();
  } catch {
    cuerpo = null;
  }

  if (!respuesta.ok) {
    const error = new Error(
      cuerpo?.error?.mensaje ?? 'No se pudo cargar la información solicitada.'
    );
    error.codigo = cuerpo?.error?.codigo ?? 'ERROR_HTTP';
    error.estado = respuesta.status;
    throw error;
  }

  return cuerpo;
}

export function rutaDetalleLibro(id) {
  return `${RUTA_DETALLE}?id=${encodeURIComponent(id)}`;
}

export function animarNumero(elemento, valor, duracion = 750) {
  const destino = Number(valor) || 0;

  if (prefiereMovimientoReducido()) {
    elemento.textContent = formatearNumero(destino);
    return;
  }

  const inicio = performance.now();

  function paso(ahora) {
    const progreso = Math.min((ahora - inicio) / duracion, 1);
    const suavizado = 1 - Math.pow(1 - progreso, 3);
    elemento.textContent = formatearNumero(Math.round(destino * suavizado));

    if (progreso < 1) {
      window.requestAnimationFrame(paso);
    }
  }

  window.requestAnimationFrame(paso);
}

function textoDisponibilidad(libro) {
  const disponibles = Number(libro.ejemplaresDisponibles) || 0;
  const totales = Number(libro.ejemplaresTotales) || 0;

  if (disponibles > 0) {
    return {
      clase: 'estado--disponible',
      texto: `${formatearNumero(disponibles)} ${pluralizar(disponibles, 'disponible', 'disponibles')}`
    };
  }

  if (totales > 0) {
    return { clase: 'estado--agotado', texto: 'Sin disponibles' };
  }

  return { clase: 'estado--sin-ejemplares', texto: 'Sin ejemplares' };
}

/**
 * Crea una tarjeta de libro completa. La portada se enlaza igual que el
 * título, pero se oculta a lectores de pantalla para no duplicar el enlace.
 */
export function crearTarjetaLibro(libro) {
  const articulo = crearElemento('article', 'libro-card');
  const enlace = rutaDetalleLibro(libro.id);

  const portada = crearElemento('a', 'libro-card__portada');
  portada.href = enlace;
  portada.tabIndex = -1;
  portada.setAttribute('aria-hidden', 'true');

  const imagen = document.createElement('img');
  imagen.src = libro.portada || PORTADA_PROVISIONAL;
  imagen.alt = '';
  imagen.width = 600;
  imagen.height = 900;
  imagen.loading = 'lazy';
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

  const flecha = crearElemento('span', 'libro-card__flecha', '↗');
  flecha.setAttribute('aria-hidden', 'true');
  portada.append(imagen, flecha);

  const cuerpo = crearElemento('div', 'libro-card__cuerpo');
  const categoria = crearElemento(
    'span',
    'chip chip--categoria libro-card__categoria',
    libro.categoria?.nombre ?? 'Sin categoría'
  );

  const titulo = crearElemento('h3', 'libro-card__titulo');
  const enlaceTitulo = crearElemento('a', '', libro.titulo);
  enlaceTitulo.href = enlace;
  titulo.append(enlaceTitulo);

  const autor = crearElemento('p', 'libro-card__autor', libro.autor || 'Autor no registrado');
  const pie = crearElemento('div', 'libro-card__pie');
  const disponibilidad = textoDisponibilidad(libro);
  const estado = crearElemento('span', `estado ${disponibilidad.clase}`, disponibilidad.texto);
  pie.append(estado);

  const totales = Number(libro.ejemplaresTotales) || 0;

  if (totales > 0) {
    const ejemplares = crearElemento(
      'span',
      'libro-card__ejemplares',
      `${formatearNumero(totales)} ${pluralizar(totales, 'ejemplar', 'ejemplares')}`
    );
    pie.append(ejemplares);
  }

  cuerpo.append(categoria, titulo, autor, pie);
  articulo.append(portada, cuerpo);

  return articulo;
}

export function crearEsqueletosLibro(plantilla, cantidad = 8) {
  const fragmento = document.createDocumentFragment();

  for (let indice = 0; indice < cantidad; indice += 1) {
    const esqueleto = plantilla.content.firstElementChild?.cloneNode(true);
    if (esqueleto) fragmento.append(esqueleto);
  }

  return fragmento;
}
