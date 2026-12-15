# ESTADO DEL PROYECTO — Biblioteca UEEA

**Última actualización:** 2026-12-15  
**Ubicación del proyecto:** `C:\Users\I'm_Marxz\Desktop\Biblioteca-UEEA-main` (esta computadora; antes `C:\Users\luisa\Downloads\Mi pag web\biblioteca-ueea`)  
**Estado del proyecto:** **EN CURSO (2026-12-15)**. Etapa 3 en cierre; avance guardado en GitHub (`programbot65/Biblioteca-UEEA`).  
**Etapa actual:** Etapa 3 — Diseño público, en cierre. La interfaz pública (inicio, navegación, catálogo, ficha y 404) está construida y revisada en escritorio; queda la **revisión visual en móvil y tableta**.  
**Última etapa completada:** Etapa 2 — Preparación del servidor y base de datos.  
**Estado real:** el servidor, la base de datos, el esquema, la API pública del catálogo, la interfaz pública y **21 pruebas automáticas** funcionan. El panel administrativo, los préstamos y el lector digital todavía no existen. La base real sigue sin datos de libros, estudiantes ni administradores.

---

## Cómo retomar el proyecto en una conversación nueva

1. Leer completo este archivo.
2. Revisar que la estructura real coincida con la sección 6.
3. Ejecutar `npm.cmd test` y confirmar **21 pruebas correctas** (13 de la API pública, 7 de páginas y 1 de salud).
4. Continuar exactamente por la **sección 11 — Próxima tarea exacta**. No repetir las etapas 1 y 2 ni la interfaz pública ya construida.
5. Antes de modificar código, explicar qué se hará y por qué.
6. Al terminar la etapa, actualizar este archivo con resultados reales y pruebas ejecutadas.

---

## Reglas de continuidad

1. Antes de modificar el proyecto, leer este archivo y revisar los archivos reales.
2. El código y las pruebas reales tienen prioridad sobre este documento. Si hay diferencias, corregir el documento.
3. No reiniciar el proyecto ni repetir etapas ya completadas.
4. No eliminar ni reemplazar código que ya funciona sin explicar el motivo.
5. No cambiar decisiones importantes sin explicar primero la razón y pedir aprobación.
6. No marcar como terminado algo que no se haya ejecutado y comprobado.
7. Actualizar este archivo al final de cada etapa y antes de cerrar una conversación larga.
8. Mantener los datos reales fuera de las pruebas. Usar bases temporales para test.
9. No usar datos ficticios en `storage/biblioteca.db` como si fueran datos reales de la biblioteca.
10. No exponer `storage/` ni archivos PDF mediante rutas públicas directas.
11. No realizar operaciones de Git (iniciar repositorio, commits o subidas) hasta que la usuaria lo indique expresamente.

---

## 1. Nombre y objetivo del proyecto

**Nombre:** Sistema web de gestión de la biblioteca de la Unidad Educativa Ecuatoriana Austriaca — “Biblioteca UEEA”.

**Objetivo:** gestionar, organizar, buscar y consultar digitalmente los recursos bibliográficos de la biblioteca institucional, facilitando el trabajo del encargado y permitiendo que los estudiantes consulten el catálogo y soliciten préstamos sin crear cuentas.

**Alcance principal:**

- Catálogo público sin inicio de sesión.
- Búsqueda por título, autor y código; filtros por categoría y disponibilidad.
- Registro y administración de libros, ejemplares y categorías.
- Préstamos, devoluciones, renovaciones, fechas límite y control de disponibilidad.
- Estudiantes registrados automáticamente mediante la cédula.
- Panel administrativo privado y protegido desde el servidor.
- Lectura digital únicamente con un préstamo activo y vigente.
- Base de datos SQLite persistente.
- Copias de seguridad y documentación para Visual Studio Code.

---

## 2. Etapas del proyecto

| Etapa | Estado | Observación |
|---|---|---|
| 1. Planificación | Completada | Se definieron arquitectura, carpetas, base de datos, API, seguridad, diseño y pruebas. No generó archivos de código. |
| 2. Preparación | Completada y probada | Servidor Express, SQLite, esquema, configuración inicial, páginas provisionales y 4 pruebas automáticas. |
| 3. Diseño público | **En cierre** | API pública, pruebas e interfaz pública construidas (inicio, navegación, catálogo, ficha y 404). La revisión visual de inicio sigue en curso. |
| 4. Administración | Pendiente | Login, sesión, panel, libros, ejemplares, categorías y estudiantes. |
| 5. Préstamos | Pendiente | Solicitud del estudiante desde la web, límite y días máximos configurables, disponibilidad, confirmación con fecha de devolución, devoluciones, renovaciones y configuración. |
| 6. Lectura digital | Pendiente | Carga de PDF, tokens, lector PDF.js y revocación por devolución o vencimiento. |
| 7. Pruebas y cierre | Pendiente | Pruebas completas, seguridad, responsive, respaldo, README final y comprobaciones obligatorias. |

---

## 3. Situación de la pausa (2026-12-14)

Se revisó el proyecto real antes de actualizar este documento. Resultado de la revisión:

- Se leyeron `package.json`, `.env`, `README.md`, `src/app.js`, `src/config.js`, `src/server.js`, `src/database/conexion.js`, `src/database/esquema.sql`, `src/database/inicializacion.js`, `tests/helpers.js`, `tests/salud.test.js`, `tests/paginas.test.js`, `public/index.html`, `public/css/global.css` y la estructura completa de archivos.
- Se ejecutó `npm.cmd test`: **4 pruebas ejecutadas, 4 correctas, 0 fallidas** (duración aproximada: 12,3 s).
- Se inspeccionó la base real en modo **solo lectura**:
  - 10 tablas creadas;
  - `user_version = 1`;
  - `journal_mode = wal`;
  - `configuracion` con 6 filas iniciales;
  - 0 filas en `libros`, `ejemplares`, `categorias`, `estudiantes`, `administradores`, `prestamos`, `devoluciones`, `accesos_lectura` y `sesiones_admin`.
- Se usó un script temporal de inspección en `scripts/_estado-pausa.mjs`; después de ejecutarlo se eliminó.
- **No se modificó código funcional.** El único archivo del proyecto que se actualizó es este documento.
- No hay servidor en ejecución. El puerto 3000 quedó libre tras las comprobaciones anteriores.

### Reanudación — 2026-12-14

- Se releyó este documento y se revisó el código real antes de modificar archivos funcionales.
- Se confirmó la línea base con `npm.cmd test`: **4 pruebas ejecutadas, 4 correctas, 0 fallidas** antes de los cambios.
- Se completó la primera parte de la Etapa 3: base temporal para pruebas y API pública del catálogo.
- Se ejecutó `npm.cmd test` al terminar: **17 pruebas ejecutadas, 17 correctas, 0 fallidas** (en ese momento; hoy son 21).
- Se inspeccionó la base real en modo solo lectura: sigue con 0 filas en las tablas de datos y 6 filas en `configuracion`; `user_version = 1` y `journal_mode = wal`.
- No se usaron datos ficticios en `storage/biblioteca.db`; todos los datos de prueba viven en bases temporales.
- No quedaron carpetas temporales de prueba ni scripts temporales en el proyecto.

### Interfaz pública y pausa — 2026-12-14

- Se completó la segunda parte de la Etapa 3: página de inicio, navegación compartida, catálogo, ficha del libro, página 404 y sistema de diseño en CSS.
- El diseño visual vigente es futurista y elegante, con azul oscuro, violeta y cian translúcido (la decisión 23 quedó superada; ver decisiones 35–40).
- `npm.cmd test`: **21 pruebas ejecutadas, 21 correctas, 0 fallidas** (13 de la API pública, 7 de páginas y 1 de salud). Comprobado de nuevo antes de esta pausa.
- Se revisaron capturas de escritorio de inicio, catálogo y ficha. La **interfaz de inicio sigue en revisión visual** y falta la comprobación en móvil y tableta.
- Se corrigió un desborde horizontal en inicio y un ajuste menor de la portada en la ficha (`height: auto`), sin cambios en la lógica.
- La base real no se tocó: sigue con 0 filas en las tablas de datos y 6 filas en `configuracion`.
- Queda `scripts/_ui-demo.mjs` como script temporal de demostración con una base fuera del proyecto; debe eliminarse al cerrar la revisión visual.
- La usuaria registró nuevas decisiones sobre préstamos (sección 9) y pidió **no implementarlas todavía**.
- Proyecto pausado por hoy. **No se realizó ninguna operación de Git.**

### Reanudación en esta computadora — 2026-12-15

- El proyecto se continúa desde `C:\Users\I'm_Marxz\Desktop\Biblioteca-UEEA-main`, conectado al repositorio de GitHub `programbot65/Biblioteca-UEEA`.
- Entorno preparado: Python 3.12.10, `npm.cmd install` (71 paquetes) y `better-sqlite3` 13.2.0 compilado y cargando correctamente (SQLite 3.54.1). Node `v24.19.0`, npm `11.17.0`.
- `.env` creado a partir de `.env.example`.
- `npm.cmd run db:init` ejecutado. Inspección en solo lectura de `storage/biblioteca.db`: 10 tablas, 6 filas en `configuracion`, `user_version = 1`, `journal_mode = wal`, `foreign_keys = 1` y 0 filas en las demás tablas. Sin datos ficticios.
- `npm.cmd test`: **21 pruebas ejecutadas, 21 correctas, 0 fallidas** (13 de la API pública, 7 de páginas y 1 de salud) en esta computadora.
- Se completó la revisión estática de la interfaz, la accesibilidad y la documentación. Los hallazgos (foco visible débil en campos, contraste del botón principal y del placeholder, anclas sin `scroll-margin-top`, enlace extendido de las tarjetas, código muerto menor) se comprueban en navegador al cerrar la Etapa 3.
- La Etapa 3 sigue **en cierre**: revisión visual en navegador (390/768/1024 px), interacciones reales, accesibilidad y contraste, limpieza de `scripts/_ui-demo.mjs` y actualización de `README.md`.
- No se avanzó a la Etapa 4.
- Revisión en el navegador integrado (ancho de escritorio ≈1000 px): inicio, catálogo y ficha sin errores de consola, sin desborde horizontal y con datos de la base demo. Comprobados la búsqueda desde inicio, las categorías, los filtros, el orden, la paginación, atrás/adelante, el estado vacío y los cuatro casos de la ficha (id válido, inexistente, sin id e inválido), además de los relacionados.
- Lighthouse: inicio 100/100/100, ficha 100/100/100 y catálogo 98 → 100 después de corregir el orden de encabezados.
- Correcciones de accesibilidad: `h2` oculto en el catálogo, `:target { scroll-margin-top: 5rem }`, placeholder con opacidad 1 y eliminación de un selector muerto en `inicio.js`.
- `npm.cmd test` después de las correcciones: **21/21 correctas**.
- Git: repositorio local conectado a `https://github.com/programbot65/Biblioteca-UEEA.git` y avance subido.

---

## 4. Funcionalidades implementadas que funcionan realmente

### Servidor

- Express 5 configurado y funcionando.
- Arranque con `npm.cmd run dev` y `npm.cmd start`.
- Cierre ordenado con `Ctrl + C`.
- Página pública de inicio en `/` (en revisión visual).
- Catálogo en `/pages/catalogo` y ficha en `/pages/detalle-libro?id=...` (rutas limpias sin extensión).
- Página 404 en HTML.
- Ruta `GET /api/salud` con respuesta JSON.
- Respuesta JSON 404 para rutas `/api/*` inexistentes.
- Cabeceras de seguridad con Helmet y política CSP.
- Sin CDN, sin fuentes externas y sin scripts en línea.

### Base de datos

- SQLite mediante `better-sqlite3`.
- Archivo: `storage/biblioteca.db`.
- WAL activo, claves foráneas activas y `busy_timeout`.
- Esquema con 10 tablas:
  - `categorias`
  - `libros`
  - `ejemplares`
  - `estudiantes`
  - `administradores`
  - `prestamos`
  - `devoluciones`
  - `accesos_lectura`
  - `sesiones_admin`
  - `configuracion`
- Restricciones de códigos únicos, cédulas únicas y categorías normalizadas únicas.
- Índice único parcial que impide dos préstamos activos del mismo ejemplar.
- Configuración inicial:
  - máximo 3 préstamos por estudiante;
  - 7 días de préstamo;
  - renovación permitida;
  - máximo 1 renovación;
  - 7 días por renovación;
  - bloqueo de nuevos préstamos si hay vencidos.
- `npm.cmd run db:init` es idempotente: no borra datos existentes.

### API pública del catálogo

- `GET /api/inicio` — cifras reales y reglas públicas.
- `GET /api/categorias` — categorías con cantidad de títulos activos.
- `GET /api/libros` — búsqueda por título, autor y código; filtros por categoría y disponibilidad; orden y paginación.
- `GET /api/libros/:id` — ficha pública sin datos de estudiantes ni préstamos.
- `GET /api/libros/:id/portada` — portada válida o imagen provisional.
- Búsqueda normalizada sin tildes ni mayúsculas, con escape de comodines `LIKE`.
- Validación de parámetros con errores JSON 400 y 404.
- Portadas servidas solo desde `storage/portadas/`, con protección contra rutas `..`.

### Pruebas ejecutadas

- `npm.cmd test`: **21 pruebas ejecutadas, 21 correctas, 0 fallidas** (última ejecución: 2026-12-14, antes de la pausa).
- Las pruebas usan una base SQLite temporal en la carpeta temporal del sistema. No abren `storage/biblioteca.db`.
- Los datos de prueba están identificados con prefijo `TEST-` en `tests/datos-prueba.js`.
- Las 13 pruebas de la API cubren: inicio, categorías, listado, búsqueda sin tildes, filtros, paginación, orden, parámetros inválidos, ficha, 404, portada provisional, protección de rutas y ausencia de datos privados.
- Las 7 pruebas de páginas cubren: inicio, catálogo, ficha, recursos visuales (CSS/JS/logo), ausencia de CDN y de estilos/scripts en línea, 404 de API y 404 de página. La prueba de salud comprueba `GET /api/salud`.
- Comprobación adicional del esquema (ejecutada antes de la pausa):
  - códigos de libro duplicados rechazados;
  - dos préstamos activos del mismo ejemplar rechazados;
  - claves foráneas y préstamos en ejemplares distintos funcionando.
- Servidor probado con HTTP real (antes de la pausa): `/api/salud` respondió 200 y `/` respondió 200.
- El puerto 3000 quedó libre al terminar esas pruebas.

### Lo que todavía no funciona

- No está cerrada la revisión visual de la interfaz de inicio (móvil y tableta pendientes).
- No existe formulario de solicitud de préstamo para estudiantes.
- No existe panel administrativo ni configuración editable de préstamos.
- No existe login ni creación de administrador.
- No hay CRUD de libros, ejemplares ni categorías.
- No hay estudiantes ni préstamos registrados.
- No hay lector PDF.
- No hay carga de portadas ni documentos.
- No hay respaldo automático.
- No hay pruebas automatizadas de navegador, responsive ni accesibilidad (solo pruebas HTTP de las páginas).

---

## 5. Funcionalidades pendientes

### Etapa 3 — Diseño público (en cierre)

**Completado:**

- API pública del catálogo.
- Búsqueda sin tildes por título, autor y código.
- Filtros por categoría y disponibilidad.
- Paginación y orden.
- Pruebas de la API pública con base temporal.
- Página de inicio definitiva (en revisión visual).
- Navegación pública y menú móvil accesible.
- Catálogo de libros con buscador, filtros, orden, paginación y sincronización con la URL.
- Ficha pública del libro con disponibilidad y títulos relacionados.
- Página 404 rediseñada.
- Diseño adaptable implementado para computadora, tableta y celular.
- Pruebas de las páginas (7) y de salud (1): 21 pruebas en total.

**Pendiente:**

- Cerrar la revisión visual de inicio (escritorio revisado; móvil y tableta pendientes).
- Comprobar interacciones reales en navegador (búsqueda, filtros, orden, paginación, atrás/adelante, enlaces a ficha).
- Pasada de accesibilidad y contraste; Lighthouse si el entorno lo permite.
- Limpiar los artefactos temporales de la demo (`scripts/_ui-demo.mjs`, base y capturas fuera del proyecto).
- Actualizar `README.md` con la Etapa 3.

### Etapa 4 — Administración

- Comando `npm.cmd run admin:crear`.
- Login con usuario y contraseña.
- Hash scrypt, sesiones en base y token CSRF.
- Protección de páginas `/admin` y de la API administrativa.
- Panel con cifras reales.
- CRUD de libros.
- Gestión de ejemplares.
- Gestión de categorías.
- Consulta de estudiantes.
- Carga de portadas.
- Carga de PDF autorizados.
- Pruebas de autenticación y permisos.

### Etapa 5 — Préstamos

- Formulario público de solicitud desde la web (sin cuenta ni login).
- Identificación del estudiante con cédula y nombre.
- Elección de los días de préstamo por el estudiante, dentro de un máximo configurable.
- Cálculo automático de la fecha de devolución según los días elegidos.
- Validación de días, disponibilidad y límite de préstamos.
- Límite máximo de libros por estudiante configurable desde el panel.
- Registro automático del estudiante por cédula.
- Registro automático del préstamo cuando se cumplan todas las condiciones.
- Bloqueo por préstamos vencidos.
- Confirmación con código de préstamo y fecha de devolución.
- Devoluciones.
- Renovaciones (cantidad y días configurables).
- Configuración editable desde el panel y reflejada automáticamente en las reglas públicas.
- Sustitución del texto provisional «Acércate al encargado de la biblioteca…» por el formulario real.
- Pruebas de concurrencia y duplicados.

### Etapa 6 — Lectura digital

- Token aleatorio por préstamo.
- Token almacenado únicamente como hash.
- Enlace de lectura con token después de `#`.
- Lector con PDF.js.
- Navegación por páginas y zoom.
- Revocación al devolver.
- Bloqueo al vencer.
- Botón “Leer libro” solo en confirmación o consulta de préstamo vigente.
- Pruebas de acceso no autorizado.

### Etapa 7 — Cierre

- Pruebas completas.
- Revisión de seguridad.
- Pruebas responsive y de teclado.
- Respaldo y restauración.
- README definitivo.
- Revisión de las 20 comprobaciones obligatorias.
- Actualización final de este archivo.

---

## 6. Estructura actual de carpetas y archivos

```text
biblioteca-ueea/
├─ .env                         Configuración local (no se versiona)
├─ .env.example                 Plantilla de configuración
├─ .editorconfig
├─ .gitignore
├─ .vscode/
│  ├─ extensions.json
│  ├─ launch.json
│  └─ settings.json
├─ ESTADO_DEL_PROYECTO.md       Este archivo
├─ README.md
├─ package.json
├─ package-lock.json
├─ node_modules/                Dependencias instaladas (no se versiona)
├─ public/
│  ├─ index.html                Inicio definitivo (en revisión visual)
│  ├─ 404.html                  Página no encontrada rediseñada
│  ├─ css/
│  │  ├─ global.css             Sistema de diseño: tokens, base y componentes
│  │  ├─ navegacion.css         Cabecera, menú móvil y pie
│  │  ├─ inicio.css             Composición del inicio
│  │  ├─ catalogo.css           Catálogo, filtros y paginación
│  │  ├─ detalle.css            Ficha del libro
│  │  └─ libros.css             Tarjetas de libro y esqueletos compartidos
│  ├─ img/
│  │  ├─ logo-biblioteca.svg    Logo provisional de la biblioteca
│  │  └─ portada-provisional.svg  Imagen provisional de portada
│  ├─ js/
│  │  ├─ comun.js               Utilidades de API y tarjetas compartidas
│  │  ├─ navegacion.js          Menú móvil accesible
│  │  ├─ inicio.js              Cifras, categorías y novedades
│  │  ├─ catalogo.js            Filtros, orden, paginación y URL
│  │  └─ detalle-libro.js      Ficha, disponibilidad y relacionados
│  └─ pages/
│     ├─ catalogo.html
│     └─ detalle-libro.html
├─ scripts/
│  ├─ inicializar.js            Comando db:init
│  └─ _ui-demo.mjs              TEMPORAL: datos de demostración; se elimina al cerrar la revisión visual
├─ src/
│  ├─ app.js                    Express, Helmet, /api/salud, API pública y errores
│  ├─ config.js                 Lectura de .env y rutas
│  ├─ server.js                 Arranque y cierre del servidor
│  ├─ controllers/
│  │  └─ publicas.controller.js Respuestas JSON e imagen de portada
│  ├─ database/
│  │  ├─ conexion.js            better-sqlite3, WAL, claves foráneas y abrirDb()
│  │  ├─ esquema.sql            Tablas, índices y restricciones
│  │  └─ inicializacion.js      Esquema y configuración inicial
│  ├─ repositories/
│  │  ├─ categorias.repo.js     Categorías con títulos activos
│  │  ├─ configuracion.repo.js  Reglas públicas de préstamo
│  │  └─ libros.repo.js         Consultas del catálogo
│  ├─ routes/
│  │  └─ publicas.routes.js     Rutas /api/inicio, /api/categorias y /api/libros
│  ├─ services/
│  │  ├─ categorias.service.js  DTO de categorías
│  │  └─ libros.service.js      Validación, búsqueda, paginación y portadas
│  └─ utils/
│     ├─ errores.js             ErrorHttp para respuestas controladas
│     └─ texto.js               Normalización sin tildes y escape de LIKE
├─ storage/
│  ├─ biblioteca.db             Base real (no se versiona)
│  ├─ biblioteca.db-wal         Archivo WAL generado por SQLite
│  ├─ biblioteca.db-shm         Archivo compartido generado por SQLite
│  ├─ documentos/.gitkeep       PDF privados (vacío)
│  ├─ portadas/.gitkeep         Portadas (vacío)
│  └─ respaldos/.gitkeep        Copias de seguridad (vacío)
└─ tests/
   ├─ helpers.js                App y base temporal aislada por prueba
   ├─ datos-prueba.js           Datos TEST-* para bases temporales
   ├─ salud.test.js
   ├─ paginas.test.js           Pruebas HTTP de las páginas públicas
   └─ catalogo.test.js          Pruebas de la API pública
```

Ya existen `src/routes/`, `src/repositories/`, `src/services/`, `src/controllers/`, `src/utils/` y la interfaz pública completa en `public/`. El panel `/admin` todavía no existe.

---

## 7. Archivos creados y modificados por etapa

### Etapa 1 — Planificación

No se crearon archivos. Se definieron en la conversación:

- arquitectura por capas;
- estructura de carpetas;
- esquema de base de datos;
- API pública y administrativa;
- flujos de préstamo, devolución, renovación y lectura;
- autenticación, sesiones y CSRF;
- diseño visual;
- plan de pruebas y etapas.

### Etapa 2 — Preparación

**Creados:**

- `package.json`
- `package-lock.json` (generado por npm)
- `.env`
- `.env.example`
- `.gitignore`
- `.editorconfig`
- `.vscode/extensions.json`
- `.vscode/settings.json`
- `.vscode/launch.json`
- `README.md`
- `src/config.js`
- `src/app.js`
- `src/server.js`
- `src/database/conexion.js`
- `src/database/esquema.sql`
- `src/database/inicializacion.js`
- `scripts/inicializar.js`
- `public/index.html`
- `public/404.html`
- `public/css/global.css`
- `tests/helpers.js`
- `tests/salud.test.js`
- `tests/paginas.test.js`
- `storage/portadas/.gitkeep`
- `storage/documentos/.gitkeep`
- `storage/respaldos/.gitkeep`
- `storage/biblioteca.db` (generado por `db:init`, no versionado)

**Modificados:** ninguno, porque era la primera implementación.

### Etapa 2.1 — Continuidad

- Creado `ESTADO_DEL_PROYECTO.md`.
- Se agregó una referencia a este archivo en `README.md`.
- No se modificó código funcional.

### Pausa — 2026-12-14

- Revisión completa del código y de la estructura real.
- Ejecución de `npm.cmd test`: 4/4 correctas.
- Inspección de solo lectura de la base real: tablas vacías salvo `configuracion` (6 filas).
- Actualización completa de `ESTADO_DEL_PROYECTO.md`.
- Script temporal `scripts/_estado-pausa.mjs` creado, ejecutado y eliminado.
- **No se modificó código funcional.**

### Etapa 3 — Primera parte (2026-12-14)

**Creados:**

- `src/utils/texto.js`
- `src/utils/errores.js`
- `src/repositories/configuracion.repo.js`
- `src/repositories/categorias.repo.js`
- `src/repositories/libros.repo.js`
- `src/services/categorias.service.js`
- `src/services/libros.service.js`
- `src/controllers/publicas.controller.js`
- `src/routes/publicas.routes.js`
- `public/img/portada-provisional.svg`
- `tests/datos-prueba.js`
- `tests/catalogo.test.js`

**Modificados:**

- `src/database/conexion.js` — se añadió `abrirDb(ruta)` para bases temporales; `obtenerDb()` y `cerrarDb()` mantienen su comportamiento.
- `src/app.js` — se montaron las rutas públicas y se manejó `ErrorHttp`.
- `tests/helpers.js` — cada prueba arranca con una base temporal aislada y la limpia al terminar.
- `ESTADO_DEL_PROYECTO.md` y `README.md` — documentación de la etapa.

**Comprobaciones:**

- `npm.cmd test`: 17/17 correctas (en ese momento; hoy son 21).
- Base real inspeccionada en modo solo lectura: 0 filas en tablas de datos, 6 filas en `configuracion`, `user_version = 1`, `journal_mode = wal`.
- Script temporal `scripts/_verificar-estado.mjs` creado, ejecutado y eliminado.
- Sin carpetas temporales de prueba pendientes.

### Etapa 3 — Segunda parte (2026-12-14)

**Creados:**

- `public/css/navegacion.css`
- `public/css/inicio.css`
- `public/css/catalogo.css`
- `public/css/detalle.css`
- `public/css/libros.css`
- `public/js/comun.js`
- `public/js/navegacion.js`
- `public/js/inicio.js`
- `public/js/catalogo.js`
- `public/js/detalle-libro.js`
- `public/pages/catalogo.html`
- `public/pages/detalle-libro.html`
- `public/img/logo-biblioteca.svg`

**Modificados:**

- `public/index.html` — inicio definitivo con datos de la API.
- `public/404.html` — rediseño con el nuevo sistema visual.
- `public/css/global.css` — nuevo sistema de diseño (azul oscuro, violeta y cian).
- `public/img/portada-provisional.svg` — portada provisional rediseñada.
- `public/css/detalle.css` — ajuste menor `height: auto` en la portada durante la revisión visual (sin cambios de lógica).
- `tests/paginas.test.js` — de 3 a 7 pruebas de páginas.
- `ESTADO_DEL_PROYECTO.md` — esta actualización.

**Comprobaciones:**

- `npm.cmd test`: **21/21 correctas** (verificado de nuevo antes de la pausa).
- Capturas de escritorio de inicio, catálogo y ficha revisadas; la interfaz de inicio sigue en revisión visual y falta la comprobación móvil/tableta.
- Se corrigió el desborde horizontal de inicio.
- La base real no se modificó.
- `README.md` todavía no refleja la Etapa 3; queda pendiente.
- Ninguna operación de Git.

---

## 8. Tecnologías, dependencias y comandos

### Entorno comprobado

- Windows.
- Node.js **v22.23.4**.
- npm **10.9.9**.
- Visual Studio Code.
- Git no está instalado; es opcional por ahora.

### Dependencias instaladas

| Dependencia | Versión | Uso |
|---|---|---|
| `express` | 5.3.0 | Servidor y rutas HTTP. |
| `better-sqlite3` | 13.2.0 | Base de datos SQLite síncrona y transacciones. |
| `dotenv` | 18.0.10 | Lectura de `.env`. |
| `cookie-parser` | 1.4.7 | Lectura de cookies para sesiones futuras. |
| `helmet` | 9.0.0 | Cabeceras de seguridad y CSP. |

### Dependencias previstas, todavía no instaladas

- `multer` para subir portadas y PDF.
- `pdfjs-dist` para el lector digital.
- `node:test` ya viene incluido en Node y se usa para las pruebas.

### Tecnologías y criterios

- HTML5, CSS3 y JavaScript del navegador sin frameworks.
- Aplicación multipágina, no SPA.
- Node.js + Express.
- SQLite con SQL directo y consultas preparadas.
- Sin ORM.
- Sin Bootstrap, Tailwind, React, Vue ni Angular.
- Sin CDN ni Google Fonts.
- PDF.js local en el futuro.
- Pruebas con `node:test`.
- Base de datos temporal para pruebas, nunca la base real.

### Comandos

```powershell
cd "C:\Users\I'm_Marxz\Desktop\Biblioteca-UEEA-main"
npm.cmd install
npm.cmd run db:init
npm.cmd run dev
npm.cmd test
npm.cmd start
```

### Direcciones

- Inicio: `http://127.0.0.1:3000/`
- Catálogo: `http://127.0.0.1:3000/pages/catalogo`
- Ficha del libro: `http://127.0.0.1:3000/pages/detalle-libro?id=1`
- Salud del servidor: `http://127.0.0.1:3000/api/salud`
- API pública del catálogo:
  - `http://127.0.0.1:3000/api/inicio`
  - `http://127.0.0.1:3000/api/categorias`
  - `http://127.0.0.1:3000/api/libros`
  - `http://127.0.0.1:3000/api/libros/:id`
  - `http://127.0.0.1:3000/api/libros/:id/portada`
- Panel administrativo: todavía no existe; se implementará en `/admin` en la Etapa 4.

La revisión visual se hizo con un servidor temporal en el puerto 3100 y una base de demostración fuera del proyecto; ese servidor no forma parte del sistema real.

La base real está vacía de libros, por lo que la API devuelve cifras en cero y listas vacías hasta que se implemente el panel administrativo y se registren los primeros libros.

### Nota de PowerShell

En este equipo, PowerShell bloquea `npm.ps1` por la política de ejecución. Por eso se usa `npm.cmd`. Si se quiere habilitar `npm` normal:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

No es obligatorio. El proyecto funciona con `npm.cmd`.

---

## 9. Decisiones importantes ya tomadas

1. **Aplicación multipágina** con HTML, CSS y JavaScript separados. No SPA.
2. **Sin frameworks frontend**. Se usa JavaScript nativo para que el proyecto sea comprensible y modificable.
3. **Express 5** como servidor.
4. **better-sqlite3** como driver SQLite, por ser estable, síncrono, con transacciones y respaldos. No se usa `node:sqlite` experimental.
5. **Sin ORM**. Todo el SQL estará en futuros archivos `src/repositories/*.repo.js`.
6. **Base de datos única** en `storage/biblioteca.db`, fuera de `public/`.
7. **Archivos privados** en `storage/documentos/`, nunca dentro de `public/`.
8. **Catálogo público sin login** y sin cuentas de estudiante.
9. **Panel administrativo en `/admin`**, sin enlace en la navegación pública, protegido desde el servidor.
10. **Autenticación administrativa** con scrypt, sesiones en base, cookie HttpOnly, SameSite=Strict y token CSRF.
11. **Sin contraseña administrativa por defecto**. El primer administrador se creará con un comando CLI en la Etapa 4.
12. **Estudiantes sin cuentas**. Se identifican por cédula y se registran automáticamente al prestar.
13. **Consulta de préstamo con cédula + código de préstamo**. La cédula sola no muestra información privada.
14. **Lectura digital solo con préstamo activo**. El botón “Leer libro” no aparece en catálogo ni en la ficha pública.
15. **Token de lectura aleatorio** de 32 bytes, guardado como hash, enviado en el fragmento de la URL y en la cabecera `X-Lectura-Token`.
16. **PDF.js local** para mostrar documentos por páginas, sin descarga directa.
17. **Un registro por ejemplar físico**, no una simple cantidad. Un índice único parcial impide dos préstamos activos del mismo ejemplar.
18. **Transacciones** para préstamo, devolución y renovación.
19. **Identificador de solicitud único** para evitar préstamos duplicados por doble clic.
20. **Baja lógica de libros** (`activo = 0`). Los ejemplares con historial no se eliminan; pasan a estado `baja`.
21. **Categorías** solo se eliminan si no tienen libros asociados.
22. **Reglas iniciales**: 3 libros, 7 días, 1 renovación de 7 días y bloqueo por vencidos. Editables desde el panel en la Etapa 5.
23. **Diseño sobrio** (SUPERADA el 2026-12-14): fondo cálido, verde petróleo, tipografía serif en títulos, sin gradientes, sin carrusel 3D y sin modo oscuro en la primera versión. La usuaria pidió después un diseño futurista; la decisión vigente es la 35.
24. **Sin datos ficticios** en la base real. Las pruebas usarán bases temporales.
25. **Sin PDFs inventados**. Solo se mostrarán archivos autorizados que suba el administrador.
26. **Pruebas con `node:test`** y comprobaciones manuales en navegador.
27. **Ruta del proyecto:** `C:\Users\luisa\Downloads\Mi pag web\biblioteca-ueea`. (Actualizado el 2026-12-15: en esta computadora el proyecto está en `C:\Users\I'm_Marxz\Desktop\Biblioteca-UEEA-main`.)
28. **Comandos con `npm.cmd`** en este equipo por la política de PowerShell.
29. **Reanudación el 2026-12-14**: la usuaria indicó continuar con la Etapa 3. Se completó la API pública y las pruebas con base temporal; el diseño visual quedó como siguiente tarea en ese momento. Posteriormente se construyó la interfaz pública y el diseño cambió a la paleta de la decisión 35.
30. **API pública en JSON** con formato `{ datos: ... }` para respuestas correctas y `{ error: { codigo, mensaje } }` para errores.
31. **Búsqueda normalizada** sobre `titulo_normalizado` y `autor_normalizado`, sin tildes ni mayúsculas; los comodines `%` y `_` de `LIKE` se escapan.
32. **Pruebas con base temporal** y datos identificados con `TEST-*`; `npm.cmd test` nunca abre `storage/biblioteca.db`.
33. **Portadas controladas**: `portada_ruta` es relativa a `storage/`; solo se sirven archivos dentro de `storage/portadas/` con extensiones de imagen permitidas. Si no hay portada válida, se entrega `public/img/portada-provisional.svg`.
34. **La API pública no expone** cédulas, estudiantes, préstamos, documentos ni rutas internas de archivos.
35. **Diseño vigente (2026-12-14):** futurista y elegante, con azul oscuro, violeta y cian translúcido. Reemplaza la decisión 23. Se mantiene sin CDN y sin fuentes externas.
36. **Límite de préstamos configurable:** el máximo de libros por estudiante se establece desde el panel administrativo. La sección pública de reglas lo lee de la API y se actualiza sola; nunca se edita el HTML a mano.
37. **Días de préstamo elegidos por el estudiante:** al solicitar, elige cuántos días necesita, siempre dentro de un máximo configurable desde administración (por ejemplo, 7). El sistema calcula la fecha de devolución y valida el máximo.
38. **Solicitud de préstamo desde la web:** el estudiante solicita en la página con su cédula y nombre, sin crear cuenta ni iniciar sesión. El sistema comprueba disponibilidad, límite y días, registra el préstamo cuando todo se cumple y muestra una confirmación con la fecha de devolución.
39. **Reglas públicas siempre desde la API:** el límite de libros, los días máximos y las renovaciones visibles se actualizan automáticamente al cambiar la configuración del panel.
40. **Texto «Acércate al encargado…»:** es provisional. Se reemplaza por el formulario real de solicitud de préstamo; no se conserva como funcionamiento definitivo.

### Decisiones pendientes

- Logo y colores oficiales de la institución. Mientras no se proporcionen, se usa la paleta provisional y el texto “Biblioteca UEEA”.
- ~~Confirmar con la biblioteca los valores definitivos de préstamo.~~ Resuelto: serán configurables desde el panel (decisiones 36–39); falta definir los valores iniciales definitivos.
- ~~Confirmar si se incluirá el registro de préstamos desde el panel administrativo. Recomendación: sí.~~ Resuelto: el estudiante solicita desde la web y el panel administra la configuración y los préstamos.
- Definir si el sistema se usará solo en el computador de la biblioteca o en red local.
- Crear las credenciales reales del administrador en la Etapa 4.
- Definir la frecuencia de respaldos.
- Obtener los PDF autorizados por la institución.

---

## 10. Errores encontrados y soluciones

| Problema | Solución aplicada |
|---|---|
| PowerShell bloqueaba `npm.ps1` por la política de ejecución. | Se usó `npm.cmd` en todos los comandos y se documentó la alternativa `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
| Un comando Node de una sola línea falló por comillas y rutas en PowerShell. | Se usó un script temporal dentro del proyecto para verificar la base. No afectó al proyecto. |
| Un script temporal guardado fuera del proyecto no encontraba `better-sqlite3`. | Se movió la comprobación a `scripts/` dentro del proyecto, donde existe `node_modules`; luego se eliminó. |
| No se conocía si `better-sqlite3` instalaría en este Windows. | Se probó antes de crear el proyecto; instaló correctamente con binarios precompilados. |
| Riesgo de que dos préstamos activos usaran el mismo ejemplar. | Se creó un índice único parcial en `prestamos(ejemplar_id) WHERE estado = 'activo'` y se verificó con una prueba de esquema. |
| Riesgo de que `npm run db:init` borrara datos. | El script solo crea tablas si no existen y usa `INSERT OR IGNORE` para la configuración. |
| La página de inicio actual es provisional. | Se reemplazó por el inicio definitivo en la Etapa 3; queda en revisión visual. |
| SQLite genera archivos `-wal` y `-shm`. | Están ignorados por Git. El futuro script de respaldo deberá usar una copia consistente o `db.backup()`. |
| En la pausa se creó `scripts/_estado-pausa.mjs` solo para inspección. | Se ejecutó en modo solo lectura y se eliminó al terminar. No quedó código temporal en el proyecto. |
| Las pruebas de la API podían terminar usando la base real. | Se añadió `abrirDb(ruta)` y `tests/helpers.js` crea una base temporal por prueba; se verificó que `storage/biblioteca.db` conserva 0 filas de datos. |
| Los comodines `%` y `_` de SQLite `LIKE` podían alterar la búsqueda. | Se escaparon en `src/utils/texto.js` y se probó `GET /api/libros?q=%25`, que devuelve 0 resultados. |
| Una ruta de portada con `..` podía intentar salir de `storage/portadas/`. | Se resuelve la ruta real y se rechaza si sale de la carpeta permitida; se añadió una prueba con `portadas/../biblioteca.db`. |
| La imagen provisional se servía sin prueba de respaldo. | Se creó `public/img/portada-provisional.svg` y se comprobó su `Content-Type` y contenido en las pruebas. |
| Desborde horizontal en la página de inicio por el pseudo-elemento `.novedades::before`. | Se aplicó `overflow: hidden` al contenedor y `overflow-x: clip` al `body`; se comprobó que `scrollWidth` coincide con `clientWidth`. |
| La portada de la ficha se estiraba por el `aspect-ratio` del contenedor. | Se añadió `height: auto` a `.detalle__portada img`; es un ajuste visual, sin cambios de lógica. |
| Las capturas headless en tamaño móvil no se generaban de forma estable en este equipo. | No se cambió código por esto; la revisión móvil queda pendiente como tarea de la Etapa 3. |
| Lighthouse marcó el orden de encabezados en el catálogo (`h3` tras `h1`). | Se añadió un `h2` oculto para lectores de pantalla; el catálogo pasó a 100 en accesibilidad. |
| El placeholder de los formularios tenía contraste insuficiente por `opacity: 0.8`. | Se fijó `opacity: 1` sobre `--tinta-tenue` (contraste ≈6:1). |
| Las anclas podían quedar bajo la cabecera fija en pantallas estrechas. | Se añadió `:target { scroll-margin-top: 5rem; }` en `global.css`. |

**No se encontraron errores de código en las pruebas ejecutadas.** Las 21 pruebas pasan y la API respondió correctamente en las comprobaciones automatizadas. Esto no significa que el sistema completo esté terminado ni libre de errores; faltan el cierre visual y las etapas funcionales.

---

## 11. Próxima tarea exacta

**Estado inmediato: EN CURSO (2026-12-15).** Avance guardado en GitHub. No se avanza a la Etapa 4 hasta cerrar la revisión visual en móvil y tableta.

### Próxima tarea exacta al retomar

**Terminar la revisión visual en móvil y tableta y cerrar la Etapa 3.**

1. **[Pendiente]** Revisar inicio, catálogo y ficha en móvil y tableta (390 px, 768 px y 1024 px) y corregir desbordes o tamaños. El navegador integrado no permite cambiar el ancho de la ventana desde el agente; esta comprobación la hace la usuaria.
2. **[Hecho]** Teclado, foco, contraste y textos alternativos. Lighthouse: inicio 100/100/100, catálogo 100/100/100 y ficha 100/100/100. Se corrigieron el orden de encabezados, el contraste del placeholder y el margen de las anclas.
3. **[Hecho]** Interacciones en navegador: búsqueda desde inicio, tarjetas de categoría, catálogo (búsqueda, filtros, orden, paginación, atrás/adelante, estado vacío) y ficha (id válido, inexistente, sin id, inválido y relacionados).
4. **[Pendiente]** Limpiar los artefactos temporales de la demo (`scripts/_ui-demo.mjs`, base de demostración y capturas) al cerrar la revisión visual.
5. **[Hecho]** Actualizar `README.md` y este archivo.
6. **[Hecho]** `npm.cmd test`: 21/21 correctas.

Después de cerrar la Etapa 3, la siguiente etapa es la **Etapa 4 (Administración)**. Las nuevas decisiones de préstamos (36–40) pertenecen a la Etapa 5 y **no se implementan todavía**.

### Trabajo ya completado en la Etapa 3

- API pública del catálogo y sus 13 pruebas.
- Inicio, navegación compartida, catálogo, ficha del libro y 404.
- Sistema de diseño completo (azul oscuro, violeta y cian translúcido).
- 7 pruebas de páginas + 1 de salud: 21 en total.
- Revisión de escritorio en navegador con datos demo: interacciones, consola limpia y sin desbordes.
- Auditorías Lighthouse en las tres páginas públicas con 100/100/100.

### Pendiente de la Etapa 3

- Revisión visual en móvil y tableta (390, 768 y 1024 px).
- Limpieza de la demo temporal al terminar la revisión.

### Contrato de la API ya disponible (se conserva como referencia)

- `GET /api/inicio` → `{ datos: { titulos, ejemplares, ejemplaresDisponibles, categorias, reglas } }`.
- `GET /api/categorias` → `{ datos: [{ id, nombre, descripcion, cantidadLibros }] }`.
- `GET /api/libros?q=&categoria=&disponibilidad=todas|disponibles&orden=titulo|autor|recientes&pagina=1&limite=12` → `{ datos: [...], paginacion: { pagina, limite, total, paginas, haySiguiente, hayAnterior } }`.
- `GET /api/libros/:id` → `{ datos: { id, codigo, titulo, autor, editorial, anioPublicacion, descripcion, categoria, portada, ejemplaresTotales, ejemplaresDisponibles, disponible } }`.
- `GET /api/libros/:id/portada` → imagen o SVG provisional.
- Valores por defecto de `/api/libros`: `disponibilidad=todas`, `orden=titulo`, `pagina=1`, `limite=12` (máximo 50).
- Errores: `400` con `PARAMETRO_INVALIDO` o `ID_INVALIDO`; `404` con `LIBRO_NO_ENCONTRADO`.

### Nota sobre las nuevas decisiones de préstamos

Las decisiones 36–40 están registradas pero **no implementadas**. Cuando se construya la Etapa 5, la configuración de la base será la única fuente de las reglas públicas (límite de libros, días máximos y renovaciones) y el formulario del estudiante reemplazará el texto «Acércate al encargado…».

### Verificación de cierre de la Etapa 3

- La revisión visual de inicio está cerrada en escritorio, tableta y móvil.
- El catálogo muestra libros reales de la base cuando el administrador los registre.
- La búsqueda y los filtros funcionan.
- La ficha muestra solo información pública.
- No aparece “Leer libro” en catálogo ni ficha.
- No hay errores en consola.
- Las pruebas pasan (21/21).
- `README.md` y este archivo reflejan la Etapa 3.

---

## Notas técnicas para la siguiente conversación

1. **Proteger `/admin` antes de `express.static`.** Cuando se agreguen las páginas administrativas, el middleware de autenticación debe ejecutarse antes del servido estático. `express.static` usa `extensions: ['html']`, así que también puede resolver rutas sin extensión. La protección debe cubrir `/admin`, `/admin/` y `/admin/*.html`.
2. **No servir `storage/`.** Las portadas y PDF se entregarán mediante rutas controladas.
3. **CSP actual:** `script-src 'self'` y `style-src 'self'`. No usar scripts ni estilos en línea. Al integrar PDF.js, revisar `worker-src` y `connect-src`.
4. **No hay administrador todavía.** La base está vacía de usuarios. El login se implementa en la Etapa 4.
5. **No hay libros todavía.** La base real está vacía; la API devuelve listas vacías hasta que el administrador registre libros. Las pruebas usan datos `TEST-*` en bases temporales.
6. **WAL activo.** Para respaldos se debe usar `db.backup()` o una copia consistente; no copiar solo el `.db` mientras el servidor escribe.
7. **No usar `localStorage` para datos importantes.** La sesión administrativa será una cookie HttpOnly y el token de lectura irá en el fragmento de la URL, no en almacenamiento persistente.
8. **No cambiar la estructura de carpetas sin actualizar este archivo.**
9. **No avanzar a la Etapa 4 sin cerrar las pruebas de la Etapa 3.**
10. **Si se inicia una conversación nueva:** leer este archivo, revisar `README.md`, ejecutar `npm.cmd test` y continuar por la sección 11 (“Próxima tarea exacta”).
11. **Estado actual:** Etapa 3 en cierre y proyecto pausado. La interfaz pública está construida y con 21 pruebas; la revisión visual de inicio (móvil y tableta) es la próxima tarea de la sección 11.
12. **Bases temporales:** `abrirDb(ruta)` permite abrir una base distinta de la real. `obtenerDb()` sigue usando `config.dbPath`. Las pruebas siempre abren una ruta temporal y llaman a `cerrarDb()` al terminar.
13. **API pública:** al cambiar la forma de las respuestas, actualizar `tests/catalogo.test.js` y este documento. No agregar cédulas, préstamos, documentos ni rutas internas a los DTO públicos.
14. **Préstamos (no implementados):** las decisiones 36–40 indican que el estudiante solicita desde la web, elige días dentro de un máximo y la configuración del panel alimenta las reglas públicas. No duplicar esos valores en el HTML.
15. **Git:** no inicializar repositorio, hacer commits ni subir nada hasta que la usuaria lo pida. Cuando lo pida, preparar el repositorio y subirlo a su cuenta de GitHub.
