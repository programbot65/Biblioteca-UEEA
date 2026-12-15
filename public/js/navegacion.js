/**
 * Navegación compartida: menú móvil accesible, cabecera al desplazar
 * y año del pie. No usa estilos ni scripts en línea (CSP estricta).
 */

const cabecera = document.querySelector('[data-cabecera]');
const botonMenu = document.querySelector('[data-menu-boton]');
const menu = document.querySelector('[data-menu]');
const textoMenu = document.querySelector('[data-menu-texto]');

function menuAbierto() {
  return cabecera?.dataset.menuAbierto === 'true';
}

function cerrarMenu({ devolverFoco = false } = {}) {
  if (!cabecera || !botonMenu || !menuAbierto()) return;

  cabecera.dataset.menuAbierto = 'false';
  botonMenu.setAttribute('aria-expanded', 'false');

  if (textoMenu) textoMenu.textContent = 'Abrir menú';
  if (devolverFoco) botonMenu.focus();
}

if (cabecera && botonMenu && menu) {
  botonMenu.addEventListener('click', () => {
    const abrir = !menuAbierto();

    cabecera.dataset.menuAbierto = String(abrir);
    botonMenu.setAttribute('aria-expanded', String(abrir));

    if (textoMenu) textoMenu.textContent = abrir ? 'Cerrar menú' : 'Abrir menú';
  });

  menu.querySelectorAll('a').forEach((enlace) => {
    enlace.addEventListener('click', () => cerrarMenu());
  });

  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape') cerrarMenu({ devolverFoco: true });
  });

  document.addEventListener('click', (evento) => {
    if (menuAbierto() && !cabecera.contains(evento.target)) {
      cerrarMenu();
    }
  });

  const escritorio = window.matchMedia('(min-width: 861px)');
  escritorio.addEventListener('change', (evento) => {
    if (evento.matches) cerrarMenu();
  });
}

if (cabecera) {
  const actualizarCabecera = () => {
    cabecera.classList.toggle('cabecera--desplazada', window.scrollY > 12);
  };

  actualizarCabecera();
  window.addEventListener('scroll', actualizarCabecera, { passive: true });
}

const anioActual = document.querySelector('[data-anio]');

if (anioActual) {
  anioActual.textContent = String(new Date().getFullYear());
}
