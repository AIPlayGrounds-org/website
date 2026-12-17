import { lines } from '../src/data/academy.ts';
import {
  contactFields,
  contactEmailPattern,
  contactLimits,
} from '../src/data/organization-contact.ts';
import {
  websiteForms,
  type EmailStatus,
  type SyncStatus,
  type WebsiteForm,
} from '../src/data/website-forms.ts';
import { formConfig, type FormBindings } from './form-config.ts';
import { confirmation } from './form-emails.ts';
import { googleSheets } from './google-sheets.ts';
import { resend, resendErrorCode } from './resend.ts';

const siteverify = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const uuid =
  /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const encode = new TextEncoder();
const integrationHeaders = [
  'Resend ID',
  'Estado de sincronización',
  'Estado del correo',
  'Resend Email ID',
  'Error de sincronización',
  'Error de correo',
  'Huella de solicitud',
];
const layouts = {
  empresas: {
    fields: contactFields,
    headers: [
      'ID',
      'Fecha',
      'Nombre completo',
      'Organización',
      'Correo electrónico',
      'Tipo de consulta',
      'Mensaje',
      'Estado',
      'Responsable',
      'Consentimiento',
    ],
  },
  academy: {
    fields: ['name', 'email', 'line'],
    headers: [
      'ID',
      'Fecha',
      'Nombre',
      'Correo electrónico',
      'Línea formativa',
      'Consentimiento',
    ],
  },
  events: {
    fields: ['name', 'email'],
    headers: ['ID', 'Fecha', 'Nombre', 'Correo electrónico', 'Consentimiento'],
  },
};
const column = (index: number) => String.fromCharCode(65 + index);
const reply = (
  status: number,
  data: object,
  headers?: Record<string, string>,
) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

async function readJson(
  source: Request | Response,
  max: number,
): Promise<unknown> {
  const reader = source.body?.getReader();
  if (!reader) return null;
  let size = 0;
  let text = '';
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false });
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        return undefined;
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function digest(key: CryptoKey, value: string) {
  const signature = await crypto.subtle.sign('HMAC', key, encode.encode(value));
  return [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function websiteForm(
  request: Request,
  env: FormBindings,
  form: WebsiteForm,
  send = fetch,
) {
  const url = new URL(request.url);
  const technicalError = (
    provider: string,
    operation: string,
    errorCode: string,
  ) =>
    console.error({
      event: 'form_integration_error',
      level: 'error',
      form,
      provider,
      operation,
      error_code: errorCode,
      environment: env.DEPLOYMENT_ENV ?? 'unknown',
    });
  const availability =
    url.pathname === `${websiteForms[form].endpoint}/availability`;
  const method = availability ? 'GET' : 'POST';
  if (request.method !== method)
    return reply(405, { error: 'method_not_allowed' }, { Allow: method });
  const config = formConfig(env, form, url);
  if (!config) {
    if (env.DEPLOYMENT_ENV === 'production')
      technicalError(
        'configuration',
        'form_config',
        'configuration_unavailable',
      );
    return reply(503, { error: 'unavailable' });
  }
  if (availability)
    return reply(200, {
      policyVersion: config.policy,
      privacyUrl: config.privacy,
    });
  if (
    request.headers.get('Origin') !== url.origin ||
    ![null, 'same-origin'].includes(request.headers.get('Sec-Fetch-Site'))
  )
    return reply(403, { error: 'origin' });
  if (
    request.headers.get('Content-Type')?.split(';')[0]?.trim().toLowerCase() !==
    'application/json'
  )
    return reply(415, { error: 'content_type' });

  const { fields, headers } = layouts[form];
  const raw = await readJson(request, form === 'empresas' ? 32_768 : 8192);
  if (raw === undefined) return reply(413, { error: 'too_large' });
  const expected = [
    ...fields,
    'submissionId',
    'policyVersion',
    'turnstileToken',
    'consent',
  ];
  if (
    !record(raw) ||
    Object.keys(raw).length !== expected.length ||
    !expected.every(
      (key) =>
        Object.hasOwn(raw, key) &&
        typeof raw[key] === (key === 'consent' ? 'boolean' : 'string'),
    )
  )
    return reply(422, { error: 'invalid' });
  const fieldError = (field: string) => reply(422, { error: 'invalid', field });
  const name = String(raw.name).trim();
  const email = String(raw.email).trim().toLowerCase();
  const organization = String(raw.organization ?? '').trim();
  const message = String(raw.message ?? '').trim();
  const selection = String(raw.inquiryType ?? raw.line ?? 'events');
  const line = lines.find(({ value }) => value === selection)?.title;
  const consent = raw.consent === true;
  const token = String(raw.turnstileToken);
  if (
    !name ||
    name.length > (form === 'empresas' ? contactLimits.name : 120) ||
    /[\p{Cc}\p{Cs}]/u.test(name)
  )
    return fieldError('name');
  if (
    email.length > contactLimits.email ||
    !contactEmailPattern.test(email) ||
    (form !== 'empresas' && !email.split('@')[1]?.includes('.'))
  )
    return fieldError('email');
  if (form === 'academy' && !line) return fieldError('line');
  if (form === 'empresas') {
    if (selection !== 'institutional' && selection !== 'commercial')
      return fieldError('inquiryType');
    if (
      !organization ||
      organization.length > contactLimits.organization ||
      /[\p{Cc}\p{Cs}]/u.test(organization)
    )
      return fieldError('organization');
    if (
      !message ||
      message.length > contactLimits.message ||
      /[\0\p{Cs}]/u.test(message)
    )
      return fieldError('message');
  }
  if (raw.policyVersion !== config.policy || (!consent && form !== 'empresas'))
    return fieldError('consent');
  if (!token.trim() || token.length > 2048)
    return reply(403, { error: 'verification' });

  const id = String(raw.submissionId).toLowerCase();
  if (!uuid.test(id)) return fieldError('submissionId');

  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip) return reply(503, { error: 'unavailable' });
  let key: CryptoKey;
  let verificationOperation = 'rate_limit';
  try {
    key = await crypto.subtle.importKey(
      'raw',
      encode.encode(config.hmac),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const limited = () =>
      reply(429, { error: 'rate_limited' }, { 'Retry-After': '60' });
    const allow = async (limiter: RateLimit, kind: string, value: string) =>
      (await limiter.limit({ key: await digest(key, `rate:${kind}:${value}`) }))
        .success;
    // Preserve the IP gate before the paid/remote work; email is gated after Siteverify.
    if (!(await allow(env.FORMS_IP_LIMIT, 'ip', ip))) return limited();
    verificationOperation = 'siteverify';
    const check = await send(siteverify, {
      method: 'POST',
      body: new URLSearchParams({ secret: config.turnstile, response: token }),
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    if (!check.ok) {
      technicalError('turnstile', 'siteverify', 'provider_unavailable');
      return reply(503, { error: 'verification_unavailable' });
    }
    const verification = await readJson(check, 8192);
    if (
      !record(verification) ||
      verification.success !== true ||
      verification.action !== websiteForms[form].action ||
      verification.hostname !== url.hostname ||
      (record(verification.metadata) &&
        verification.metadata.result_with_testing_key === true)
    )
      return reply(403, { error: 'verification' });
    verificationOperation = 'rate_limit';
    if (!(await allow(env.FORMS_EMAIL_LIMIT, 'email', email))) return limited();
  } catch {
    technicalError(
      verificationOperation === 'siteverify' ? 'turnstile' : 'worker',
      verificationOperation,
      'communication_unconfirmed',
    );
    return reply(503, { error: 'verification_unavailable' });
  }

  const date = new Date().toISOString();
  const purpose =
    {
      institutional: 'Alianzas institucionales',
      commercial: 'Soluciones y servicios de IA',
      events: 'Eventos y encuentros',
    }[selection] ?? `Futuras convocatorias: ${line}`;
  const evidence = JSON.stringify({
    marketing: consent,
    fecha: date,
    finalidad: purpose,
    tratamiento:
      form === 'empresas' ? 'Responder la consulta' : 'Gestionar el registro',
    mecanismo: form === 'empresas' ? 'checkbox_voluntario' : 'envio_informado',
    version: config.policy,
    politica: config.privacy,
    origen: url.origin,
  });
  const rowValues = {
    empresas: [
      id,
      date,
      name,
      organization,
      email,
      selection,
      message,
      'Nuevo',
      '',
      evidence,
    ],
    academy: [id, date, name, email, line ?? '', evidence],
    events: [id, date, name, email, evidence],
  }[form];
  const result = (sync: string, email: string, recorded: boolean) =>
    reply(200, {
      status: 'stored',
      requestId: id,
      sync,
      email,
      recorded,
      subscription:
        sync === 'subscribed'
          ? 'completed'
          : ['no_consent', 'opted_out', 'suppressed'].includes(sync)
            ? 'not_subscribed'
            : 'pending',
    });

  const sheets = googleSheets(config.google, config.sheet, send);
  const allHeaders = [...headers, ...integrationHeaders];
  const last = column(allHeaders.length - 1);
  const first = column(headers.length);
  let row: number;
  let sync: { id: string; status: SyncStatus; error: string } = {
    id: '',
    status: consent ? 'pending' : 'no_consent',
    error: '',
  };
  let emailStatus: EmailStatus = 'pending';
  let emailId = '';
  let emailError = '';
  try {
    const fingerprint = await digest(
      key,
      JSON.stringify([
        'submission',
        form,
        name,
        organization,
        email,
        selection,
        message,
        consent,
        config.policy,
        config.privacy,
      ]),
    );
    const [header] = await sheets.read(`A1:${last}1`);
    if (!allHeaders.every((value, index) => value === header?.[index]))
      throw new Error('sheet_headers');
    const existing = await sheets.locate(id);
    if (existing) {
      const [saved] = await sheets.read(`A${existing}:${last}${existing}`);
      if (saved?.[0] !== id) throw new Error('row_moved');
      if (saved[allHeaders.length - 1] !== fingerprint)
        return reply(409, { error: 'submission_conflict' });
      // Do not overwrite preferences or repeat provider work on a public retry.
      return result(saved[headers.length + 1], saved[headers.length + 2], true);
    }
    row = await sheets.append(last, [
      ...rowValues,
      '',
      sync.status,
      emailStatus,
      '',
      '',
      '',
      fingerprint,
    ]);
  } catch {
    technicalError('google_sheets', 'store_submission', 'storage_unconfirmed');
    return reply(503, { error: 'save_unconfirmed', requestId: id });
  }

  const provider = resend(config.resend, send);
  if (consent)
    sync = await provider.sync(
      email,
      name,
      config.segment,
      config.topics[selection]!,
    );
  if (sync.status === 'sync_error')
    technicalError('resend', 'sync_contact', sync.error);
  if (
    (form === 'empresas' && sync.status !== 'suppressed') ||
    sync.status === 'subscribed'
  ) {
    try {
      emailId = await provider.confirm(
        email,
        `${form}/${id}`,
        confirmation(form, name, line ?? ''),
      );
      emailStatus = 'accepted';
    } catch (error) {
      emailStatus = 'send_error';
      emailError = resendErrorCode(error);
      technicalError('resend', 'send_confirmation', emailError);
    }
  } else {
    emailStatus = 'not_sent';
  }

  try {
    await sheets.update(id, row, first, column(allHeaders.length - 2), [
      sync.id,
      sync.status,
      emailStatus,
      emailId,
      sync.error,
      emailError,
    ]);
  } catch {
    technicalError('google_sheets', 'update_status', 'status_unconfirmed');
    return result(sync.status, emailStatus, false);
  }
  return result(sync.status, emailStatus, true);
}
