import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import worker from '../worker/index.ts';

test('contacto deshabilitado, rutas y delegación', async () => {
  let called = false;
  const env = {
    ASSETS: {
      fetch: async () => {
        called = true;
        return new Response('asset');
      },
    },
  };
  const request = (path, method = 'GET') =>
    new Request(`https://example.test${path}`, { method });
  let res = await worker.fetch(request('/api/contact', 'POST'), env);
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.deepEqual(await res.json(), { error: 'unavailable' });
  for (const path of [
    '/api/contact',
    '/api/academy-waitlist',
    '/api/events-subscription',
  ]) {
    assert.equal((await worker.fetch(request(path, 'POST'), env)).status, 503);
    assert.equal(
      (await worker.fetch(request(`${path}/availability`), env)).status,
      503,
    );
  }
  res = await worker.fetch(request('/api/contact'), env);
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'POST');
  const unknown = await worker.fetch(request('/api/unknown'), env);
  assert.equal(unknown.status, 404);
  assert.equal(unknown.headers.get('Cache-Control'), 'no-store');
  assert.equal(unknown.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(unknown.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(unknown.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(called, false);
  const page = await worker.fetch(request('/'), env);
  assert.equal(page.headers.get('X-Robots-Tag'), null);
  assert.equal(await page.text(), 'asset');
});

test('preview no indexa y los tres formularios permanecen deshabilitados', async () => {
  const env = {
    DEPLOYMENT_ENV: 'preview',
    FORMS_EMPRESAS_ENABLED: 'false',
    FORMS_ACADEMY_ENABLED: 'false',
    FORMS_EVENTS_ENABLED: 'false',
    ASSETS: { fetch: async () => new Response('preview') },
  };
  for (const path of [
    '/api/contact/availability',
    '/api/academy-waitlist/availability',
    '/api/events-subscription/availability',
  ]) {
    const response = await worker.fetch(
      new Request(`https://example.test${path}`),
      env,
    );
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  }
  const page = await worker.fetch(new Request('https://example.test/'), env);
  assert.equal(page.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
});

test('los errores de assets reciben las cabeceras del Worker', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const response = await worker.fetch(new Request('https://example.test/'), {
    DEPLOYMENT_ENV: 'preview',
    ASSETS: {
      fetch: async () => {
        throw new Error('interno');
      },
    },
  });
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.deepEqual(await response.json(), { error: 'unavailable' });
  assert.equal(log.mock.callCount(), 1);
});
