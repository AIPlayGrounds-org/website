import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  buildHeaders,
  policyForHtml,
} from '../scripts/build-security-headers.mjs';

test('CSP hashes inline executable content and decoded style attributes', () => {
  const digest = (value) =>
    'sha256-' + createHash('sha256').update(value).digest('base64');
  const script = 'window.fixture = "<tag>";';
  const style = 'main { display: block; }';
  const inlineStyle = '--fixture: "example"';
  const policy = policyForHtml(
    '<script>' +
      script +
      '</script><style>' +
      style +
      '</style><main style="--fixture: &quot;example&quot;"></main>',
  );
  for (const value of [script, style, inlineStyle])
    assert.ok(policy.includes("'" + digest(value) + "'"));
  assert.ok(policy.includes("style-src-attr 'unsafe-hashes'"));
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval|nonce-/);
});

test('generated headers preserve canonical and direct HTML policies and reject unsafe immutable assets', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'security-headers-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, '_astro'));
  await writeFile(join(root, '_astro', 'page.Abc12345.js'), '');
  await writeFile(join(root, 'index.html'), '<main>Public</main>');
  await writeFile(join(root, '404.html'), '<main>Missing</main>');
  await buildHeaders(root);
  const output = await readFile(join(root, '_headers'), 'utf8');
  const rules = new Map(
    output
      .trimEnd()
      .split('\n\n')
      .map((rule) => {
        const [path, ...headers] = rule.split('\n');
        return [path, headers];
      }),
  );
  assert.deepEqual(rules.get('/'), rules.get('/index.html'));
  assert.deepEqual(rules.get('/404/'), rules.get('/404.html'));
  assert.ok(rules.get('/404/').includes('  Cache-Control: no-store'));
  for (const path of ['/', '/index.html', '/404.html', '/404/']) {
    assert.equal(
      rules
        .get(path)
        .filter((header) =>
          header.includes('Content-Security-Policy-Report-Only:'),
        ).length,
      1,
    );
    assert.doesNotMatch(
      rules.get(path).join('\n'),
      /immutable|Content-Security-Policy:/,
    );
  }
  assert.match(rules.get('/_astro/*').join('\n'), /immutable/);

  await buildHeaders(root, { preview: true });
  const preview = await readFile(join(root, '_headers'), 'utf8');
  assert.match(
    preview,
    /^\/\*\n(?: {2}[^\n]+\n)* {2}Cache-Control: no-store\n {2}X-Robots-Tag: noindex, nofollow$/m,
  );
  assert.doesNotMatch(preview, /immutable|must-revalidate/);
  assert.match(preview, /Content-Security-Policy-Report-Only:/);

  await writeFile(join(root, '_astro', 'unversioned.js'), '');
  await assert.rejects(
    buildHeaders(root),
    /Asset without expected fingerprint/,
  );
});
