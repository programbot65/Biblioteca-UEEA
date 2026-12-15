import test from 'node:test';
import assert from 'node:assert/strict';
import { iniciarApp } from './helpers.js';

test('GET /api/salud responde correctamente', async (t) => {
  const { baseUrl } = await iniciarApp(t);
  const respuesta = await fetch(`${baseUrl}/api/salud`);

  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers.get('x-content-type-options'), 'nosniff');

  const cuerpo = await respuesta.json();
  assert.equal(cuerpo.datos.estado, 'ok');
  assert.equal(cuerpo.datos.servicio, 'biblioteca-ueea');
});
