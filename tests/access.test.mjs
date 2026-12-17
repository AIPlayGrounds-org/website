import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { hasAccess, isDesignSystemPath } from '../worker/access.ts';
import worker from '../worker/index.ts';

test('Access valida firma, issuer, audiencia y caducidad', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = await exportJWK(publicKey);
  jwk.kid = 'test';
  const keys = createLocalJWKSet({ keys: [jwk] });
  const issuer = 'https://rapid-boat-4149.cloudflareaccess.com';
  const sign = (iss, aud, exp) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuer(iss)
      .setAudience(aud)
      .setExpirationTime(exp)
      .sign(privateKey);
  const valid = await sign(issuer, 'catalog', '1h');
  assert.equal(await hasAccess(valid, 'catalog', keys), true);
  assert.equal(await hasAccess(valid, undefined, keys), false);
  assert.equal(await hasAccess(valid, 'other', keys), false);
  assert.equal(
    await hasAccess(
      await sign('https://other.test', 'catalog', '1h'),
      'catalog',
      keys,
    ),
    false,
  );
  assert.equal(
    await hasAccess(await sign(issuer, 'catalog', 1), 'catalog', keys),
    false,
  );
  const other = await generateKeyPair('RS256');
  const forged = await new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer(issuer)
    .setAudience('catalog')
    .setExpirationTime('1h')
    .sign(other.privateKey);
  assert.equal(await hasAccess(forged, 'catalog', keys), false);
});

test('rutas protegidas deniegan antes de consultar assets', async () => {
  let called = false;
  const env = {
    ASSETS: {
      fetch: async () => {
        called = true;
        return new Response('asset');
      },
    },
  };
  for (const path of [
    '/design-system',
    '/design-system/',
    '/design-system/index.html',
    '/design-system/_astro/gallery.js',
    '/%64esign-system/x',
    '//design-system/',
    '/other%2F..%2Fdesign-system/index.html',
    '/design-system.html',
  ]) {
    assert.equal(isDesignSystemPath(path), true);
    assert.equal(
      (await worker.fetch(new Request(`https://example.test${path}`), env))
        .status,
      403,
    );
  }
  assert.equal(called, false);
});

test('Worker serves authorized catalogue assets with private cache policy', async (t) => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'worker-fixture' };
  const issuer = 'https://rapid-boat-4149.cloudflareaccess.com';
  t.mock.method(globalThis, 'fetch', async (input) => {
    assert.equal(String(input), issuer + '/cdn-cgi/access/certs');
    return Response.json({ keys: [jwk] });
  });
  const sign = (expiration) =>
    new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: jwk.kid })
      .setIssuer(issuer)
      .setAudience('fixture-catalog')
      .setExpirationTime(expiration)
      .sign(privateKey);
  const served = [];
  const env = {
    ACCESS_DESIGN_SYSTEM_AUD: 'fixture-catalog',
    ASSETS: {
      fetch: async (request) => {
        served.push(new URL(request.url).pathname);
        return new Response('fixture', {
          headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
        });
      },
    },
  };
  const request = (path, token) =>
    new Request('https://example.test' + path, {
      headers: { 'Cf-Access-Jwt-Assertion': token },
    });
  const current = await sign('1h');
  const paths = ['/design-system/', '/design-system/_astro/gallery.js'];
  for (const path of paths) {
    const response = await worker.fetch(request(path, current), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  }
  const denied = await worker.fetch(request(paths[1], await sign(1)), env);
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(served, paths);
});
