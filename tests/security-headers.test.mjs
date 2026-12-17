import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { policyForHtml } from '../scripts/build-security-headers.mjs';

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
    false,
  );
  for (const value of [script, style, inlineStyle])
    assert.ok(policy.includes("'" + digest(value) + "'"));
  assert.ok(policy.includes("style-src-attr 'unsafe-hashes'"));
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval|nonce-/);
});

test('catalogue style exception excludes script and analytics', () => {
  const policy = policyForHtml('<main></main>', true);
  assert.ok(policy.includes("style-src-attr 'unsafe-inline'"));
  assert.doesNotMatch(
    policy,
    /googletagmanager|clarity\.ms|cloudflareinsights/,
  );
  assert.doesNotMatch(policy, /script-src[^;]*unsafe-inline/);
});
