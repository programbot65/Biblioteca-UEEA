PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  nombre_normalizado TEXT NOT NULL UNIQUE,
  descripcion TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS libros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL COLLATE NOCASE UNIQUE,
  titulo TEXT NOT NULL,
  titulo_normalizado TEXT NOT NULL,
  autor TEXT NOT NULL,
  autor_normalizado TEXT NOT NULL,
  editorial TEXT,
  anio_publicacion INTEGER CHECK (anio_publicacion IS NULL OR anio_publicacion BETWEEN 1000 AND 2100),
  descripcion TEXT,
  isbn TEXT,
  edicion TEXT,
  pais_ciudad TEXT,
  cdd TEXT,
  cut TEXT,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  portada_ruta TEXT,
  documento_ruta TEXT,
  documento_nombre TEXT,
  documento_mime TEXT,
  documento_tamano INTEGER CHECK (documento_tamano IS NULL OR documento_tamano > 0),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ejemplares (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  libro_id INTEGER NOT NULL REFERENCES libros(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  codigo TEXT NOT NULL COLLATE NOCASE UNIQUE,
  estado TEXT NOT NULL DEFAULT 'disponible'
    CHECK (estado IN ('disponible', 'prestado', 'mantenimiento', 'baja')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS estudiantes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cedula TEXT NOT NULL UNIQUE,
  nombres TEXT,
  apellidos TEXT,
  nombre TEXT NOT NULL,
  nombre_normalizado TEXT NOT NULL,
  curso TEXT NOT NULL,
  curso_normalizado TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS administradores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL COLLATE NOCASE UNIQUE,
  nombre TEXT,
  password_hash TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  ultimo_acceso TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS prestamos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  solicitud_id TEXT UNIQUE,
  estudiante_id INTEGER NOT NULL REFERENCES estudiantes(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  ejemplar_id INTEGER NOT NULL REFERENCES ejemplares(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  fecha_prestamo TEXT NOT NULL,
  fecha_limite TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'devuelto')),
  renovaciones INTEGER NOT NULL DEFAULT 0 CHECK (renovaciones >= 0),
  renovado_en TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (fecha_limite >= fecha_prestamo)
);

CREATE TABLE IF NOT EXISTS devoluciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prestamo_id INTEGER NOT NULL UNIQUE REFERENCES prestamos(id) ON UPDATE CASCADE ON DELETE CASCADE,
  fecha TEXT NOT NULL,
  observaciones TEXT,
  registrado_por INTEGER REFERENCES administradores(id) ON UPDATE CASCADE ON DELETE SET NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS accesos_lectura (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prestamo_id INTEGER NOT NULL UNIQUE REFERENCES prestamos(id) ON UPDATE CASCADE ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  ultimo_acceso TEXT,
  revocado_en TEXT
);

CREATE TABLE IF NOT EXISTS sesiones_admin (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  administrador_id INTEGER NOT NULL REFERENCES administradores(id) ON UPDATE CASCADE ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now')),
  expira_en TEXT NOT NULL,
  ultimo_acceso TEXT,
  ip TEXT,
  user_agent TEXT
);

CREATE TABLE IF NOT EXISTS configuracion (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  descripcion TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS historial_movimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN (
    'prestamo_creado',
    'prestamo_renovado',
    'prestamo_devuelto',
    'lectura_habilitada',
    'libro_creado',
    'libro_actualizado',
    'libro_desactivado',
    'libro_restaurado',
    'libro_eliminado',
    'portada_actualizada',
    'portada_eliminada',
    'documento_actualizado',
    'documento_eliminado',
    'ejemplar_creado',
    'ejemplar_actualizado',
    'ejemplar_eliminado',
    'categoria_creada',
    'categoria_actualizada',
    'categoria_eliminada',
    'estudiante_creado',
    'estudiante_actualizado',
    'estudiante_eliminado',
    'configuracion_actualizada',
    'sesion_iniciada',
    'administrador_creado',
    'administrador_actualizado'
  )),
  descripcion TEXT NOT NULL,
  administrador_id INTEGER REFERENCES administradores(id) ON UPDATE CASCADE ON DELETE SET NULL,
  estudiante_id INTEGER REFERENCES estudiantes(id) ON UPDATE CASCADE ON DELETE SET NULL,
  libro_id INTEGER REFERENCES libros(id) ON UPDATE CASCADE ON DELETE SET NULL,
  ejemplar_id INTEGER REFERENCES ejemplares(id) ON UPDATE CASCADE ON DELETE SET NULL,
  prestamo_id INTEGER REFERENCES prestamos(id) ON UPDATE CASCADE ON DELETE SET NULL,
  detalles TEXT,
  creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_libros_categoria ON libros(categoria_id);
CREATE INDEX IF NOT EXISTS idx_libros_activo ON libros(activo);
CREATE INDEX IF NOT EXISTS idx_libros_titulo ON libros(titulo_normalizado);
CREATE INDEX IF NOT EXISTS idx_libros_autor ON libros(autor_normalizado);
CREATE INDEX IF NOT EXISTS idx_ejemplares_libro ON ejemplares(libro_id, estado);
CREATE INDEX IF NOT EXISTS idx_estudiantes_nombre ON estudiantes(nombre_normalizado);
CREATE INDEX IF NOT EXISTS idx_estudiantes_curso ON estudiantes(curso_normalizado);
CREATE INDEX IF NOT EXISTS idx_prestamos_estudiante ON prestamos(estudiante_id);
CREATE INDEX IF NOT EXISTS idx_prestamos_ejemplar ON prestamos(ejemplar_id);
CREATE INDEX IF NOT EXISTS idx_prestamos_estado ON prestamos(estado);
CREATE INDEX IF NOT EXISTS idx_prestamos_limite ON prestamos(fecha_limite);
CREATE INDEX IF NOT EXISTS idx_devoluciones_fecha ON devoluciones(fecha);
CREATE INDEX IF NOT EXISTS idx_sesiones_expira ON sesiones_admin(expira_en);
CREATE INDEX IF NOT EXISTS idx_historial_creado ON historial_movimientos(creado_en);
CREATE INDEX IF NOT EXISTS idx_historial_tipo ON historial_movimientos(tipo);
CREATE INDEX IF NOT EXISTS idx_accesos_prestamo ON accesos_lectura(prestamo_id);
CREATE INDEX IF NOT EXISTS idx_estudiantes_cedula ON estudiantes(cedula);

CREATE UNIQUE INDEX IF NOT EXISTS idx_prestamos_ejemplar_activo
  ON prestamos(ejemplar_id) WHERE estado = 'activo';

PRAGMA user_version = 3;
