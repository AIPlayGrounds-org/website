import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'parse5';
import { baselineSecurityHeaders } from '../worker/security-headers.ts';

const ga = [
  'https://www.googletagmanager.com',
  'https://www.google-analytics.com',
  'https://region1.google-analytics.com',
  'https://analytics.google.com',
  'https://region1.analytics.google.com',
];
const clarity = ['https://*.clarity.ms', 'https://c.bing.com'];
const challenge = 'https://challenges.cloudflare.com';

const hash = (text) =>
  "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";

export function policyForHtml(html) {
  const scripts = new Set();
  const styles = new Set();
  const attributes = new Set();
  function walk(node) {
    const attrs = new Map(node.attrs?.map(({ name, value }) => [name, value]));
    const text = node.childNodes?.map((child) => child.value ?? '').join('');
    if (text && node.tagName === 'script' && !attrs.has('src'))
      scripts.add(hash(text));
    if (text && node.tagName === 'style') styles.add(hash(text));
    if (attrs.has('style')) attributes.add(hash(attrs.get('style')));
    for (const child of node.childNodes ?? []) walk(child);
    if (node.content) walk(node.content);
  }
  walk(parse(html));

  return [
    "default-src 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "font-src 'self'",
    "script-src 'self' " +
      [
        ...scripts,
        challenge,
        ga[0],
        'https://www.clarity.ms',
        'https://static.cloudflareinsights.com',
      ].join(' '),
    ["style-src 'self'", ...styles].join(' '),
    'style-src-attr ' +
      (attributes.size
        ? ["'unsafe-hashes'", ...attributes].join(' ')
        : "'none'"),
    ["img-src 'self' data:", ...ga, ...clarity].join(' '),
    [
      "connect-src 'self'",
      challenge,
      ...ga,
      ...clarity,
      'https://cloudflareinsights.com',
    ].join(' '),
    'frame-src ' + challenge,
  ].join('; ');
}

async function documents(root, dir = '') {
  const entries = await readdir(join(root, dir), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = dir ? dir + '/' + entry.name : entry.name;
    if (entry.isDirectory()) files.push(...(await documents(root, relative)));
    else if (entry.name.endsWith('.html')) files.push(relative);
  }
  return files.sort();
}

export async function buildHeaders(root = 'dist', { preview = false } = {}) {
  const assets = await readdir(join(root, '_astro'), { withFileTypes: true });
  // Keep fingerprinted names so conditional caching and future cache policy remain safe.
  for (const asset of assets) {
    if (
      !asset.isFile() ||
      !/\.[\w-]{8}(?:_[\w-]+)?\.[a-z0-9]+$/i.test(asset.name)
    )
      throw new Error('Asset without expected fingerprint: ' + asset.name);
  }

  const rules = [];
  const add = (path, fields, detach = []) => {
    const lines = [
      path,
      ...detach.map((key) => '  ! ' + key),
      ...Object.entries(fields).map(
        ([key, value]) => '  ' + key + ': ' + value,
      ),
    ];
    if (lines.some((line) => Buffer.byteLength(line) > 2000))
      throw new Error('Static Assets header rule exceeds 2,000 bytes: ' + path);
    rules.push(lines.join('\n'));
  };
  const csp = 'Content-Security-Policy-Report-Only';
  const fallback = await readFile(join(root, '404.html'), 'utf8');
  add('/*', {
    ...baselineSecurityHeaders,
    Allow: 'GET, HEAD',
    ...(preview
      ? {
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        }
      : {}),
  });

  // Match non-root URLs only. The exact root rule sorts before any splat.
  const fallbackPolicy = { [csp]: policyForHtml(fallback) };
  add('/:segment', fallbackPolicy);
  add('/:segment/*', fallbackPolicy);

  // Static Assets defaults to revalidation, including on misses under /_astro/.
  for (const file of await documents(root)) {
    if (file === '404.html') continue;
    if (!/^[a-z]/.test(file))
      throw new Error('HTML path must sort after the fallback CSP: ' + file);
    const html = await readFile(join(root, file), 'utf8');
    const fields = { [csp]: policyForHtml(html) };
    add('/' + file, fields, [csp]);
    if (file.endsWith('index.html'))
      add('/' + file.slice(0, -'index.html'.length), fields, [csp]);
  }
  if (rules.length > 100)
    throw new Error('Static Assets header rule limit exceeded');
  await writeFile(join(root, '_headers'), rules.join('\n\n') + '\n');
}

if (
  process.argv[1] &&
  import.meta.url === new URL(process.argv[1], 'file:').href
)
  await buildHeaders('dist', {
    preview:
      process.env.WORKERS_CI === '1' &&
      process.env.WORKERS_CI_BRANCH !== 'main',
  });
