import { websiteForms, type WebsiteForm } from '../src/data/website-forms.ts';
import { type FormBindings } from './form-config.ts';
import { websiteForm } from './forms.ts';
import { hasAccess, isDesignSystemPath } from './access.ts';
import { baselineSecurityHeaders } from './security-headers.ts';

type Env = Omit<Cloudflare.Env, 'DEPLOYMENT_ENV'> &
  FormBindings & { ACCESS_DESIGN_SYSTEM_AUD?: string; DEPLOYMENT_ENV?: string };
const formRoutes = Object.entries(websiteForms) as [
  WebsiteForm,
  (typeof websiteForms)[WebsiteForm],
][];

async function handleRequest(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (isDesignSystemPath(pathname)) {
    const authorized = await hasAccess(
      request.headers.get('Cf-Access-Jwt-Assertion'),
      env.ACCESS_DESIGN_SYSTEM_AUD,
    );
    if (!authorized)
      return new Response('Forbidden', {
        status: 403,
        headers: {
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('Cache-Control', 'private, no-store');
    return new Response(response.body, { status: response.status, headers });
  }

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

  return env.ASSETS.fetch(request);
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
