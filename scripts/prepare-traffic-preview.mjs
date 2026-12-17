import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import ts from 'typescript';

const mode = process.argv[2] ?? 'selective';
if (!['global', 'selective', '404'].includes(mode)) {
  throw new Error('Modo esperado: global, selective o 404');
}
if (
  process.env.WORKERS_CI !== '1' ||
  !process.env.WORKERS_CI_BRANCH ||
  process.env.WORKERS_CI_BRANCH === 'main'
) {
  throw new Error('Usa el entorno de build aislado de una rama de preview');
}
await import('./check-preview-isolation.mjs');

const source = await readFile('wrangler.jsonc', 'utf8');
const { config, error } = ts.parseConfigFileTextToJson(
  'wrangler.jsonc',
  source,
);
if (error) throw new Error('No se pudo leer wrangler.jsonc');

const vars = config.previews.vars;
const flags = [
  'FORMS_EMPRESAS_ENABLED',
  'FORMS_ACADEMY_ENABLED',
  'FORMS_EVENTS_ENABLED',
];
if (
  vars.DEPLOYMENT_ENV !== 'preview' ||
  flags.some((name) => vars[name] !== 'false') ||
  typeof vars.ACCESS_DESIGN_SYSTEM_AUD !== 'string' ||
  !vars.ACCESS_DESIGN_SYSTEM_AUD ||
  vars.ACCESS_DESIGN_SYSTEM_AUD === config.vars.ACCESS_DESIGN_SYSTEM_AUD
) {
  throw new Error('La configuración de preview no cumple el aislamiento');
}

await mkdir('.wrangler', { recursive: true });
const assetDirectory = await mkdtemp('.wrangler/traffic-assets-');
await cp(config.assets.directory, assetDirectory, { recursive: true });
const headersPath = assetDirectory + '/_headers';
const headers = await readFile(headersPath, 'utf8');
if (!headers.startsWith('/*\n')) {
  throw new Error('No se encontró la regla base de cabeceras');
}
// Direct asset responses in a Preview never run the Worker's header fallback.
await writeFile(
  headersPath,
  headers
    .replaceAll(/^ {2}Cache-Control:.*$/gm, '  Cache-Control: no-store')
    .replace(
      '/*\n',
      '/*\n  Cache-Control: no-store\n  X-Robots-Tag: noindex, nofollow\n',
    ),
);

const candidate = {
  name: config.name,
  main: '../' + config.main,
  compatibility_date: config.compatibility_date,
  compatibility_flags: config.compatibility_flags,
  previews: {
    vars: {
      DEPLOYMENT_ENV: 'preview',
      FORMS_EMPRESAS_ENABLED: 'false',
      FORMS_ACADEMY_ENABLED: 'false',
      FORMS_EVENTS_ENABLED: 'false',
      ACCESS_DESIGN_SYSTEM_AUD: vars.ACCESS_DESIGN_SYSTEM_AUD,
    },
  },
  vars: {},
  send_metrics: false,
  preview_urls: true,
  workers_dev: false,
  assets: {
    directory: './' + assetDirectory.slice('.wrangler/'.length),
    binding: config.assets.binding,
    html_handling: config.assets.html_handling,
    not_found_handling:
      mode === '404' ? '404-page' : config.assets.not_found_handling,
    run_worker_first:
      mode === 'global'
        ? true
        : [
            '/api',
            '/api/*',
            '/design-system',
            '/design-system/*',
            '/design-system.html',
          ],
  },
};
const output = '.wrangler/traffic-' + mode + '.json';
await writeFile(output, JSON.stringify(candidate, null, 2) + '\n');
console.log(output);
