import { mkdir, readFile, writeFile } from 'node:fs/promises';
import ts from 'typescript';

const mode = process.argv[2] ?? 'selective';
if (!['global', 'selective', '404'].includes(mode)) {
  throw new Error('Modo esperado: global, selective o 404');
}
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
    directory: '../' + config.assets.directory,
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
await mkdir('.wrangler', { recursive: true });
await writeFile(output, JSON.stringify(candidate, null, 2) + '\n');
console.log(output);
