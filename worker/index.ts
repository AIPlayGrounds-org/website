import { websiteForms, type WebsiteForm } from '../src/data/website-forms.ts';
import { type FormBindings } from './form-config.ts';
import { websiteForm } from './forms.ts';
import { baselineSecurityHeaders } from './security-headers.ts';

type Env = Omit<Cloudflare.Env, 'DEPLOYMENT_ENV'> &
  FormBindings & { DEPLOYMENT_ENV?: string };
const formRoutes = Object.entries(websiteForms) as [
  WebsiteForm,
  (typeof websiteForms)[WebsiteForm],
][];

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);

  for (const [form, { endpoint }] of formRoutes) {
    if (pathname === endpoint || pathname === `${endpoint}/availability`)
      return websiteForm(request, env, form);
  }

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return Response.json(
      { error: 'not_found' },
      {
        status: 404,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  const response = await env.ASSETS.fetch(request);
  if (
    response.status !== 404 ||
    request.headers.get('Sec-Fetch-Mode') !== 'navigate' ||
    (request.method !== 'GET' && request.method !== 'HEAD')
  ) {
    return response;
  }

  // Fetch the generated document by its own path so its CSP hashes apply.
  const page = await env.ASSETS.fetch(
    new Request(new URL('/404/', request.url), { method: request.method }),
  );
  if (!page.ok) return response;
  return new Response(page.body, { status: 404, headers: page.headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    let response: Response;
    try {
      response = await handleRequest(request, env);
    } catch {
      console.error({
        event: 'worker_unexpected_error',
        level: 'error',
        provider: 'worker',
        operation: 'handle_request',
        error_code: 'unexpected_exception',
        environment: env.DEPLOYMENT_ENV ?? 'unknown',
      });
      // Do not expose provider exception messages or request data in automatic logs.
      response = Response.json({ error: 'unavailable' }, { status: 500 });
    }
    const { pathname } = new URL(request.url);
    const isApi = pathname === '/api' || pathname.startsWith('/api/');
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(baselineSecurityHeaders)) {
      if (!headers.has(name)) headers.set(name, value);
    }
    if (env.DEPLOYMENT_ENV === 'preview' || isApi) {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      headers.set('Cache-Control', 'no-store');
    } else if (response.status >= 400) {
      headers.set('Cache-Control', 'no-store');
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
} satisfies ExportedHandler<Env>;
