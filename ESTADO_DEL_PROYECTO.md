# ESTADO DEL PROYECTO — Biblioteca UEEA

**Última actualización:** 2026-12-17
**Ubicación del proyecto:** `C:\Users\luisa\Downloads\Mi pag web\biblioteca-ueea`
**Estado del proyecto:** **COMPLETO — LISTO PARA PRESENTACIÓN.**
**Etapa actual:** Etapa 7 — Pruebas y cierre, terminada.
**Estado real:** el sistema completo funciona: catálogo público, solicitud de préstamo sin cuenta, consulta y renovación, panel administrativo protegido, préstamos y devoluciones, reglas configurables, lector digital PDF.js protegido, seguridad, respaldos, **59 pruebas automáticas correctas** y verificación funcional completa en navegador real (Edge).

---

## Cómo retomar el proyecto en una conversación nueva

1. Leer completo este archivo.
2. Ejecutar `npm.cmd test` y confirmar **59 pruebas correctas**.
3. Si se va a usar el sistema real: `npm.cmd run db:init`, `npm.cmd run admin:crear` y `npm.cmd run dev`.
4. Revisar la sección 11 para los pasos de presentación que dependen de la usuaria.
5. No repetir etapas terminadas ni reiniciar el proyecto.

---

## Reglas de continuidad

1. Antes de modificar el proyecto, leer este archivo y revisar los archivos reales.
2. El código y las pruebas reales tienen prioridad sobre este documento. Si hay diferencias, corregir el documento.
3. No reiniciar el proyecto ni repetir etapas ya completadas.
4. No eliminar ni reemplazar código que ya funciona sin explicar el motivo.
5. No cambiar decisiones importantes sin explicar primero la razón.
6. No marcar como terminado algo que no se haya ejecutado y comprobado.
7. Mantener los datos reales fuera de las pruebas. Usar bases temporales para test.
8. No exponer `storage/` ni archivos PDF mediante rutas públicas directas.
9. No realizar operaciones de Git (commits, push) sin autorización expresa de la usuaria.

---

## 1. Nombre y objetivo del proyecto

**Nombre:** Sistema web de gestión de la biblioteca de la Unidad Educativa Ecuatoriana Austriaca — “Biblioteca UEEA”.

**Objetivo:** gestionar, organizar, buscar y consultar digitalmente los recursos bibliográficos de la biblioteca institucional, facilitando el trabajo del encargado y permitiendo que los estudiantes consulten el catálogo, soliciten préstamos sin crear cuentas y lean documentos protegidos mientras su préstamo siga vigente.

---

## 2. Etapas del proyecto

| Etapa | Estado | Observación |
|---|---|---|
| 1. Planificación | Completada | Arquitectura, carpetas, base de datos, API, seguridad, diseño y pruebas. |
| 2. Preparación | Completada y probada | Servidor Express, SQLite, esquema, configuración inicial y primeras pruebas. |
| 3. Diseño público | Completada | Inicio, navegación, catálogo, ficha, 404, solicitud y consulta de préstamo. |
| 4. Administración | Completada | Login, sesión, panel, libros, ejemplares, categorías y estudiantes. |
| 5. Préstamos | Completada | Solicitud pública, reglas configurables, devoluciones, renovaciones e historial. |
| 6. Lectura digital | Completada | Carga de PDF, tokens hasheados, lector PDF.js y revocación por devolución o vencimiento. |
| 7. Pruebas y cierre | Completada | 59 pruebas automáticas, verificación E2E en navegador real, seguridad, responsive, respaldo y documentación. |

---

## 3. Resultados reales de las últimas verificaciones (2026-12-15)

- `npm.cmd test`: **59 pruebas ejecutadas, 59 correctas, 0 fallidas** (duración aproximada: 25,8 s).
- Verificación funcional completa en navegador real (**Edge headless + CDP**, base y storage temporales fuera de `storage/biblioteca.db`): **17 pasos, 17 correctos, 0 fallidos.**
  - Login admin incorrecto y correcto; CRUD de categorías con confirmación; creación de libros con portada PNG, PDF y ejemplares; reglas modificadas y reflejadas en la página pública y revertidas; estudiante y préstamo desde el panel con devolución.
  - Inicio con cifras reales; catálogo con búsqueda por categoría; ficha con portada.
  - Solicitud pública con PDF; consulta con `?codigo=`; renovación y rotación del token.
  - Lector PDF.js: render real en canvas, cambio de página, zoom por botón y teclado, recarga.
  - Bloqueos: token anterior, token falso y enlace sin token.
  - «Cerrar lectura» limpia el token y destruye el canvas; tras la devolución el lector queda bloqueado; la consulta muestra «Devuelto» sin leer ni renovar.
  - Segundo préstamo con vencimiento forzado: lector bloqueado, consulta «Vencido» y nueva solicitud rechazada por vencidos.
  - Tercer préstamo activo para responsive: sin desbordes a 390/768/1024/1440 px en inicio, catálogo, ficha, solicitar, consulta, lector activo, admin (resumen, libros, préstamos, reglas) y login móvil.
  - Logout y panel protegido de nuevo.
- Capturas revisadas: inicio, ficha, solicitud, consulta, lector (activo, cerrado, bloqueado), admin (resumen, libros, login) en escritorio y móvil.
- La base real `storage/biblioteca.db` (v1, vacía) no se tocó; se migrará a v2 al arrancar el servidor real. Todas las pruebas usaron bases temporales.

---

## 4. Funcionalidades implementadas que funcionan realmente

### Catálogo público (sin login)

- Inicio con cifras reales, reglas de préstamo, categorías y novedades.
- Navegación compartida con logo oficial y menú móvil accesible.
- Catálogo con búsqueda por título, autor, código **y categoría** (normalizada sin tildes), filtros por categoría y disponibilidad, orden y paginación sincronizada con la URL.
- Ficha con portada, descripción, disponibilidad, datos bibliográficos, consulta de ejemplares y títulos relacionados.
- Página 404.

### Préstamo público sin cuenta

- Formulario con cédula ecuatoriana validada (algoritmo de 10 dígitos), nombres, apellidos, curso (6 cursos exactos), libro y días.
- El servidor valida datos, duplicados, disponibilidad, límites, vencidos, vencimiento e historial.
- Los días y el límite provienen de la configuración y se reflejan automáticamente en la página.
- `solicitudId` idempotente: un doble envío no crea dos préstamos.
- Confirmación con código `PR-YYYYMMDD-` y un sufijo aleatorio de 96 bits, fechas y enlace de lectura.
- Consulta con cédula + código, renovación y bloqueo por devolución o vencimiento.

### Panel administrativo (`/admin`, privado y protegido)

- Login/logout con contraseña scrypt y sesión en base (token hasheado), cookie HttpOnly/SameSite=Strict/Path=/ y CSRF por sesión.
- Validación Origin/Sec-Fetch-Site y límite de intentos de login.
- Resumen con estadísticas reales.
- CRUD de libros con portada y PDF; gestión de ejemplares; CRUD de categorías y estudiantes.
- Préstamos desde el panel, devoluciones, renovaciones, detalle e historial de movimientos.
- Reglas de préstamo editables (máx. libros, días, renovación, máx. renovaciones, días de renovación, bloqueo por vencidos).
- Gestión de documentos digitales.
- Respuestas paginadas y mensajes de error claros.

### Lector digital protegido

- Solo con préstamo activo, vigente, con documento y libro activo.
- Token aleatorio de 32 bytes por préstamo, guardado como hash SHA-256 en `accesos_lectura`.
- El token viaja en el fragmento `#token=` y en la cabecera `X-Lectura-Token`; el PDF se sirve con `no-store`, `nosniff` y `inline`.
- Imposible acceder modificando la URL: sin token válido la API responde 401/403.
- Bloqueo al vencer o devolver; el acceso se revoca en base.
- PDF.js 6.5.438 local (sin CDN): páginas, zoom 75–200 %, teclado ←/→ +/−/0, revalidación periódica y al volver a la pestaña.

### Seguridad

- Helmet + CSP estricta (`script-src 'self' 'wasm-unsafe-eval'`, `style-src 'self'`, `worker-src 'self' blob:`, `frame-ancestors 'none'`, etc.), sin estilos ni scripts en línea.
- SQL parametrizado, validación de todas las entradas y errores controlados.
- Archivos validados por magic bytes (JPG/PNG/WebP/GIF/AVIF/PDF), con límites de 5 MB (portada) y 25 MB (PDF), nombres UUID.
- Sin contraseñas por defecto; `admin:crear` cifra la contraseña.
- `storage/`, `.env`, `node_modules` y los archivos locales ignorados por `.gitignore`.

### Pruebas

10 archivos de pruebas (más `helpers.js` y `datos-prueba.js`), **59 pruebas** en total:

| Archivo | Tema |
|---|---|
| `tests/salud.test.js` | Servidor y salud. |
| `tests/catalogo.test.js` | API pública del catálogo. |
| `tests/paginas.test.js` | Páginas públicas y recursos. |
| `tests/paginas-nuevas.test.js` | Solicitud, consulta, lector, admin protegido y PDF.js local. |
| `tests/busqueda-categoria.test.js` | Búsqueda por categoría. |
| `tests/migracion.test.js` | Esquema y migración v1→v2. |
| `tests/auth.test.js` | Login, sesión, CSRF, throttle y protección. |
| `tests/admin-crud.test.js` | CRUD administrativo completo. |
| `tests/prestamos.test.js` | Préstamos, devoluciones, renovaciones y reglas. |
| `tests/lector.test.js` | Tokens, bloqueos y documento protegido. |

---

## 5. Tecnologías

- HTML5, CSS3 y JavaScript nativo sin frameworks ni CDN.
- Node.js v22.23.4, Express 5, SQLite (`better-sqlite3`), Helmet, cookie-parser, dotenv.
- Multer 2.5.0 para archivos.
- PDF.js 6.5.438 vendorizado en `public/vendor/pdfjs/`.
- Pruebas con `node:test` y bases temporales.

### Comandos

```powershell
cd "C:\Users\luisa\Downloads\Mi pag web\biblioteca-ueea"
npm.cmd install
npm.cmd run db:init
npm.cmd run admin:crear
npm.cmd run dev
npm.cmd test
npm.cmd run db:backup
```

---

## 6. Estructura actual (resumen)

```text
biblioteca-ueea/
├─ public/
│  ├─ admin/            login.html, index.html, css/admin.css, js/login.js, js/admin.js
│  ├─ css/              global, navegacion, inicio, catalogo, detalle, libros, prestamos, lector
│  ├─ img/              logo-ueea.webp (oficial), logo-biblioteca.svg, portada-provisional.svg
│  ├─ js/               comun, navegacion, inicio, catalogo, detalle-libro, prestamos-comun,
│  │                    solicitar-prestamo, consulta-prestamo, lector
│  ├─ pages/            catalogo, detalle-libro, solicitar-prestamo, consulta-prestamo, lector
│  ├─ vendor/pdfjs/     PDF.js local (cmaps, standard_fonts, wasm, iccs, image_decoders)
│  ├─ index.html
│  └─ 404.html
├─ src/
│  ├─ controllers/      especificos: publicas, admin, auth, lectura
│  ├─ database/         conexion.js, esquema.sql, inicializacion.js
│  ├─ middlewares/      auth.middleware.js
│  ├─ repositories/     libros, categorias, ejemplares, estudiantes, prestamos, accesos,
│  │                    administradores, sesiones, historial, configuracion
│  ├─ routes/           publicas, admin, lectura
│  ├─ services/         libros, libros-admin, categorias, estudiantes, prestamos,
│  │                    lectura, auth, configuracion, historial, resumen-admin
│  └─ utils/            archivos, consulta, errores, fechas, seguridad, texto, validacion
├─ scripts/             inicializar.js, crear-admin.js, respaldo.js
├─ storage/             biblioteca.db, portadas/, documentos/, respaldos/ (no se publica)
└─ tests/               10 archivos de pruebas (59 pruebas) + helpers y datos
```

---

## 7. Base de datos

- `storage/biblioteca.db` (WAL, claves foráneas, `user_version = 2`).
- Tablas: `categorias`, `libros`, `ejemplares`, `estudiantes` (con `nombres` y `apellidos`), `administradores`, `prestamos`, `devoluciones`, `accesos_lectura`, `sesiones_admin`, `configuracion`, `historial_movimientos`.
- Migración idempotente v1→v2 al arrancar (`ALTER TABLE` + relleno + `PRAGMA user_version = 2`).
- La base real actual sigue vacía y en v1 hasta que se arranque el servidor; se migra sola sin perder datos.
- Respaldo consistente con `npm.cmd run db:backup`.

---

## 8. Decisiones importantes ya tomadas

1. Aplicación multipágina con HTML, CSS y JavaScript separados. No SPA.
2. Sin frameworks frontend. JavaScript nativo.
3. Express 5 como servidor y `better-sqlite3` como driver SQLite.
4. Sin ORM: SQL directo y parametrizado en `src/repositories/`.
5. Base de datos única en `storage/biblioteca.db`, fuera de `public/`.
6. Archivos privados en `storage/documentos/`; nunca dentro de `public/`.
7. Catálogo público sin login y sin cuentas de estudiante.
8. Panel administrativo en `/admin`, sin enlace en la navegación pública, protegido desde el servidor.
9. Autenticación administrativa con scrypt, sesiones en base, cookie HttpOnly, SameSite=Strict y token CSRF.
10. Sin contraseña administrativa por defecto: el administrador se crea con `npm.cmd run admin:crear`.
11. Estudiantes sin cuentas; se identifican por cédula y se registran al prestar.
12. Consulta de préstamo con cédula + código.
13. Lectura digital solo con préstamo activo y vigente; el botón «Leer libro» se genera desde la API.
14. Token de lectura aleatorio de 32 bytes, guardado como hash, en el fragmento de la URL y en `X-Lectura-Token`.
15. PDF.js local para mostrar documentos, sin descarga directa.
16. Un registro por ejemplar físico; un índice único parcial impide dos préstamos activos del mismo ejemplar.
17. Transacciones para préstamo, devolución y renovación; `solicitudId` único contra duplicados.
18. Baja lógica de libros (`activo = 0`); ejemplares con historial pasan a `baja`.
19. Reglas iniciales: 3 libros, 7 días, 1 renovación de 7 días y bloqueo por vencidos; editables desde el panel.
20. Sin datos ficticios ni PDFs inventados en la base real: las pruebas usan bases temporales.
21. Diseño vigente: futurista y elegante, azul oscuro, violeta y cian translúcido, sin CDN ni fuentes externas.
22. Límite de préstamos, días máximos y renovaciones configurables desde el panel y leídos por la página pública desde la API.
23. Logo oficial `public/img/logo-ueea.webp` dentro de un contenedor blanco redondeado, junto a «Biblioteca UEEA» y «Unidad Educativa Ecuatoriana Austriaca».
24. Fechas de préstamo en zona `America/Guayaquil`.
25. Zona horaria y horas de sesión configurables por entorno (`ZONA_HORARIA`, `SESION_HORAS`, `COOKIE_SECURE`).

---

## 9. Errores encontrados y soluciones (resumen final)

| Problema | Solución aplicada |
|---|---|
| PowerShell bloqueaba `npm.ps1`. | Se usa `npm.cmd`; alternativa documentada en el README. |
| Riesgo de dos préstamos activos del mismo ejemplar. | Índice único parcial en `prestamos(ejemplar_id) WHERE estado = 'activo'`. |
| Riesgo de que `db:init` borrara datos. | Es idempotente (crea si no existe, `INSERT OR IGNORE`, migraciones controladas). |
| `WAL`/`-shm` de SQLite. | Ignorados por Git; respaldo con copia consistente (`db:backup`). |
| Pruebas que podían usar la base real. | `abrirDb(ruta)` + base temporal por prueba en `tests/helpers.js`. |
| Comodines `%` y `_` en la búsqueda. | Escapados en `src/utils/texto.js`. |
| Portada con `..` intentando salir de `storage/portadas/`. | Resolución de ruta real y rechazo fuera de la carpeta permitida. |
| Desborde horizontal en inicio. | `overflow: hidden` en el contenedor y `overflow-x: clip` en el body. |
| PDF.js 6.5.438 no incluye las fuentes Liberation Sans en `standard_fonts/`. | Se documentó; las pruebas E2E usan PDFs con fuentes Type1 incluidas (Times/Courier) o fuentes embebidas. |
| El script E2E fallaba con navegación solo de hash. | Se fuerza recarga completa al cambiar de token; se corrigió el script de verificación. |
| El E2E mostraba falsos fallos por selectores de texto y argumentos no disponibles en la página. | Se corrigieron los selectores (`startsWith('Leer libro')`), los argumentos pasados a `esperar()` y los patrones de token (`base64url`). |

---

## 10. Lo que no cambió

- La base real `storage/biblioteca.db` no se modificó durante las pruebas: todas usaron bases temporales.
- Cambios publicados en `main` mediante el commit `e7eb3c4` y el merge `bd38c6e`, conservando los dos commits remotos previos.
- Los datos privados (cédulas, contraseñas, sesiones, bases locales, PDF, portadas y respaldos) no están en la documentación ni en Git.

---

## 11. Próxima tarea exacta

**Estado inmediato: SISTEMA TERMINADO.** Los pasos que quedan dependen de la usuaria:

1. Arrancar el servidor real (`npm.cmd run db:init` → `npm.cmd run admin:crear` → `npm.cmd run dev`) y migrar la base real a v2 (automática al arrancar).
2. Registrar los libros, ejemplares y PDF reales de la biblioteca desde el panel.
3. Revisar el sistema con datos reales y ajustar textos o reglas si la institución lo necesita.
4. Decidir si se publica en un servidor o red local (requiere HTTPS y `COOKIE_SECURE=1` si sale de la computadora).
5. Los cambios actuales ya están publicados y sincronizados en `main` del repositorio `programbot65/Biblioteca-UEEA`.

### Verificación de cierre

- `npm.cmd test` → 59/59.
- E2E en navegador real → 17/17 pasos.
- Sin errores de consola, CSP, PDF.js ni desbordes responsive.
- `README.md` y este archivo actualizados.
- Se conserva `scripts/_ui-demo.mjs`; las pruebas usan bases temporales y no dejan artefactos de prueba.

---

## Notas técnicas para la siguiente conversación

1. **Proteger `/admin` antes de `express.static`.** La protección cubre `/admin`, `/admin/` y `/admin/*.html`, y `express.static` usa `extensions: ['html']`.
2. **No servir `storage/`.** Portadas y PDF se entregan mediante rutas controladas.
3. **CSP:** `script-src 'self' 'wasm-unsafe-eval'` y `style-src 'self'`. No usar scripts ni estilos en línea. El lector requiere `worker-src 'self' blob:`, `font-src 'self' data: blob:` y `connect-src 'self'`.
4. **PDF.js:** importar `/vendor/pdfjs/pdf.min.mjs`, `workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs'` y pasar `cMapUrl`, `standardFontDataUrl`, `wasmUrl` e `iccUrl` terminados en `/`.
5. **WAL activo.** Para respaldos usar `npm.cmd run db:backup` (copia consistente), no copiar solo el `.db`.
6. **No usar `localStorage` para datos importantes.** La sesión es cookie HttpOnly y el token de lectura va en el fragmento de la URL.
7. **Tokens de lectura:** cada consulta pública vigente rota el token; el anterior queda inválido. No consultar dos veces si se va a abrir un enlace ya mostrado.
8. **Base real:** `storage/biblioteca.db` está vacía y en v1; se migra a v2 al primer arranque. Las pruebas nunca la abren.
9. **Git:** realizar commit/push solo con autorización expresa de la usuaria.

---

## 12. Mejora final: portada desde el formulario de libro (2026-12-16)

- El diálogo «Nuevo libro» / «Editar libro» incluye un campo de portada opcional con vista previa, cambio de imagen y opción de quitar la selección (o la portada actual) antes de guardar.
- Al guardar, el libro se registra primero y la imagen se sube reutilizando `POST /api/admin/libros/:id/portada`; si se quitó una portada existente se usa `DELETE /api/admin/libros/:id/portada`. No hay endpoints ni sistemas duplicados.
- Formatos aceptados: JPG, PNG, WebP, GIF y AVIF (máx. 5 MB), comprobados en el navegador y por magic bytes en el servidor.
- La tabla de libros del panel muestra la miniatura de la portada; el catálogo público la sigue mostrando mediante `/api/libros/:id/portada`.
- No se modificó el backend, el esquema de la base de datos ni las rutas existentes (solo HTML, JavaScript y CSS del panel).
- Verificación: `npm test` → 59/59 correctas; prueba funcional en navegador (crear libro con portada, reemplazarla y quitarla) sin errores de consola.

---

## 13. Inventario bibliográfico importado (2026-12-17)

**Fuente:** `BIBLIOTECA UEEA 2025 TRABAJO REALIZADO POR EL PASANTE MORAN CARLOS.xlsx` (11 hojas: `BIBLIOTECA` + una por área Dewey).

**Resultado real de la importación:**

| Dato | Cantidad |
|---|---|
| Registros leídos del Excel | 2427 |
| Libros únicos en el catálogo | 866 |
| Ejemplares físicos registrados | 1334 |
| Categorías bibliográficas (Dewey) | 10 |
| Libros con ISBN | 773 |
| Libros con portada local | 188 |
| Libros pendientes de portada (usan la provisional) | 678 |

- Los registros repetidos entre la hoja `BIBLIOTECA` y las hojas por área corresponden a los mismos ejemplares físicos: se agruparon por ISBN o por título+autor y se tomó el máximo por hoja, sin sumar dos veces. Los volúmenes (`V1`, `V2`…) se conservan como ejemplares con su código.
- **Migración v3** del esquema: columnas `isbn`, `edicion`, `pais_ciudad`, `cdd` y `cut` en `libros` (ALTER TABLE seguro; las bases existentes se migran solas sin perder datos).
- **Portadas:** se buscaron con Open Library (ISBN y búsqueda por título/autor) y Google Books (descarga por ISBN). Se descartaron imágenes genéricas o repetidas y se optimizaron a WebP (máx. 600×900). Se guardan en `storage/portadas/` y se sirven por `/api/libros/:id/portada`, nunca por enlace externo.
- **Proceso reanudable:** `npm run importar:biblioteca -- --excel="<ruta>"` (opciones `--simular`, `--sin-portadas`, `--reintentar`, `--limite`). La caché vive en `storage/importacion/` (ignorada por Git) y el informe con pendientes se guarda junto a ella.
- **Seguridad:** se hizo respaldo de la base antes de importar; no se borró ni sobrescribió ningún registro previo; las 59 pruebas automáticas siguen pasando.
- **Verificación en navegador:** catálogo público con 866 títulos y paginación de 73 páginas, búsqueda («quijote» → 5 resultados), filtros por categoría, ficha con portada y campos bibliográficos, y panel administrativo con 866 registros y edición de los datos importados.
