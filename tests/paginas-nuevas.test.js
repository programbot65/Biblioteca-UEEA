import test from 'node:test';
import assert from 'node:assert/strict';
import { iniciarApp, iniciarSesionAdmin } from './helpers.js';

const PAGINAS_PUBLICAS_NUEVAS = [
  {
    ruta: '/pages/solicitar-prestamo',
    archivo: 'solicitar-prestamo.html',
    css: ['/css/global.css', '/css/navegacion.css', '/css/libros.css', '/css/prestamos.css'],
    js: ['/js/navegacion.js', '/js/solicitar-prestamo.js'],
    marcas: [
      'data-form-solicitud',
      'data-curso',
      'data-libro',
      'data-libro-preview',
      'data-dias',
      'data-reglas',
      'data-error-solicitud',
      'data-resultado'
    ],
    logosMinimos: 2
  },
  {
    ruta: '/pages/consulta-prestamo',
    archivo: 'consulta-prestamo.html',
    css: ['/css/global.css', '/css/navegacion.css', '/css/libros.css', '/css/prestamos.css'],
    js: ['/js/navegacion.js', '/js/consulta-prestamo.js'],
    marcas: [
      'data-panel-consulta',
      'data-form-consulta',
      'id="consulta-cedula"',
      'id="consulta-codigo"',
      'data-reglas',
      'data-error-consulta',
      'data-resultado-consulta'
    ],
    logosMinimos: 2
  },
  {
    ruta: '/pages/lector',
    archivo: 'lector.html',
    css: ['/css/global.css', '/css/navegacion.css', '/css/lector.css'],
    js: ['/js/lector.js'],
    marcas: [
      'data-estado-cargando',
      'data-bloqueo',
      'data-bloqueo-titulo',
      'data-bloqueo-mensaje',
      'data-bloqueo-detalle',
      'data-reintentar-lectura',
      'data-bloqueo-consulta',
      'data-lector',
      'data-lector-info',
      'data-pagina-anterior',
      'data-pagina-siguiente',
      'data-pagina-actual',
      'data-zoom="75"',
      'data-zoom="100"',
      'data-zoom="125"',
      'data-zoom="150"',
      'data-zoom="200"',
      'data-lector-vigencia',
      'data-cerrar-lectura',
      'data-lector-aviso',
      'data-lienzo',
      'data-canvas',
      'noindex, nofollow'
    ],
    logosMinimos: 1
  }
];

function afirmarPaginaLimpia(html, ruta) {
  assert.doesNotMatch(html, /https?:\/\//, `${ruta} no debe usar CDN ni recursos externos.`);
  assert.doesNotMatch(html, /<style[\s>]/i, `${ruta} no debe incluir estilos en línea.`);
  assert.doesNotMatch(
    html,
    /<script(?![^>]*\bsrc=)[^>]*>/i,
    `${ruta} no debe incluir scripts en línea.`
  );
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i, `${ruta} no debe usar manejadores en línea.`);
  assert.doesNotMatch(html, /href="\/admin/i, `${ruta} no debe enlazar al panel administrativo.`);
  assert.doesNotMatch(html, /Leer libro/i, `${ruta} no debe incluir un botón estático de lectura.`);
}

test('las páginas nuevas de préstamo y lector responden con su estructura y recursos', async (t) => {
  const { baseUrl } = await iniciarApp(t);

  for (const pagina of PAGINAS_PUBLICAS_NUEVAS) {
    const respuesta = await fetch(`${baseUrl}${pagina.ruta}`);
    const html = await respuesta.text();

    assert.equal(respuesta.status, 200, pagina.ruta);
    assert.match(respuesta.headers.get('content-type') ?? '', /text\/html/, pagina.ruta);
    assert.match(html, /Biblioteca UEEA/, pagina.ruta);
    assert.match(html, /Unidad Educativa Ecuatoriana Austriaca/, pagina.ruta);
    assert.match(html, /\/img\/logo-ueea\.webp/, pagina.ruta);
    assert.match(html, /\/img\/logo-biblioteca\.svg/, pagina.ruta);

    const logos = html.match(/\/img\/logo-ueea\.webp/g) ?? [];
    assert.ok(
      logos.length >= pagina.logosMinimos,
      `${pagina.ruta}: se esperaban al menos ${pagina.logosMinimos} logos y hay ${logos.length}.`
    );

    for (const css of pagina.css) {
      assert.ok(html.includes(`href="${css}"`), `${pagina.ruta} debe cargar ${css}.`);
    }

    for (const js of pagina.js) {
      assert.ok(html.includes(js), `${pagina.ruta} debe cargar ${js}.`);
    }

    for (const marca of pagina.marcas) {
      assert.ok(html.includes(marca), `${pagina.ruta} debe incluir ${marca}.`);
    }

    afirmarPaginaLimpia(html, pagina.ruta);

    // La ruta con extensión .html también se sirve.
    const conExtension = await fetch(`${baseUrl}/pages/${pagina.archivo}`);
    assert.equal(conExtension.status, 200, pagina.archivo);
  }
});

test('el lector declara CSP para PDF.js (worker, wasm y fuentes locales)', async (t) => {
  const { baseUrl } = await iniciarApp(t);
  const respuesta = await fetch(`${baseUrl}/pages/lector`);
  const csp = respuesta.headers.get('content-security-policy') ?? '';

  assert.equal(respuesta.status, 200);
  assert.match(csp, /worker-src 'self' blob:/);
  assert.match(csp, /'wasm-unsafe-eval'/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /style-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
});

test('los recursos nuevos (logo, estilos, scripts y PDF.js local) se sirven correctamente', async (t) => {
  const { baseUrl } = await iniciarApp(t);

  const logo = await fetch(`${baseUrl}/img/logo-ueea.webp`);
  assert.equal(logo.status, 200);
  assert.match(logo.headers.get('content-type') ?? '', /^image\/webp/);
  const bytesLogo = Buffer.from(await logo.arrayBuffer());
  assert.equal(bytesLogo.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(bytesLogo.subarray(8, 12).toString('ascii'), 'WEBP');

  const recursos = [
    ['/css/prestamos.css', /text\/css/],
    ['/css/lector.css', /text\/css/],
    ['/js/prestamos-comun.js', /javascript/],
    ['/js/solicitar-prestamo.js', /javascript/],
    ['/js/consulta-prestamo.js', /javascript/],
    ['/js/lector.js', /javascript/],
    ['/vendor/pdfjs/pdf.min.mjs', /javascript/],
    ['/vendor/pdfjs/pdf.worker.min.mjs', /javascript/],
    ['/vendor/pdfjs/cmaps/78-EUC-H.bcmap', /.*/],
    ['/vendor/pdfjs/standard_fonts/FoxitSerif.pfb', /.*/],
    ['/vendor/pdfjs/wasm/quickjs-eval.js', /javascript/],
    ['/vendor/pdfjs/iccs/CGATS001Compat-v2-micro.icc', /.*/],
    ['/vendor/pdfjs/image_decoders/pdf.image_decoders.min.mjs', /javascript/]
  ];

  for (const [ruta, tipo] of recursos) {
    const respuesta = await fetch(`${baseUrl}${ruta}`);
    assert.equal(respuesta.status, 200, ruta);
    assert.match(respuesta.headers.get('content-type') ?? '', tipo, ruta);
    const contenido = await respuesta.arrayBuffer();
    assert.ok(contenido.byteLength > 0, ruta);
  }

  // Los estilos y scripts nuevos tampoco usan recursos externos ni estilos en línea.
  const css = await (await fetch(`${baseUrl}/css/lector.css`)).text();
  assert.doesNotMatch(css, /https?:\/\//);
  assert.doesNotMatch(css, /@import/i);

  const js = await (await fetch(`${baseUrl}/js/lector.js`)).text();
  assert.doesNotMatch(js, /https?:\/\//);
  assert.match(js, /\/vendor\/pdfjs\/pdf\.min\.mjs/);
  assert.match(js, /\/vendor\/pdfjs\/pdf\.worker\.min\.mjs/);
});

/* ------------------------------------------------------------------ */
/* Panel administrativo: páginas y protección desde el servidor        */
/* ------------------------------------------------------------------ */

function afirmarRedireccionLogin(respuesta, origen) {
  assert.equal(respuesta.status, 302, origen);
  assert.equal(respuesta.headers.get('location'), '/admin/login', origen);
}

test('el panel administrativo protege sus páginas y redirige según la sesión', async (t) => {
  const { baseUrl } = await iniciarApp(t, { admin: true });

  const loginPagina = await fetch(`${baseUrl}/admin/login`);
  const htmlLogin = await loginPagina.text();
  assert.equal(loginPagina.status, 200);
  assert.match(loginPagina.headers.get('content-type') ?? '', /text\/html/);
  assert.match(htmlLogin, /data-form-login/);
  assert.match(htmlLogin, /\/img\/logo-ueea\.webp/);
  assert.match(htmlLogin, /\/admin\/css\/admin\.css/);
  assert.match(htmlLogin, /\/admin\/js\/login\.js/);
  assert.doesNotMatch(htmlLogin, /https?:\/\//);
  assert.doesNotMatch(htmlLogin, /<style[\s>]/i);
  assert.doesNotMatch(htmlLogin, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(htmlLogin, /\son[a-z]+\s*=/i);

  for (const ruta of ['/admin', '/admin/', '/admin/index.html']) {
    afirmarRedireccionLogin(await fetch(`${baseUrl}${ruta}`, { redirect: 'manual' }), ruta);
  }

  for (const ruta of ['/admin/css/admin.css', '/admin/js/admin.js', '/admin/js/login.js']) {
    const recurso = await fetch(`${baseUrl}${ruta}`);
    assert.equal(recurso.status, 200, ruta);
  }

  const login = await iniciarSesionAdmin(baseUrl);
  assert.equal(login.respuesta.status, 200);
  const cookie = login.cookie;

  const panel = await fetch(`${baseUrl}/admin/`, {
    headers: { Cookie: cookie },
    redirect: 'manual'
  });
  const htmlPanel = await panel.text();
  assert.equal(panel.status, 200);
  assert.match(htmlPanel, /data-page="admin"/);
  assert.match(htmlPanel, /data-nav="resumen"/);
  assert.match(htmlPanel, /\/img\/logo-ueea\.webp/);
  assert.match(htmlPanel, /\/admin\/js\/admin\.js/);
  assert.doesNotMatch(htmlPanel, /https?:\/\//);
  assert.doesNotMatch(htmlPanel, /\son[a-z]+\s*=/i);

  const loginConSesion = await fetch(`${baseUrl}/admin/login`, {
    headers: { Cookie: cookie },
    redirect: 'manual'
  });
  assert.equal(loginConSesion.status, 302);
  assert.equal(loginConSesion.headers.get('location'), '/admin/');

  // Una cookie de sesión inválida no abre el panel.
  afirmarRedireccionLogin(
    await fetch(`${baseUrl}/admin/`, {
      headers: { Cookie: 'ueea_admin_sesion=token-invalido-1234567890' },
      redirect: 'manual'
    }),
    '/admin/ con cookie inválida'
  );
});
