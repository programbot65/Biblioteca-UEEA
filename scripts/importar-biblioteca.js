/**
 * Importación por lotes del inventario bibliográfico de la Biblioteca UEEA.
 *
 * Uso:
 *   node scripts/importar-biblioteca.js --excel="<ruta del .xlsx>" [opciones]
 *
 * Opciones:
 *   --excel=<ruta>     Archivo Excel del inventario (obligatorio).
 *   --simular          Analiza y muestra el resultado sin escribir en la base ni descargar portadas.
 *   --sin-portadas     Importa los datos sin buscar portadas.
 *   --reintentar       Vuelve a intentar las portadas que quedaron pendientes.
 *   --limite=<n>       Procesa solo los primeros n libros (para pruebas).
 *
 * El proceso es idempotente: si un libro ya existe (por ISBN o por título+autor)
 * no se duplica; solo se completan ejemplares o portada si faltan.
 *
 * Fases:
 *   1. Leer todas las hojas del Excel y normalizar los registros.
 *   2. Agrupar registros repetidos (mismo ISBN o mismo título+autor).
 *   3. Buscar y descargar portadas (Open Library y Google Books) con caché reanudable.
 *   4. Insertar categorías, libros y ejemplares.
 *   5. Guardar un informe con las cantidades reales y los pendientes.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import XLSX from 'xlsx';
import sharp from 'sharp';
import { config } from '../src/config.js';
import { cerrarDb, obtenerDb } from '../src/database/conexion.js';
import { inicializarBase } from '../src/database/inicializacion.js';
import { crearCategoria, obtenerCategoriaPorNombreNormalizado } from '../src/repositories/categorias.repo.js';
import { crearEjemplar, existeCodigoEjemplar } from '../src/repositories/ejemplares.repo.js';
import {
  actualizarPortadaLibro,
  buscarLibroPorTituloAutor,
  crearLibro,
  existeCodigoLibro,
  listarLibrosPorIsbn
} from '../src/repositories/libros.repo.js';
import { normalizarTexto } from '../src/utils/texto.js';

/* ------------------------------------------------------------------ */
/* Argumentos                                                          */
/* ------------------------------------------------------------------ */

const argumentos = process.argv.slice(2);

function opcion(nombre, porDefecto = null) {
  const conValor = argumentos.find((arg) => arg.startsWith(`--${nombre}=`));
  if (conValor) return conValor.slice(nombre.length + 3);
  if (argumentos.includes(`--${nombre}`)) return true;
  return porDefecto;
}

const rutaExcel = opcion('excel') || argumentos.find((arg) => !arg.startsWith('--'));
const soloSimular = Boolean(opcion('simular', false));
const sinPortadas = Boolean(opcion('sin-portadas', false));
const reintentar = Boolean(opcion('reintentar', false));
const limite = Number(opcion('limite', 0)) || 0;

if (!rutaExcel) {
  console.error('Falta el archivo Excel. Usa: --excel="<ruta del .xlsx>"');
  process.exit(1);
}
if (!fs.existsSync(rutaExcel)) {
  console.error(`No existe el archivo: ${rutaExcel}`);
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function limpiar(valor) {
  return String(valor ?? '').replace(/\s+/g, ' ').trim();
}

function recortar(valor, maximo) {
  const texto = limpiar(valor);
  if (!texto) return null;
  return texto.length > maximo ? texto.slice(0, maximo).trim() : texto;
}

function claveTexto(valor) {
  return normalizarTexto(limpiar(valor));
}

function valorMasComun(valores) {
  const cuenta = new Map();
  for (const bruto of valores) {
    const valor = limpiar(bruto);
    if (!valor || /^(S\/N|S\.F|N\/A|NINGUNO|NINGUNA|-)$/i.test(valor)) continue;
    const clave = claveTexto(valor);
    const entrada = cuenta.get(clave) ?? { total: 0, ejemplo: valor };
    entrada.total += 1;
    if (valor.length > entrada.ejemplo.length) entrada.ejemplo = valor;
    cuenta.set(clave, entrada);
  }
  const mejor = [...cuenta.values()].sort((a, b) => b.total - a.total || b.ejemplo.length - a.ejemplo.length)[0];
  return mejor?.ejemplo ?? null;
}

function anioDe(valor) {
  const coincidencia = String(valor ?? '').match(/(1[0-9]{3}|20[0-9]{2}|2100)/);
  return coincidencia ? Number(coincidencia[1]) : null;
}

function claveISBN(valor) {
  return String(valor ?? '').replace(/[^0-9Xx]/g, '').toUpperCase();
}

function isbnValido(isbn) {
  if (typeof isbn !== 'string') return false;

  if (isbn.length === 10) {
    if (!/^\d{9}[\dX]$/.test(isbn)) return false;
    let suma = 0;
    for (let i = 0; i < 10; i += 1) suma += (10 - i) * (isbn[i] === 'X' ? 10 : Number(isbn[i]));
    return suma % 11 === 0;
  }

  if (isbn.length === 13) {
    if (!/^\d{13}$/.test(isbn)) return false;
    let suma = 0;
    for (let i = 0; i < 12; i += 1) suma += Number(isbn[i]) * (i % 2 === 0 ? 1 : 3);
    return (10 - (suma % 10)) % 10 === Number(isbn[12]);
  }

  return false;
}

function fichas(texto) {
  return claveTexto(texto)
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((ficha) => ficha.length > 1);
}

function similitud(a, b) {
  const fa = new Set(fichas(a));
  const fb = new Set(fichas(b));
  if (!fa.size || !fb.size) return 0;
  let comunes = 0;
  for (const ficha of fa) if (fb.has(ficha)) comunes += 1;
  return (2 * comunes) / (fa.size + fb.size);
}

function autorConocido(autor) {
  const texto = claveTexto(autor);
  return Boolean(texto) && !/^(autor coorporativo|autor corporativo|s n|anonimo|desconocido)$/.test(texto);
}

function slug(texto, maximo = 60) {
  return claveTexto(texto)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maximo)
    .replace(/-+$/g, '') || 'libro';
}

function marcaTiempo(fecha = new Date()) {
  const dos = (valor) => String(valor).padStart(2, '0');
  return `${fecha.getFullYear()}${dos(fecha.getMonth() + 1)}${dos(fecha.getDate())}-${dos(fecha.getHours())}${dos(fecha.getMinutes())}${dos(fecha.getSeconds())}`;
}

function esperar(ms) {
  return new Promise((resolver) => setTimeout(resolver, ms));
}

/* ------------------------------------------------------------------ */
/* 1. Lectura del Excel                                                */
/* ------------------------------------------------------------------ */

const libroExcel = XLSX.readFile(rutaExcel, { cellDates: false });

function registrosDeHoja(nombreHoja) {
  const filas = XLSX.utils.sheet_to_json(libroExcel.Sheets[nombreHoja], {
    header: 1,
    raw: false,
    defval: ''
  });

  const registros = [];
  let columnas = null;

  filas.forEach((fila, indice) => {
    const valores = fila.map(limpiar);
    if (!valores.some(Boolean)) return;

    if (!columnas) {
      if (/^no\.?$/.test(claveTexto(valores[0]))) columnas = valores.map((valor) => claveTexto(valor));
      return;
    }

    const datos = {};
    columnas.forEach((columna, i) => {
      if (columna) datos[columna] = valores[i] ?? '';
    });

    const titulo = datos.titulo ?? valores[1] ?? '';
    if (!titulo) return;

    const autor = datos.autor ?? '';
    const isbn = datos.isbn ?? '';
    const cut = datos.cut ?? '';
    // Filas de sección: "000 GENERALIDADES" sin datos bibliográficos.
    if (/^\d{3}\s/.test(titulo) && !autor && !isbn && !cut) return;

    registros.push({
      hoja: nombreHoja,
      fila: indice + 1,
      titulo,
      autor,
      anio: datos.ano ?? '',
      edicion: datos.edn ?? '',
      isbn,
      pais: datos['pais/ciudad'] ?? '',
      ej: datos.ej ?? '',
      cdd: datos.cdd ?? '',
      cut,
      dest: datos.dest ?? '',
      resp: datos.resp ?? '',
      editorial: datos.editorial ?? ''
    });
  });

  return registros;
}

const hojas = libroExcel.SheetNames.map((nombre) => ({
  nombre,
  registros: registrosDeHoja(nombre)
}));
const todos = hojas.flatMap((hoja) => hoja.registros);
const hojaPrincipal = hojas.find((hoja) => claveTexto(hoja.nombre) === 'biblioteca');

if (!todos.length) {
  console.error('El Excel no contiene registros bibliográficos reconocibles.');
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* 2. Agrupación de registros (mismo libro = mismo grupo)              */
/* ------------------------------------------------------------------ */

const padre = todos.map((_, indice) => indice);
function raiz(indice) {
  let actual = indice;
  while (padre[actual] !== actual) {
    padre[actual] = padre[padre[actual]];
    actual = padre[actual];
  }
  return actual;
}
function unir(a, b) {
  const ra = raiz(a);
  const rb = raiz(b);
  if (ra !== rb) padre[rb] = ra;
}

const porClave = new Map();
todos.forEach((registro, indice) => {
  const claveTituloAutor = `ta:${claveTexto(registro.titulo)}|${claveTexto(registro.autor)}`;
  const previoTA = porClave.get(claveTituloAutor);
  if (previoTA !== undefined) unir(previoTA, indice);
  else porClave.set(claveTituloAutor, indice);

  // Un ISBN compartido solo une registros si el título o el autor se parecen:
  // hay ISBN mal tecleados repetidos en libros completamente distintos.
  const isbn = claveISBN(registro.isbn);
  if (isbn.length >= 10) {
    const claveIsbn = `isbn:${isbn}`;
    const previoIsbn = porClave.get(claveIsbn);
    if (previoIsbn === undefined) {
      porClave.set(claveIsbn, indice);
    } else {
      const otro = todos[previoIsbn];
      const mismoTitulo = similitud(otro.titulo, registro.titulo) >= 0.45;
      const mismoAutor = similitud(otro.autor, registro.autor) >= 0.7;
      if (mismoTitulo || mismoAutor) unir(previoIsbn, indice);
    }
  }
});

const gruposPorRaiz = new Map();
todos.forEach((registro, indice) => {
  const r = raiz(indice);
  if (!gruposPorRaiz.has(r)) gruposPorRaiz.set(r, []);
  gruposPorRaiz.get(r).push(registro);
});

/* ------------------------------------------------------------------ */
/* Categorías por clasificación Dewey                                  */
/* ------------------------------------------------------------------ */

const CATEGORIAS = [
  { centena: 0, nombre: 'Generalidades', descripcion: 'Obras generales, enciclopedias, informática y referencia.' },
  { centena: 100, nombre: 'Psicología y Filosofía', descripcion: 'Psicología, filosofía y disciplinas relacionadas.' },
  { centena: 200, nombre: 'Religión', descripcion: 'Religión, teología y obras bíblicas.' },
  { centena: 300, nombre: 'Ciencias Sociales', descripcion: 'Ciencias sociales, educación, derecho y política.' },
  { centena: 400, nombre: 'Lenguas', descripcion: 'Lengua, lingüística e idiomas.' },
  { centena: 500, nombre: 'Ciencias Naturales y Matemática', descripcion: 'Ciencias naturales, matemática y estadística.' },
  { centena: 600, nombre: 'Ciencias Aplicadas', descripcion: 'Tecnología, medicina, ingeniería y ciencias aplicadas.' },
  { centena: 700, nombre: 'Artes', descripcion: 'Artes, música, deportes y recreación.' },
  { centena: 800, nombre: 'Literatura y Retórica', descripcion: 'Literatura, poesía, narrativa y retórica.' },
  { centena: 900, nombre: 'Geografía e Historia', descripcion: 'Historia, geografía y biografías.' }
];

const CATEGORIA_POR_HOJA = [
  [/^GENERALIDADES/, 0],
  [/^PSICOLOGIA/, 100],
  [/^RELIGION/, 200],
  [/^CIENCIAS SOCIALES/, 300],
  [/^LENGUAS/, 400],
  [/^CIENCIAS NATURALES/, 500],
  [/^CIENCIAS APLICADAS/, 600],
  [/^ARTES/, 700],
  [/^LITERATURA/, 800],
  [/^GEOGRAFIA/, 900]
];

function centenaDeCdd(cdd) {
  const coincidencia = String(cdd ?? '').match(/\d{1,3}/);
  if (!coincidencia) return null;
  const numero = Number(coincidencia[0]);
  if (!Number.isInteger(numero) || numero < 0 || numero > 999) return null;
  return Math.floor(numero / 100) * 100;
}

function centenaDeHoja(nombre) {
  const encontrada = CATEGORIA_POR_HOJA.find(([patron]) => patron.test(claveTexto(nombre).toUpperCase()));
  return encontrada ? encontrada[1] : null;
}

/* ------------------------------------------------------------------ */
/* 3. Metadatos de cada libro único                                    */
/* ------------------------------------------------------------------ */

const grupos = [];

for (const registros of gruposPorRaiz.values()) {
  const titulo = recortar(valorMasComun(registros.map((r) => r.titulo)) ?? registros[0].titulo, 200);
  const autor = recortar(valorMasComun(registros.map((r) => r.autor)) ?? 'Autor no registrado', 150);

  // Solo se conservan valores con longitud real de ISBN (10 o 13);
  // hay celdas del Excel con varios ISBN concatenados o códigos internos.
  const isbns = registros
    .map((r) => claveISBN(r.isbn))
    .filter((isbn) => isbn.length === 10 || isbn.length === 13);
  const isbn =
    isbns.filter(isbnValido).sort((a, b) => a.length - b.length)[0] ??
    valorMasComun(isbns) ??
    null;

  const cdd = valorMasComun(registros.map((r) => r.cdd));
  let centena = centenaDeCdd(cdd);
  if (centena === null) {
    const conteoHojas = new Map();
    for (const registro of registros) {
      const valor = centenaDeHoja(registro.hoja);
      if (valor !== null) conteoHojas.set(valor, (conteoHojas.get(valor) ?? 0) + 1);
    }
    centena = [...conteoHojas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  }

  // Cada hoja lista los mismos ejemplares físicos: se toma el máximo por hoja.
  const porHoja = new Map();
  for (const registro of registros) porHoja.set(registro.hoja, (porHoja.get(registro.hoja) ?? 0) + 1);
  const copias = Math.max(1, ...porHoja.values());

  // Volúmenes disponibles (V1, V2...) en el orden en que aparecen.
  const volumenes = registros.map((r) => limpiar(r.ej)).filter((ej) => ej && !/^S\/N$/i.test(ej));

  grupos.push({
    clave: crypto
      .createHash('sha1')
      .update(`${claveTexto(titulo)}|${claveTexto(autor)}|${isbn ?? ''}`)
      .digest('hex')
      .slice(0, 16),
    titulo,
    tituloNormalizado: normalizarTexto(titulo),
    autor,
    autorNormalizado: normalizarTexto(autor),
    editorial: recortar(valorMasComun(registros.map((r) => r.editorial)), 120),
    anioPublicacion: anioDe(valorMasComun(registros.map((r) => r.anio)) ?? ''),
    edicion: recortar(valorMasComun(registros.map((r) => r.edicion)), 40),
    isbn: recortar(isbn, 20),
    paisCiudad: recortar(valorMasComun(registros.map((r) => r.pais)), 120),
    cdd: recortar(cdd, 40),
    cut: recortar(valorMasComun(registros.map((r) => r.cut)), 40),
    centena,
    copias,
    volumenes,
    registros: registros.length,
    hojas: [...porHoja.keys()],
    filasOrigen: registros.map((r) => `${r.hoja}!${r.fila}`)
  });
}

grupos.sort((a, b) => a.tituloNormalizado.localeCompare(b.tituloNormalizado) || a.autorNormalizado.localeCompare(b.autorNormalizado));

const gruposProcesar = limite > 0 ? grupos.slice(0, limite) : grupos;

/* ------------------------------------------------------------------ */
/* 4. Portadas                                                        */
/* ------------------------------------------------------------------ */

const carpetaImportacion = path.join(config.storageDir, 'importacion');
const rutaCache = path.join(carpetaImportacion, 'portadas-cache.json');

function leerCache() {
  try {
    return JSON.parse(fs.readFileSync(rutaCache, 'utf8'));
  } catch {
    return { version: 1, entradas: {} };
  }
}

let cache = leerCache();

function guardarCache() {
  fs.mkdirSync(carpetaImportacion, { recursive: true });
  fs.writeFileSync(rutaCache, JSON.stringify(cache, null, 2), 'utf8');
}

async function pedir(url, { json = false, intentos = 3 } = {}) {
  for (let intento = 1; intento <= intentos; intento += 1) {
    try {
      const respuesta = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(25000),
        headers: { 'User-Agent': 'BibliotecaUEEA/1.0 (importacion local)' }
      });

      if (respuesta.status === 429 || respuesta.status >= 500) {
        await esperar(1500 * intento);
        continue;
      }
      if (!respuesta.ok) return null;
      return json ? await respuesta.json() : Buffer.from(await respuesta.arrayBuffer());
    } catch {
      if (intento === intentos) return null;
      await esperar(1000 * intento);
    }
  }
  return null;
}

const hashesPlaceholder = new Set();

function hashBuffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Algunas APIs responden con una imagen genérica de "sin portada" en lugar de 404.
 * Se descarta cualquier imagen casi blanca y uniforme, y las que se repiten
 * idénticas en varios libros distintos.
 */
async function optimizarImagen(buffer) {
  try {
    const meta = await sharp(buffer).metadata();
    if (!meta.width || !meta.height || meta.width < 80 || meta.height < 100) return null;

    const estadisticas = await sharp(buffer).stats();
    const plana =
      estadisticas.channels.every((canal) => canal.stdev < 20) &&
      estadisticas.channels.every((canal) => canal.mean > 220);
    if (plana) return null;

    const salida = await sharp(buffer)
      .resize({ width: 600, height: 900, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();

    const hash = hashBuffer(salida);
    if (hashesPlaceholder.has(hash)) return null;

    return { buffer: salida, ancho: meta.width, alto: meta.height, hash };
  } catch {
    return null;
  }
}

/** Descarga la imagen que Google Books devuelve para un ISBN inexistente
 *  para reconocerla y descartarla en los demás libros. */
async function cargarPlaceholderConocido() {
  const imagen = await pedir(
    'https://books.google.com/books/content?vid=ISBN0000000000&printsec=frontcover&img=1&zoom=2'
  );
  if (!imagen) return;

  try {
    const salida = await sharp(imagen)
      .resize({ width: 600, height: 900, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    hashesPlaceholder.add(hashBuffer(salida));
  } catch {
    // Si la imagen de referencia no se puede procesar, se sigue con el resto de filtros.
  }
}

async function portadaPorIsbn(grupo) {
  const isbn = grupo.isbn;
  if (!isbn) return null;

  // Open Library: metadatos y portada en una sola consulta.
  const datosOl = await pedir(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
    { json: true }
  );
  const ficha = datosOl?.[`ISBN:${isbn}`];
  await esperar(120);

  if (ficha && similitud(ficha.title, grupo.titulo) >= 0.4) {
    const url = ficha.cover?.large || ficha.cover?.medium || ficha.cover?.small;
    if (url) {
      const imagen = await pedir(url);
      await esperar(120);
      if (imagen) return { buffer: imagen, fuente: 'Open Library (ISBN)' };
    }
  }

  // Google Books: descarga directa por ISBN (solo si el ISBN es verificable).
  if (isbnValido(isbn)) {
    const imagen = await pedir(
      `https://books.google.com/books/content?vid=ISBN${isbn}&printsec=frontcover&img=1&zoom=2`
    );
    await esperar(150);
    if (imagen) return { buffer: imagen, fuente: 'Google Books (ISBN)' };
  }

  return null;
}

async function portadaPorBusqueda(grupo) {
  const parametros = new URLSearchParams({ title: grupo.titulo, limit: '5' });
  if (autorConocido(grupo.autor)) parametros.set('author', grupo.autor);

  const datos = await pedir(`https://openlibrary.org/search.json?${parametros.toString()}`, {
    json: true
  });
  await esperar(120);

  for (const documento of datos?.docs ?? []) {
    if (similitud(documento.title, grupo.titulo) < 0.6) continue;

    if (autorConocido(grupo.autor) && documento.author_name?.length) {
      const coincideAutor = documento.author_name.some(
        (nombre) => similitud(nombre, grupo.autor) >= 0.5
      );
      if (!coincideAutor) continue;
    }

    if (!documento.cover_i) continue;

    const imagen = await pedir(
      `https://covers.openlibrary.org/b/id/${documento.cover_i}-L.jpg?default=false`
    );
    await esperar(120);
    if (imagen) return { buffer: imagen, fuente: 'Open Library (búsqueda)' };
  }

  return null;
}

function archivoPortadaExiste(entrada) {
  if (!entrada?.archivo) return false;
  return fs.existsSync(path.join(config.storageDir, entrada.archivo));
}

async function conseguirPortada(grupo) {
  const entrada = cache.entradas[grupo.clave];
  if (entrada && ((entrada.estado === 'ok' && archivoPortadaExiste(entrada)) || (entrada.estado === 'pendiente' && !reintentar))) {
    return entrada;
  }

  let resultado = await portadaPorIsbn(grupo);
  if (!resultado) resultado = await portadaPorBusqueda(grupo);

  const nueva = {
    titulo: grupo.titulo,
    autor: grupo.autor,
    isbn: grupo.isbn,
    estado: 'pendiente',
    fuente: null,
    archivo: null,
    mensaje: 'No se encontró una portada que coincida con el libro.',
    fecha: new Date().toISOString()
  };

  if (resultado) {
    const optimizada = await optimizarImagen(resultado.buffer);
    if (optimizada) {
      const carpetaPortadas = path.join(config.storageDir, 'portadas');
      fs.mkdirSync(carpetaPortadas, { recursive: true });
      const nombre = `${slug(grupo.titulo)}-${grupo.clave.slice(0, 8)}.webp`;
      // El nombre es determinista por libro: si ya existe de una ejecución
      // anterior interrumpida, se reemplaza sin duplicar.
      fs.writeFileSync(path.join(carpetaPortadas, nombre), optimizada.buffer);
      nueva.estado = 'ok';
      nueva.fuente = resultado.fuente;
      nueva.archivo = `portadas/${nombre}`;
      nueva.hash = optimizada.hash;
      nueva.mensaje = `Portada ${optimizada.ancho}x${optimizada.alto}px optimizada como WebP.`;
    } else {
      nueva.mensaje = 'La imagen encontrada no es una portada válida.';
    }
  }

  cache.entradas[grupo.clave] = nueva;
  return nueva;
}

async function procesarPortadas(lista) {
  let procesadas = 0;
  let guardadas = 0;

  for (const grupo of lista) {
    let entrada;
    try {
      entrada = await conseguirPortada(grupo);
    } catch (error) {
      entrada = cache.entradas[grupo.clave] ?? { estado: 'pendiente', mensaje: error.message };
      cache.entradas[grupo.clave] = {
        ...entrada,
        estado: 'pendiente',
        mensaje: `Error al procesar la portada: ${error.message}`,
        fecha: new Date().toISOString()
      };
    }
    procesadas += 1;
    if (entrada.estado === 'ok') guardadas += 1;
    if (procesadas % 20 === 0) {
      guardarCache();
      console.log(`  Portadas: ${procesadas}/${lista.length} revisadas, ${guardadas} con imagen.`);
    }
  }

  guardarCache();
  console.log(`  Portadas: ${procesadas}/${lista.length} revisadas, ${guardadas} con imagen.`);
}

/**
 * Una portada real es única: si la misma imagen exacta aparece en varios
 * libros distintos es un marcador genérico y se descarta en todos.
 */
function descartarPortadasRepetidas() {
  const porHash = new Map();

  for (const entrada of Object.values(cache.entradas)) {
    if (entrada.estado !== 'ok' || !entrada.archivo) continue;
    const absoluta = path.join(config.storageDir, entrada.archivo);

    if (!fs.existsSync(absoluta)) {
      entrada.estado = 'pendiente';
      entrada.archivo = null;
      entrada.mensaje = 'El archivo de la portada ya no existe.';
      continue;
    }

    const hash = entrada.hash ?? hashBuffer(fs.readFileSync(absoluta));
    entrada.hash = hash;
    if (!porHash.has(hash)) porHash.set(hash, []);
    porHash.get(hash).push(entrada);
  }

  let descartadas = 0;

  for (const lista of porHash.values()) {
    if (lista.length < 2) continue;
    for (const entrada of lista) {
      fs.rmSync(path.join(config.storageDir, entrada.archivo), { force: true });
      entrada.estado = 'pendiente';
      entrada.archivo = null;
      entrada.fuente = null;
      entrada.mensaje = 'Imagen genérica repetida en varios libros; descartada.';
      descartadas += 1;
    }
  }

  return descartadas;
}

/* ------------------------------------------------------------------ */
/* 5. Importación a la base de datos                                   */
/* ------------------------------------------------------------------ */

function asegurarCategorias() {
  const ids = new Map();

  for (const categoria of CATEGORIAS) {
    const normalizado = normalizarTexto(categoria.nombre);
    const existente = obtenerCategoriaPorNombreNormalizado(normalizado);
    ids.set(categoria.centena, existente?.id ?? crearCategoria({
      nombre: categoria.nombre,
      nombreNormalizado: normalizado,
      descripcion: categoria.descripcion
    }));
  }

  return ids;
}

function siguienteCodigoLibro() {
  let numero = 1;
  while (existeCodigoLibro(`IMP-${String(numero).padStart(4, '0')}`)) numero += 1;
  return `IMP-${String(numero).padStart(4, '0')}`;
}

function codigosEjemplares(grupo, codigoLibro, actuales) {
  const codigos = [];
  const usados = new Set();

  for (let i = 0; i < grupo.copias; i += 1) {
    const volumen = grupo.volumenes[i];
    const base = volumen ? `${codigoLibro}-${volumen}` : `${codigoLibro}-E${String(i + 1).padStart(2, '0')}`;
    let codigo = base;
    let sufijo = 2;
    // Un código que ya pertenece a este libro se conserva; solo se renombra
    // si choca con el de otro libro.
    while (usados.has(codigo) || (existeCodigoEjemplar(codigo) && !actuales.has(codigo))) {
      codigo = `${base}-${sufijo}`;
      sufijo += 1;
    }
    usados.add(codigo);
    codigos.push(codigo);
  }

  return codigos;
}

function importarGrupos(lista, idsCategorias, resumen) {
  for (const grupo of lista) {
    try {
      importarGrupo(grupo, idsCategorias, resumen);
    } catch (error) {
      resumen.errores.push({ titulo: grupo.titulo, autor: grupo.autor, error: error.message });
    }
  }
}

/**
 * Busca un libro ya importado. Un ISBN repetido solo cuenta como el mismo
 * libro si el título o el autor se parecen (hay ISBN mal tecleados).
 */
function buscarLibroExistente(grupo) {
  if (grupo.isbn) {
    for (const fila of listarLibrosPorIsbn(grupo.isbn)) {
      if (similitud(fila.titulo, grupo.titulo) >= 0.45 || similitud(fila.autor, grupo.autor) >= 0.7) {
        return fila;
      }
    }
  }

  return buscarLibroPorTituloAutor(grupo.tituloNormalizado, grupo.autorNormalizado);
}

function importarGrupo(grupo, idsCategorias, resumen) {
  const existente = buscarLibroExistente(grupo);

  let idLibro = existente?.id ?? null;

  if (!idLibro) {
    const codigo = siguienteCodigoLibro();
    idLibro = crearLibro({
      codigo,
      titulo: grupo.titulo,
      tituloNormalizado: grupo.tituloNormalizado,
      autor: grupo.autor,
      autorNormalizado: grupo.autorNormalizado,
      editorial: grupo.editorial,
      anioPublicacion: grupo.anioPublicacion,
      descripcion: null,
      isbn: grupo.isbn,
      edicion: grupo.edicion,
      paisCiudad: grupo.paisCiudad,
      cdd: grupo.cdd,
      cut: grupo.cut,
      categoriaId: idsCategorias.get(grupo.centena)
    });
    resumen.librosCreados += 1;
    const nombreCategoria = CATEGORIAS.find((c) => c.centena === grupo.centena)?.nombre ?? 'Otra';
    resumen.porCategoria[nombreCategoria] = (resumen.porCategoria[nombreCategoria] ?? 0) + 1;
  } else {
    resumen.librosExistentes += 1;
  }

  // Portada: solo se completa si el libro aún no tiene una.
  const entradaPortada = cache.entradas[grupo.clave];
  const fila = obtenerDb().prepare('SELECT portada_ruta FROM libros WHERE id = ?').get(idLibro);
  if (
    entradaPortada?.estado === 'ok' &&
    entradaPortada.archivo &&
    archivoPortadaExiste(entradaPortada) &&
    !fila?.portada_ruta
  ) {
    actualizarPortadaLibro(idLibro, entradaPortada.archivo);
    resumen.portadasAplicadas += 1;
  }

  // Ejemplares: se conservan los existentes y se agregan los que falten.
  const codigoLibro = obtenerDb().prepare('SELECT codigo FROM libros WHERE id = ?').get(idLibro).codigo;
  const actuales = new Set(
    obtenerDb().prepare('SELECT codigo FROM ejemplares WHERE libro_id = ?').all(idLibro).map((e) => e.codigo)
  );
  const codigos = codigosEjemplares(grupo, codigoLibro, actuales);

  for (const codigo of codigos) {
    if (actuales.has(codigo)) continue;
    crearEjemplar({ libroId: idLibro, codigo, estado: 'disponible' });
    resumen.ejemplaresCreados += 1;
  }
}

/* ------------------------------------------------------------------ */
/* Ejecución                                                          */
/* ------------------------------------------------------------------ */

/**
 * Elimina imágenes de portadas que ya no referencia ni la caché ni la base
 * (por ejemplo, archivos a medio escribir cuando se interrumpe el proceso).
 */
function limpiarPortadasHuerfanas() {
  const carpeta = path.join(config.storageDir, 'portadas');
  if (!fs.existsSync(carpeta)) return 0;

  const referenciados = new Set(
    Object.values(cache.entradas)
      .filter((entrada) => entrada.estado === 'ok' && entrada.archivo)
      .map((entrada) => path.basename(entrada.archivo))
  );

  for (const fila of obtenerDb().prepare('SELECT portada_ruta FROM libros WHERE portada_ruta IS NOT NULL').all()) {
    referenciados.add(path.basename(fila.portada_ruta));
  }

  let eliminados = 0;
  for (const archivo of fs.readdirSync(carpeta)) {
    if (!archivo.endsWith('.webp') || referenciados.has(archivo)) continue;
    fs.rmSync(path.join(carpeta, archivo), { force: true });
    eliminados += 1;
  }

  return eliminados;
}

function crearResumen() {
  return {
    librosCreados: 0,
    librosExistentes: 0,
    ejemplaresCreados: 0,
    portadasAplicadas: 0,
    porCategoria: {},
    errores: []
  };
}

async function main() {
  console.log('');
  console.log('  Importación del inventario — Biblioteca UEEA');
  console.log('  --------------------------------------------');
  console.log(`  Archivo: ${rutaExcel}`);
  console.log(`  Hojas: ${hojas.map((h) => `${h.nombre} (${h.registros.length})`).join(', ')}`);
  console.log(`  Registros leídos: ${todos.length}`);
  console.log(`  Libros únicos detectados: ${grupos.length}`);
  console.log(`  Ejemplares esperados: ${grupos.reduce((suma, g) => suma + g.copias, 0)}`);
  if (limite) console.log(`  Límite aplicado: ${limite} libros`);

  if (soloSimular) {
    const porCategoria = {};
    for (const grupo of gruposProcesar) {
      const nombre = CATEGORIAS.find((c) => c.centena === grupo.centena)?.nombre ?? 'Otra';
      porCategoria[nombre] = (porCategoria[nombre] ?? 0) + 1;
    }
    console.log('  Modo simulación: no se escribió nada.');
    console.log('  Libros por categoría:', JSON.stringify(porCategoria, null, 2));
    return;
  }

  inicializarBase();

  // Respaldo previo de la base real.
  const db = obtenerDb();
  if (fs.existsSync(config.dbPath)) {
    const carpetaRespaldos = path.join(config.storageDir, 'respaldos');
    fs.mkdirSync(carpetaRespaldos, { recursive: true });
    const destino = path.join(carpetaRespaldos, `biblioteca-antes-de-importar-${marcaTiempo()}.db`);
    await db.backup(destino);
    console.log(`  Respaldo de la base: ${destino}`);
  }

  const idsCategorias = asegurarCategorias();
  console.log(`  Categorías aseguradas: ${idsCategorias.size}`);

  if (!sinPortadas) {
    console.log('  Buscando portadas (puede tardar varios minutos)...');
    await cargarPlaceholderConocido();
    await procesarPortadas(gruposProcesar);
    const descartadas = descartarPortadasRepetidas();
    guardarCache();
    if (descartadas) console.log(`  Portadas genéricas descartadas: ${descartadas}`);
  }

  const resumen = crearResumen();
  importarGrupos(gruposProcesar, idsCategorias, resumen);

  const huerfanas = limpiarPortadasHuerfanas();
  if (huerfanas) console.log(`  Imágenes huérfanas eliminadas: ${huerfanas}`);

  const portadasOk = gruposProcesar.filter((g) => cache.entradas[g.clave]?.estado === 'ok').length;
  const pendientes = sinPortadas
    ? []
    : gruposProcesar
        .filter((g) => cache.entradas[g.clave]?.estado !== 'ok')
        .map((g) => ({
          titulo: g.titulo,
          autor: g.autor,
          isbn: g.isbn,
          motivo: cache.entradas[g.clave]?.mensaje ?? 'Sin portada'
        }));

  const informe = {
    generadoEn: new Date().toISOString(),
    excel: path.resolve(rutaExcel),
    hojas: hojas.map((h) => ({ nombre: h.nombre, registros: h.registros.length })),
    registrosExcel: todos.length,
    librosUnicos: grupos.length,
    librosProcesados: gruposProcesar.length,
    ejemplaresEsperados: gruposProcesar.reduce((suma, g) => suma + g.copias, 0),
    ...resumen,
    portadasOk,
    portadasPendientes: sinPortadas ? null : pendientes.length,
    portadasProcesadas: !sinPortadas,
    pendientes,
    duplicados: {
      registrosAgrupados: todos.length - grupos.length,
      detalle:
        'Los registros repetidos entre la hoja BIBLIOTECA y las hojas de categoría corresponden a los mismos ejemplares físicos; se agruparon y se tomó el máximo por hoja.'
    }
  };

  fs.mkdirSync(carpetaImportacion, { recursive: true });
  const rutaInforme = path.join(carpetaImportacion, `informe-${marcaTiempo()}.json`);
  fs.writeFileSync(rutaInforme, JSON.stringify(informe, null, 2), 'utf8');

  console.log('');
  console.log('  RESULTADO');
  console.log(`  Libros creados: ${resumen.librosCreados}`);
  console.log(`  Libros ya existentes (omitidos): ${resumen.librosExistentes}`);
  console.log(`  Ejemplares creados: ${resumen.ejemplaresCreados}`);
  console.log(`  Portadas aplicadas: ${resumen.portadasAplicadas} (${portadasOk} encontradas)`);
  if (!sinPortadas) console.log(`  Libros sin portada: ${pendientes.length}`);
  if (resumen.errores.length) console.log(`  Errores durante la importación: ${resumen.errores.length}`);
  console.log(`  Informe: ${rutaInforme}`);
  console.log('');
}

try {
  await main();
} catch (error) {
  console.error('La importación no pudo completarse:', error);
  process.exitCode = 1;
} finally {
  cerrarDb();
}
