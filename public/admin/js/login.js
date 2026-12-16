/**
 * Inicio de sesión del panel administrativo.
 * Envía las credenciales por JSON; el servidor responde con una cookie
 * HttpOnly y el token CSRF que usará el panel.
 */

const formulario = document.querySelector('[data-form-login]');
const campoUsuario = document.querySelector('#login-usuario');
const campoPassword = document.querySelector('#login-password');
const cajaError = document.querySelector('[data-error-login]');
const boton = document.querySelector('[data-boton-login]');

function mostrarError(mensaje) {
  if (!cajaError) return;
  cajaError.textContent = mensaje;
  cajaError.hidden = false;
}

function ocultarError() {
  if (!cajaError) return;
  cajaError.hidden = true;
  cajaError.textContent = '';
}

if (formulario) {
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    ocultarError();

    const usuario = (campoUsuario?.value ?? '').trim();
    const password = campoPassword?.value ?? '';

    if (!usuario || !password) {
      mostrarError('Ingresa tu usuario y tu contraseña para continuar.');
      (!usuario ? campoUsuario : campoPassword)?.focus();
      return;
    }

    if (boton) {
      boton.disabled = true;
      boton.textContent = 'Verificando…';
    }

    try {
      const respuesta = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ usuario, password })
      });

      let cuerpo = null;
      try {
        cuerpo = await respuesta.json();
      } catch {
        cuerpo = null;
      }

      if (!respuesta.ok) {
        const codigo = cuerpo?.error?.codigo;
        let mensaje = cuerpo?.error?.mensaje ?? 'No se pudo iniciar sesión. Inténtalo nuevamente.';

        if (codigo === 'DEMASIADOS_INTENTOS') {
          mensaje =
            cuerpo?.error?.mensaje ??
            'Demasiados intentos fallidos. Espera unos minutos antes de volver a intentarlo.';
        }

        mostrarError(mensaje);
        if (campoPassword) {
          campoPassword.value = '';
          campoPassword.focus();
        }
        return;
      }

      window.location.replace('/admin/');
    } catch {
      mostrarError('No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      if (boton) {
        boton.disabled = false;
        boton.textContent = 'Iniciar sesión';
      }
    }
  });
}
