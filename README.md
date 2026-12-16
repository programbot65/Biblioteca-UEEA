# Biblioteca UEEA

Sistema web completo para la gestión, búsqueda, préstamo y lectura digital de los recursos bibliográficos de la biblioteca de la **Unidad Educativa Ecuatoriana Austriaca**.

Incluye catálogo público sin inicio de sesión, panel administrativo privado, control de préstamos y devoluciones, reglas configurables y lector digital protegido con PDF.js.

**Estado actual:** sistema completo. Las 7 etapas del proyecto están terminadas, con **59 pruebas automáticas correctas** y una verificación funcional completa en un navegador real (Edge).

> **Continuidad del proyecto:** [`ESTADO_DEL_PROYECTO.md`](./ESTADO_DEL_PROYECTO.md) resume lo construido, las decisiones tomadas y los pasos pendientes de presentación.

---

## 1. Requisitos

| Requisito | Detalle |
|---|---|
| Node.js | Versión 22 o superior. Comprobar con `node -v`. |
| npm | Viene incluido con Node.js. |
| Navegador | Chrome, Edge o Firefox actualizado. |
| Editor | Visual Studio Code. |
| Sistema | Windows, macOS o Linux. |

No se necesita instalar un servidor de base de datos. SQLite funciona como un archivo dentro de `storage/`.

---

## 2. Instalación

Abrir la terminal integrada de Visual Studio Code en la carpeta del proyecto:

```powershell
cd "C:\Users\luisa\Downloads\Mi pag web\biblioteca-ueea"
npm.cmd install
npm.cmd run db:init
npm.cmd run admin:crear
npm.cmd run dev
```

`admin:crear` pide un usuario, un nombre y una contraseña (no hay contraseña por defecto) y crea el primer administrador.

Abrir en el navegador:

**http://127.0.0.1:3000**

El panel administrativo está en **http://127.0.0.1:3000/admin**.

Para detener el servidor: `Ctrl + C`.

### Nota sobre PowerShell

En este equipo, PowerShell bloquea `npm.ps1` por la política de ejecución. Por eso los comandos de esta guía usan `npm.cmd`, que funciona sin cambiar la configuración del sistema.

Si prefieres que `npm install` funcione tal cual, puedes ejecutar una sola vez:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Después de eso, `npm` funcionará normalmente en PowerShell. Si no quieres modificar la política, sigue usando `npm.cmd`.

---

## 3. Comandos disponibles

| Comando | Para qué sirve |
|---|---|
| `npm.cmd run dev` | Inicia el servidor y reinicia automáticamente al guardar cambios. |
| `npm.cmd start` | Inicia el servidor sin reinicio automático. |
| `npm.cmd test` | Ejecuta las 59 pruebas automáticas con `node:test`. |
| `npm.cmd run db:init` | Crea la base de datos y aplica el esquema y las migraciones. No borra datos existentes. |
| `npm.cmd run db:backup` | Crea una copia consistente de la base en `storage/respaldos/`. |
| `npm.cmd run admin:crear` | Crea un administrador con contraseña cifrada (scrypt). |

---

## 4. Direcciones importantes

### Páginas públicas

| Dirección | Contenido |
|---|---|
| `/` | Inicio con cifras, reglas, categorías y novedades. |
| `/pages/catalogo` | Catálogo con búsqueda, filtros, orden y paginación. |
| `/pages/detalle-libro?id=N` | Ficha pública del libro. |
| `/pages/solicitar-prestamo` | Formulario de solicitud de préstamo sin cuenta. |
| `/pages/consulta-prestamo` | Consulta del préstamo con cédula y código. |
| `/pages/lector?prestamo=N#token=...` | Lector digital protegido. |
| `/admin` | Panel administrativo (requiere sesión). |

### API pública

| Dirección | Contenido |
|---|---|
| `/api/salud` | Comprobación del servidor. |
| `/api/inicio` | Cifras y reglas públicas del catálogo. |
| `/api/categorias` | Categorías con títulos activos. |
| `/api/libros` | Catálogo con búsqueda, filtros y paginación. |
| `/api/libros/:id` | Ficha pública de un libro. |
| `/api/libros/:id/portada` | Portada o imagen provisional. |
| `/api/libros/:id/ejemplares` | Ejemplares públicos del libro. |
| `POST /api/prestamos` | Solicitud de préstamo. |
| `GET /api/prestamos/consulta` | Consulta por cédula y código. |
| `POST /api/prestamos/consulta/renovar` | Renovación del préstamo. |
| `GET /api/lectura/:prestamo` | Metadatos del lector (cabecera `X-Lectura-Token`). |
| `GET /api/lectura/:prestamo/documento` | PDF protegido del lector. |

### API administrativa (`/api/admin`)

Requiere sesión (cookie `ueea_admin_sesion`) y, en las escrituras, la cabecera `X-CSRF-Token`.

| Dirección | Contenido |
|---|---|
| `/api/admin/login`, `/logout`, `/sesion` | Autenticación. |
| `/api/admin/resumen` | Estadísticas reales. |
| `/api/admin/libros` | CRUD de libros, portada y documento PDF. |
| `/api/admin/libros/:id/ejemplares` | Ejemplares del libro. |
| `/api/admin/categorias` | CRUD de categorías. |
| `/api/admin/estudiantes` | CRUD de estudiantes. |
| `/api/admin/prestamos` | Préstamos, detalle, devolución y renovación. |
| `/api/admin/configuracion` | Reglas de préstamo. |
| `/api/admin/historial` | Historial de movimientos. |

---

## 5. Qué está implementado

- Proyecto Node.js con módulos ES y Express 5.
- SQLite mediante `better-sqlite3`, con WAL, claves foráneas, migraciones y `user_version`.
- Cabeceras de seguridad con Helmet y política CSP estricta, sin CDN ni estilos/scripts en línea.
- Catálogo público sin login: inicio, categorías, búsqueda por título, autor y categoría, ficha, portadas y disponibilidad.
- Solicitud de préstamo sin cuenta: cédula ecuatoriana validada, nombres, apellidos, curso, libro y días.
- Reglas configurables aplicadas en el servidor y reflejadas en las páginas públicas mediante la API.
- Consulta de préstamo con cédula y código, renovación y bloqueo por vencimiento o devolución.
- Panel administrativo protegido: login/logout, resumen, libros, ejemplares, categorías, estudiantes, préstamos, devoluciones, reglas, documentos digitales e historial.
- Seguridad administrativa: contraseñas con scrypt, sesiones en base con token almacenado como hash, cookie HttpOnly/SameSite=Strict, CSRF y throttle de intentos de login.
- Lector digital con PDF.js local: solo accesible con un préstamo activo y vigente; el token va en el fragmento de la URL y se guarda hasheado; se revoca al devolver o vencer.
- Carga de portadas y PDF con validación de tipo real (magic bytes), límites de tamaño y nombres aleatorios.
- Diseño oscuro futurista azul/violeta/cian, adaptable a celular, tableta y escritorio.
- 59 pruebas automáticas con base SQLite temporal aislada.
- Scripts de respaldo y de creación de administradores.

---

## 6. Estructura principal

```text
biblioteca-ueea/
├─ public/                  HTML, CSS y JavaScript del navegador
│  ├─ admin/               Panel administrativo
│  ├─ css/                 Hojas de estilo
│  ├─ img/                 Logo oficial y portada provisional
│  ├─ js/                  Lógica del navegador
│  ├─ pages/               Páginas públicas
│  └─ vendor/pdfjs/        PDF.js local (sin CDN)
├─ src/                     Servidor, rutas, servicios, repositorios y base de datos
│  ├─ controllers/
│  ├─ database/
│  ├─ middlewares/
│  ├─ repositories/
│  ├─ routes/
│  ├─ services/
│  └─ utils/
├─ storage/                 Base de datos, portadas, PDF y respaldos (no se publica)
├─ scripts/                 Inicialización, respaldo y administradores
├─ tests/                   Pruebas automáticas
├─ .env                     Configuración local (no se versiona)
├─ .env.example             Ejemplo de configuración
├─ package.json
└─ README.md
```

Archivos importantes:

| Archivo | Función |
|---|---|
| `src/server.js` | Arranca el servidor. |
| `src/app.js` | Configura Express, la CSP, los estáticos y las rutas. |
| `src/config.js` | Lee `.env` y define rutas y opciones. |
| `src/database/esquema.sql` | Tablas, relaciones, restricciones e índices. |
| `src/database/conexion.js` | Abre SQLite y activa WAL, claves foráneas y tiempo de espera. |
| `src/database/inicializacion.js` | Crea la base, aplica migraciones y carga la configuración inicial. |
| `src/middlewares/auth.middleware.js` | Protege el panel y la API administrativa. |
| `src/services/prestamos.service.js` | Reglas de préstamo, devolución y renovación. |
| `src/services/lectura.service.js` | Autorización y bloqueo del lector digital. |
| `public/js/lector.js` | Lector PDF.js protegido. |
| `public/admin/js/admin.js` | Lógica del panel administrativo. |
| `tests/helpers.js` | Servidor y base temporal aislada para cada prueba. |
| `scripts/crear-admin.js` | Comando `npm run admin:crear`. |
| `scripts/respaldo.js` | Comando `npm run db:backup`. |

---

## 7. Base de datos

Se guarda en:

```text
storage/biblioteca.db
```

Las portadas, los PDF y los respaldos se guardan en:

```text
storage/portadas/
storage/documentos/
storage/respaldos/
```

Ninguna de esas carpetas se sirve directamente al navegador: los archivos privados se entregan mediante rutas controladas por el servidor.

Las pruebas automáticas no usan `storage/biblioteca.db`: crean una base temporal en la carpeta temporal del sistema y la eliminan al terminar.

### Respaldo

```powershell
npm.cmd run db:backup
```

Usa la copia consistente de SQLite (no copia el archivo mientras el servidor escribe) y guarda el respaldo en `storage/respaldos/`.

---

## 8. Configuración

El archivo `.env` contiene la configuración local:

```ini
PORT=3000
HOST=127.0.0.1
NODE_ENV=development
DB_PATH=./storage/biblioteca.db
STORAGE_DIR=./storage
ZONA_HORARIA=America/Guayaquil
SESION_HORAS=8
```

`COOKIE_SECURE=1` activa el atributo `Secure` de la cookie de sesión (obligatorio detrás de HTTPS). Para acceder desde otro computador de la red local, cambiar `HOST=0.0.0.0` y reiniciar el servidor. No exponer el sistema directamente a Internet sin HTTPS y una revisión de seguridad.

El archivo `.env` no se versiona. `.env.example` sirve como plantilla.

---

## 9. Extensiones recomendadas de Visual Studio Code

El proyecto incluye `.vscode/extensions.json`:

- **EditorConfig for VS Code**: respeta la indentación y los finales de línea.
- **SQLite Viewer**: permite abrir y revisar `storage/biblioteca.db`.
- **REST Client**: permite probar las rutas de la API desde un archivo `.http`.
- **Error Lens**: muestra los errores directamente en la línea.

También se incluye `.vscode/launch.json` para iniciar el servidor con `F5`.

---

## 10. Problemas frecuentes

**El puerto 3000 está ocupado**

Cerrar el otro servidor o cambiar `PORT` en `.env`.

**`npm` no se reconoce o PowerShell muestra un error de scripts**

Usar `npm.cmd` o aplicar la corrección de política de ejecución indicada arriba.

**La base de datos no se crea**

Ejecutar `npm.cmd run db:init` y revisar que la carpeta `storage/` tenga permisos de escritura.

**No puedo entrar al panel**

No hay contraseña por defecto. Crear el administrador con `npm.cmd run admin:crear` y usar esas credenciales en `/admin`.

**El lector no abre el libro**

El enlace de lectura es personal, caduca y se renueva cada vez que se consulta el préstamo. Abrir el lector desde la confirmación o la consulta del préstamo, con el préstamo vigente.
