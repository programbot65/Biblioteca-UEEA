# Biblioteca UEEA

Sistema web para la gestión, búsqueda y consulta digital de los recursos bibliográficos de la biblioteca de la **Unidad Educativa Ecuatoriana Austriaca**.

**Estado actual:** Etapa 3 en cierre. La API pública del catálogo, la interfaz pública (inicio, catálogo, ficha y 404) y 21 pruebas automáticas funcionan. El panel administrativo y los préstamos se construirán en las siguientes etapas.

> **Continuidad del proyecto:** antes de retomar el trabajo o iniciar una conversación nueva, leer [`ESTADO_DEL_PROYECTO.md`](./ESTADO_DEL_PROYECTO.md). Allí están la etapa actual, lo que funciona, lo pendiente, las decisiones tomadas y la próxima tarea exacta.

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
cd "C:\Users\I'm_Marxz\Desktop\Biblioteca-UEEA-main"
npm.cmd install
npm.cmd run db:init
npm.cmd run dev
```

Abrir en el navegador:

**http://127.0.0.1:3000**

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
| `npm.cmd run db:init` | Crea la base de datos y aplica el esquema. No borra datos existentes. |
| `npm.cmd test` | Ejecuta las pruebas automáticas con `node:test`. |

---

## 4. Direcciones importantes

| Dirección | Contenido |
|---|---|
| `http://127.0.0.1:3000` | Página de inicio. |
| `http://127.0.0.1:3000/pages/catalogo` | Catálogo público con búsqueda, filtros y paginación. |
| `http://127.0.0.1:3000/pages/detalle-libro?id=1` | Ficha pública de un libro. |
| `http://127.0.0.1:3000/api/salud` | Comprobación del servidor. |
| `http://127.0.0.1:3000/api/inicio` | Cifras y reglas públicas del catálogo. |
| `http://127.0.0.1:3000/api/categorias` | Categorías con títulos activos. |
| `http://127.0.0.1:3000/api/libros` | Catálogo con búsqueda, filtros y paginación. |
| `http://127.0.0.1:3000/api/libros/:id` | Ficha pública de un libro. |
| `http://127.0.0.1:3000/api/libros/:id/portada` | Portada o imagen provisional. |

El panel administrativo se habilitará en la Etapa 4, en `/admin`.

---

## 5. Qué está implementado

- Proyecto Node.js con módulos ES.
- Express 5 con cabeceras de seguridad y política CSP.
- SQLite mediante `better-sqlite3`.
- Esquema completo de la base de datos con relaciones, restricciones e índices.
- Inicialización automática de la base y de las reglas de préstamo.
- Interfaz pública completa: inicio, navegación compartida, catálogo, ficha del libro y página 404.
- Ruta `/api/salud`.
- API pública del catálogo: inicio, categorías, libros, ficha y portada.
- Búsqueda sin tildes, filtros por categoría y disponibilidad, orden y paginación.
- Pruebas automáticas con una base SQLite temporal aislada (21 pruebas).

Todavía **no hay** panel administrativo, préstamos ni lector digital. La base real no tiene libros, estudiantes ni administrador.

---

## 6. Estructura principal

```text
biblioteca-ueea/
├─ public/                  HTML, CSS y JavaScript del navegador
│  ├─ index.html            Inicio
│  ├─ 404.html              Página no encontrada
│  ├─ pages/                Catálogo y ficha del libro
│  ├─ css/                  Sistema de diseño y estilos por página
│  ├─ js/                   Módulos del navegador
│  └─ img/                  Logo y portada provisional
├─ src/                     Servidor, rutas, servicios y base de datos
├─ storage/                 Base de datos, portadas y PDF (no se publica)
├─ scripts/                 Inicialización y mantenimiento
├─ tests/                   Pruebas automáticas
├─ .env                     Configuración local (no se versiona)
├─ .env.example             Ejemplo de configuración
├─ ESTADO_DEL_PROYECTO.md   Continuidad del proyecto
├─ package.json
└─ README.md
```

Archivos importantes:

| Archivo | Función |
|---|---|
| `src/server.js` | Arranca el servidor. |
| `src/app.js` | Configura Express y las rutas generales. |
| `src/config.js` | Lee `.env` y define rutas y opciones. |
| `src/database/esquema.sql` | Tablas, relaciones, restricciones e índices. |
| `src/database/conexion.js` | Abre SQLite y activa WAL, claves foráneas y tiempo de espera. |
| `src/database/inicializacion.js` | Crea la base y carga la configuración inicial. |
| `src/routes/publicas.routes.js` | Rutas de la API pública. |
| `src/controllers/publicas.controller.js` | Respuestas JSON y portadas. |
| `src/services/libros.service.js` | Búsqueda, filtros, paginación y validación. |
| `src/repositories/libros.repo.js` | Consultas SQL del catálogo. |
| `tests/catalogo.test.js` | Pruebas de la API pública. |
| `scripts/inicializar.js` | Comando `npm run db:init`. |
| `public/css/global.css` | Variables de color, tipografía y estilos base. |

---

## 7. Base de datos

Se guarda en:

```text
storage/biblioteca.db
```

Las portadas y los PDF se guardarán en:

```text
storage/portadas/
storage/documentos/
```

Esa carpeta **no** se sirve directamente al navegador. Los archivos privados se entregarán mediante rutas controladas por el servidor en la Etapa 6.

Las pruebas automáticas no usan `storage/biblioteca.db`: crean una base temporal en la carpeta temporal del sistema y la eliminan al terminar. Los datos de prueba usan el prefijo `TEST-`.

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

Para acceder desde otro computador de la red local, cambiar `HOST=0.0.0.0` y reiniciar el servidor. No exponer el sistema directamente a Internet sin HTTPS y una revisión de seguridad.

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

---

## 11. Siguiente etapa

**Cierre de la Etapa 3.** La interfaz pública ya está construida y las 21 pruebas pasan. Falta la revisión visual en móvil y tableta (390, 768 y 1024 px) por parte de la usuaria. Después sigue la **Etapa 4: administración** (login, panel y CRUD). El detalle exacto está en `ESTADO_DEL_PROYECTO.md`, sección 11.
