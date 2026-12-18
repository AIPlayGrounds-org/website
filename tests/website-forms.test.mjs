import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, verify } from 'node:crypto';
import { test } from 'node:test';
import { websiteForms } from '../src/data/website-forms.ts';
import { websiteForm } from '../worker/forms.ts';
import { resend } from '../worker/resend.ts';

const origin = 'https://forms.example.test';

test('los errores técnicos parciales se registran sin datos personales', async () => {
  const original = console.error;
  const logs = [];
  console.error = (value) => logs.push(value);
  try {
    for (const [options, operation] of [
      [{ appendFails: 503 }, 'store_submission'],
      [{ syncFails: 429 }, 'sync_contact'],
      [
        { emailFails: true, segment: 'events', topic: 'meetups' },
        'send_confirmation',
      ],
      [
        { updateFails: true, segment: 'events', topic: 'meetups' },
        'update_status',
      ],
      [{ redirectHost: 'challenges.cloudflare.com' }, 'siteverify'],
    ]) {
      const f = fixture('events', options);
      await f.run(f.request(), { DEPLOYMENT_ENV: 'production' });
      assert.equal(logs.at(-1).operation, operation);
      assert.equal(logs.at(-1).environment, 'production');
      assert.equal(logs.at(-1).level, 'error');
      assert.doesNotMatch(
        JSON.stringify(logs.at(-1)),
        /lucia|example\.test|token|fixture/i,
      );
    }
  } finally {
    console.error = original;
  }
});
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const technical = [
  'Resend ID',
  'Estado de sincronización',
  'Estado del correo',
  'Resend Email ID',
  'Error de sincronización',
  'Error de correo',
  'Huella de solicitud',
];
const schemas = {
  empresas: [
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
  academy: [
    'ID',
    'Fecha',
    'Nombre',
    'Correo electrónico',
    'Línea formativa',
    'Consentimiento',
  ],
  events: ['ID', 'Fecha', 'Nombre', 'Correo electrónico', 'Consentimiento'],
};
const sheetNames = {
  empresas: 'Empresas',
  academy: 'AI Academy',
  events: 'Eventos',
};
const control = {
  limit: async ({ key }) => {
    assert.match(key, /^[a-f\d]{64}$/);
    return { success: true };
  },
};
let serial = 0;

function fixture(form, options = {}) {
  const fields = {
    empresas: {
      inquiryType: 'institutional',
      organization: '=fixture()',
      message: 'Prueba.\nSegunda línea',
    },
    academy: { line: 'software-with-ai' },
    events: {},
  }[form];
  const payload = {
    ...fields,
    name: '<Lu & Cía>',
    email: 'Lucia@Example.test',
    consent: true,
    submissionId: randomUUID(),
    policyVersion: 'fixture-v1',
    turnstileToken: 'fresh-test-token',
    ...options.fields,
  };
  const env = {
    FORMS_EMPRESAS_ENABLED: 'true',
    FORMS_ACADEMY_ENABLED: 'true',
    FORMS_EVENTS_ENABLED: 'true',
    FORMS_ALLOWED_ORIGINS: origin,
    FORMS_POLICY_VERSION: payload.policyVersion,
    FORMS_PRIVACY_URL: '/privacidad/',
    FORMS_RATE_HMAC: '0'.repeat(64),
    FORMS_IP_LIMIT: control,
    FORMS_EMAIL_LIMIT: control,
    TURNSTILE_SECRET_KEY: 'fixture',
    TURNSTILE_ALLOWED_HOSTNAMES: 'forms.example.test',
    GOOGLE_SERVICE_ACCOUNT_EMAIL: `service-${++serial}@example.test`,
    GOOGLE_PRIVATE_KEY: pem.replaceAll('\n', '\\n'),
    GOOGLE_SPREADSHEET_ID: 'fixture-sheet-id',
    GOOGLE_SHEET_EMPRESAS: sheetNames.empresas,
    GOOGLE_SHEET_ACADEMY: sheetNames.academy,
    GOOGLE_SHEET_EVENTS: sheetNames.events,
    RESEND_EMAIL_API_KEY: 'fixture-email-key',
    RESEND_CONTACTS_API_KEY: 'fixture-contacts-key',
    RESEND_FROM_EMAIL: 'sender@example.test',
    RESEND_FROM_NAME: 'AI PlayGrounds',
    RESEND_REPLY_TO: 'reply@example.test',
    RESEND_SEGMENT_EMPRESAS_ID: 'companies',
    RESEND_SEGMENT_ACADEMY_ID: 'academy',
    RESEND_SEGMENT_EVENTS_ID: 'events',
    RESEND_TOPIC_INSTITUTIONAL_ID: 'partnerships',
    RESEND_TOPIC_COMMERCIAL_ID: 'solutions',
    RESEND_TOPIC_SOFTWARE_WITH_AI_ID: 'software',
    RESEND_TOPIC_AI_ENGINEERING_ID: 'engineering',
    RESEND_TOPIC_EVENTS_ID: 'meetups',
  };
  const rows = [[...schemas[form], ...technical], ['historical']];
  const calls = [];
  const segments = options.segments ?? [];
  const topics = options.topics ?? [];
  let contact = options.contact;
  let sheetsUnauthorized = options.sheetsUnauthorized;
  const responseError = (status, name) => Response.json({ name }, { status });

  const send = async (input, init) => {
    const url = new URL(input);
    const { method, body, headers } = init;
    assert.equal(init.redirect, 'manual');
    calls.push([url.host, url.pathname, method]);
    if (url.host === options.redirectHost)
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://redirect.example.test/' },
      });
    if (url.host === 'challenges.cloudflare.com') {
      assert.equal(body.get('response'), payload.turnstileToken);
      assert.equal(body.get('secret'), env.TURNSTILE_SECRET_KEY);
      assert.equal(body.has('remoteip'), false);
      return Response.json({
        success: true,
        hostname: 'forms.example.test',
        action: websiteForms[form].action,
        ...options.verification,
      });
    }
    if (url.host === 'oauth2.googleapis.com') {
      assert.equal(
        body.get('grant_type'),
        'urn:ietf:params:oauth:grant-type:jwt-bearer',
      );
      const [header, claim, signature] = body.get('assertion').split('.');
      assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url')), {
        alg: 'RS256',
        typ: 'JWT',
      });
      const assertions = JSON.parse(Buffer.from(claim, 'base64url'));
      assert.equal(assertions.iss, env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
      assert.equal(
        assertions.scope,
        'https://www.googleapis.com/auth/spreadsheets',
      );
      assert.equal(assertions.aud, input);
      assert.equal(assertions.exp - assertions.iat, 3600);
      assert.equal(
        verify(
          'RSA-SHA256',
          Buffer.from(`${header}.${claim}`),
          publicKey,
          Buffer.from(signature, 'base64url'),
        ),
        true,
      );
      return options.oauthFails
        ? responseError(401)
        : Response.json({ access_token: 'mock-token', expires_in: 3600 });
    }
    if (url.host === 'sheets.googleapis.com') {
      assert.equal(headers.Authorization, 'Bearer mock-token');
      if (sheetsUnauthorized) {
        sheetsUnauthorized = false;
        return responseError(401);
      }
      const range = decodeURIComponent(url.pathname.split('/values/')[1]);
      const expectedSheet = `'${sheetNames[form]}'!`;
      assert.ok(range.startsWith(expectedSheet));
      const cells = range.slice(expectedSheet.length);
      if (cells.endsWith(':append')) {
        assert.equal(method, 'POST');
        assert.equal(url.searchParams.get('valueInputOption'), 'RAW');
        assert.equal(url.searchParams.get('insertDataOption'), 'INSERT_ROWS');
        if (options.appendFails) return responseError(options.appendFails);
        const [row] = JSON.parse(body).values;
        assert.equal(row.length, rows[0].length);
        rows.push(row);
        if (options.appendAmbiguous) return responseError(503);
        const rowNumber = rows.length;
        if (options.reorder) rows.splice(1, 2, rows[2], rows[1]);
        if (options.disappear) rows.pop();
        return Response.json({
          updates: {
            updatedRows: 1,
            updatedRange: `${expectedSheet}A${rowNumber}:Z${rowNumber}`,
          },
        });
      }
      if (method === 'PUT') {
        assert.equal(url.searchParams.get('valueInputOption'), 'RAW');
        const [, start, index] = /^([A-Z])(\d+):[A-Z]\d+$/.exec(cells);
        const [values] = JSON.parse(body).values;
        assert.equal(start.charCodeAt(0) - 65, schemas[form].length);
        assert.equal(values.length, 6);
        assert.equal(rows[Number(index) - 1][0], payload.submissionId);
        if (options.updateFails) return responseError(503);
        rows[Number(index) - 1].splice(
          schemas[form].length,
          values.length,
          ...values,
        );
        return Response.json({});
      }
      const index = Number(/^A(\d+)/.exec(cells)[1]) - 1;
      if (cells === 'A2:A')
        return Response.json({ values: rows.slice(index).map(([id]) => [id]) });
      return Response.json({
        values: [
          cells.includes(':') ? (rows[index] ?? []) : [rows[index]?.[0]],
        ],
      });
    }
    assert.equal(url.host, 'api.resend.com');
    if (url.pathname === '/emails') {
      assert.equal(headers.Authorization, `Bearer ${env.RESEND_EMAIL_API_KEY}`);
      assert.equal(
        headers['Idempotency-Key'],
        `${form}/${payload.submissionId}`,
      );
      const data = JSON.parse(body);
      assert.deepEqual(data.to, ['lucia@example.test']);
      assert.equal(data.from, 'AI PlayGrounds <sender@example.test>');
      assert.equal(data.reply_to, 'reply@example.test');
      assert.ok(data.text.includes(payload.name));
      assert.ok(data.html.includes('&lt;Lu &amp; Cía&gt;'));
      assert.ok(data.html.includes('logo-ai-playgrounds-email.png'));
      assert.ok(!data.html.includes(payload.name));
      assert.equal(
        data.subject,
        {
          empresas: 'Hemos recibido tu solicitud',
          academy: 'Ya estás en nuestra lista de espera',
          events: 'Gracias por suscribirte a nuestros eventos',
        }[form],
      );
      if (form === 'academy')
        assert.ok(
          data.text.includes(
            fields.line === 'software-with-ai' && payload.line === fields.line
              ? 'Software with AI'
              : 'AI Engineering',
          ),
        );
      if (options.emailFails) return responseError(429, 'daily_quota_exceeded');
      return Response.json({ id: 'email-id' });
    }
    assert.equal(
      headers.Authorization,
      `Bearer ${env.RESEND_CONTACTS_API_KEY}`,
    );
    if (options.syncFails) return responseError(options.syncFails);
    const path = decodeURIComponent(url.pathname);
    if (path.startsWith('/suppressions/'))
      return options.suppression
        ? Response.json({ id: 'suppression-id' })
        : responseError(404);
    if (path === '/contacts/lucia@example.test')
      return contact ? Response.json(contact) : responseError(404);
    if (path === '/contacts') {
      const data = JSON.parse(body);
      assert.deepEqual(data, {
        email: 'lucia@example.test',
        first_name: payload.name,
        segments: [{ id: options.segment }],
        topics: [{ id: options.topic, subscription: 'opt_in' }],
      });
      return Response.json({ id: 'new-contact' }, { status: 201 });
    }
    if (path === '/contacts/existing' && method === 'PATCH') {
      assert.deepEqual(JSON.parse(body), { first_name: payload.name });
      contact = { ...contact, ...JSON.parse(body) };
    } else if (path === '/contacts/existing/topics' && method === 'GET') {
      return Response.json({ data: topics, has_more: false });
    } else if (path === '/contacts/existing/topics') {
      assert.deepEqual(JSON.parse(body), [
        { id: options.topic, subscription: 'opt_in' },
      ]);
      topics.push(...JSON.parse(body));
    } else if (path === '/contacts/existing/segments') {
      return Response.json({ data: segments, has_more: false });
    } else if (
      path === `/contacts/existing/segments/${options.segment}` &&
      method === 'POST'
    ) {
      segments.push({ id: options.segment });
    } else assert.fail(`Llamada inesperada: ${method} ${path}`);
    return Response.json({});
  };

  const headers = {
    Origin: origin,
    'Content-Type': 'application/json',
    'CF-Connecting-IP': '192.0.2.1',
  };
  const request = (
    data = payload,
    headerOverrides = {},
    path = websiteForms[form].endpoint,
    method = 'POST',
  ) =>
    new Request(origin + path, {
      method,
      headers: { ...headers, ...headerOverrides },
      body: method === 'POST' ? JSON.stringify(data) : undefined,
    });
  const run = (req = request(), overrides = {}) =>
    websiteForm(req, { ...env, ...overrides }, form, send);
  const stored = () => rows.find(([id]) => id === payload.submissionId);
  return {
    calls,
    payload,
    rows,
    stored,
    run,
    request,
    segments,
    topics,
    contact: () => contact,
  };
}

for (const [form, fields, segment, topic, value] of [
  ['empresas', {}, 'companies', 'partnerships', 'institutional'],
  [
    'empresas',
    { inquiryType: 'commercial' },
    'companies',
    'solutions',
    'commercial',
  ],
  ['academy', {}, 'academy', 'software', 'Software with AI'],
  [
    'academy',
    { line: 'ai-engineering' },
    'academy',
    'engineering',
    'AI Engineering',
  ],
  ['events', {}, 'events', 'meetups', undefined],
]) {
  test(`${form}: Sheets RAW, columnas, consentimiento, Topic ${topic} y correo`, async () => {
    const f = fixture(form, { fields, segment, topic, reorder: true });
    const response = await f.run();
    assert.deepEqual(await response.json(), {
      status: 'stored',
      requestId: f.payload.submissionId,
    });
    const row = f.stored();
    assert.equal(new Date(row[1]).toISOString(), row[1]);
    const evidence = JSON.parse(row[schemas[form].length - 1]);
    assert.equal(evidence.fecha, row[1]);
    assert.equal(evidence.marketing, true);
    assert.equal(evidence.version, 'fixture-v1');
    assert.ok(evidence.finalidad);
    assert.equal(row[2], f.payload.name);
    if (form === 'empresas')
      assert.deepEqual(row.slice(3, 9), [
        '=fixture()',
        'lucia@example.test',
        value,
        f.payload.message,
        'Nuevo',
        '',
      ]);
    else
      assert.deepEqual(
        row.slice(3, schemas[form].length - 1),
        value ? ['lucia@example.test', value] : ['lucia@example.test'],
      );
    assert.deepEqual(row.slice(schemas[form].length, -1), [
      'new-contact',
      'subscribed',
      'accepted',
      'email-id',
      '',
      '',
    ]);
    assert.deepEqual(f.rows[2], ['historical']);
    assert.equal(
      f.calls.filter(([host]) => host === 'oauth2.googleapis.com').length,
      1,
    );
    const append = f.calls.findIndex(([, path]) => path.endsWith(':append'));
    assert.ok(
      append < f.calls.findIndex(([host]) => host === 'api.resend.com'),
    );
  });
}

test('Empresas guarda y confirma sin autorización de marketing; el reintento no repite efectos', async () => {
  const f = fixture('empresas', { fields: { consent: false } });
  assert.equal((await (await f.run()).json()).status, 'stored');
  assert.deepEqual(await (await f.run()).json(), {
    status: 'stored',
    requestId: f.payload.submissionId,
  });
  assert.equal(f.stored()[12], 'accepted');
  assert.equal(f.rows.length, 3);
  assert.deepEqual(
    f.calls
      .filter(([host]) => host === 'api.resend.com')
      .map(([, path]) => path),
    ['/emails'],
  );
  assert.equal(
    (await f.run(f.request({ ...f.payload, consent: true }))).status,
    409,
  );
  assert.equal(JSON.parse(f.stored()[9]).marketing, false);
});

test('contacto existente conserva nombre, Topics y segmentos; se completa un nombre ausente', async () => {
  for (const first_name of ['Nombre previo', null]) {
    const f = fixture('academy', {
      contact: { id: 'existing', unsubscribed: false, first_name },
      segment: 'academy',
      topic: 'software',
      segments: [{ id: 'other-segment' }],
      topics: [{ id: 'other-topic', subscription: 'opt_in' }],
    });
    assert.equal((await (await f.run()).json()).status, 'stored');
    assert.equal(f.contact().first_name, first_name ?? f.payload.name);
    assert.deepEqual(f.topics, [
      { id: 'other-topic', subscription: 'opt_in' },
      { id: 'software', subscription: 'opt_in' },
    ]);
    assert.deepEqual(f.segments, [{ id: 'other-segment' }, { id: 'academy' }]);
  }
});

test('desuscripción global, por Topic y supresión impiden reactivación y correo de eventos', async () => {
  for (const options of [
    { contact: { id: 'existing', unsubscribed: true } },
    {
      contact: { id: 'existing', unsubscribed: false },
      topic: 'meetups',
      topics: [{ id: 'meetups', subscription: 'opt_out' }],
    },
    { suppression: true },
  ]) {
    const f = fixture('events', options);
    const response = await (await f.run()).json();
    assert.deepEqual(response, {
      status: 'stored',
      requestId: f.payload.submissionId,
    });
    assert.equal(
      f.stored()[6],
      options.suppression ? 'suppressed' : 'opted_out',
    );
    assert.equal(f.stored()[7], 'not_sent');
    assert.ok(
      f.calls
        .filter(([host]) => host === 'api.resend.com')
        .every(([, , method]) => method === 'GET'),
    );
  }
});

test('valida origen, cuerpo, consentimiento, disponibilidad y configuración en las tres rutas', async () => {
  for (const form of Object.keys(websiteForms)) {
    const f = fixture(form);
    for (const [request, status] of [
      [f.request(f.payload, { Origin: 'https://other.example.test' }), 403],
      [f.request(f.payload, { 'Content-Type': 'text/plain' }), 415],
      [f.request({ ...f.payload, name: 'á'.repeat(33_000) }), 413],
      [f.request({ ...f.payload, name: ' ' }), 422],
      [f.request({ ...f.payload, email: 'invalid\n@example.test' }), 422],
      [f.request({ ...f.payload, policyVersion: 'obsolete' }), 422],
      [f.request({ ...f.payload, turnstileToken: '' }), 403],
      [f.request({ ...f.payload, consent: 'true' }), 422],
      [f.request({ ...f.payload, role: 'unexpected' }), 422],
      [f.request({ ...f.payload, submissionId: 'invalid' }), 422],
    ])
      assert.equal((await f.run(request)).status, status);
    if (form !== 'empresas')
      assert.equal(
        (await f.run(f.request({ ...f.payload, consent: false }))).status,
        422,
      );
    if (form === 'academy')
      assert.equal(
        (await f.run(f.request({ ...f.payload, line: 'other' }))).status,
        422,
      );
    if (form === 'empresas')
      assert.equal(
        (await f.run(f.request({ ...f.payload, inquiryType: 'sponsor' })))
          .status,
        422,
      );
    assert.equal(
      (await f.run(undefined, { FORMS_EMAIL_LIMIT: undefined })).status,
      503,
    );
    assert.equal(
      (
        await f.run(undefined, {
          TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
        })
      ).status,
      503,
    );
    const availability = `${websiteForms[form].endpoint}/availability`;
    assert.deepEqual(
      await (await f.run(f.request(undefined, {}, availability, 'GET'))).json(),
      {
        policyVersion: 'fixture-v1',
        privacyUrl: '/privacidad/',
      },
    );
    assert.equal(f.calls.length, 0);
  }
});

test('Turnstile rechaza acción, hostname y token expirado/reutilizado; conserva los dos límites', async () => {
  for (const form of Object.keys(websiteForms)) {
    for (const verification of [
      { action: 'other_action' },
      { hostname: 'other.example.test' },
      { success: false, 'error-codes': ['timeout-or-duplicate'] },
      { metadata: { result_with_testing_key: true } },
    ]) {
      const f = fixture(form, { verification });
      assert.equal((await f.run()).status, 403);
      assert.equal(f.calls.length, 1);
    }
    const f = fixture(form);
    const refuse = { limit: async () => ({ success: false }) };
    assert.equal(
      (await f.run(undefined, { FORMS_IP_LIMIT: refuse })).status,
      429,
    );
    assert.equal(f.calls.length, 0);
    const limited = await f.run(undefined, { FORMS_EMAIL_LIMIT: refuse });
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('Retry-After'), '60');
    assert.equal(f.calls.length, 1);
  }
});

test('OAuth, encabezados y errores de append impiden confirmar o llamar Resend', async () => {
  for (const options of [
    { oauthFails: true },
    { appendFails: 503 },
    { appendFails: 429 },
    { badHeaders: true },
  ]) {
    const f = fixture('events', options);
    if (options.badHeaders) f.rows[0][0] = 'Identificador inesperado';
    assert.equal((await f.run()).status, 503);
    assert.ok(f.calls.every(([host]) => host !== 'api.resend.com'));
  }
});

test('las redirecciones de proveedores no se siguen ni se consideran exitosas', async () => {
  for (const host of [
    'challenges.cloudflare.com',
    'oauth2.googleapis.com',
    'sheets.googleapis.com',
    'api.resend.com',
  ]) {
    const f = fixture('events', { redirectHost: host });
    const response = await f.run();
    if (host === 'api.resend.com') {
      const result = await response.json();
      assert.equal(result.status, 'stored');
      assert.equal(f.stored()[6], 'sync_error');
    } else {
      assert.equal(response.status, 503);
    }
    assert.ok(f.calls.some(([called]) => called === host));
    assert.ok(f.calls.every(([called]) => called !== 'redirect.example.test'));
  }
});

test('Sheets vuelve a autenticar ante 401 y conserva el UUID si un append queda sin confirmar', async () => {
  const refresh = fixture('empresas', {
    fields: { consent: false },
    sheetsUnauthorized: true,
  });
  assert.equal((await (await refresh.run()).json()).status, 'stored');
  assert.equal(refresh.stored()[12], 'accepted');
  assert.equal(
    refresh.calls.filter(([host]) => host === 'oauth2.googleapis.com').length,
    2,
  );
  const ambiguous = fixture('events', { appendAmbiguous: true });
  assert.equal((await ambiguous.run()).status, 503);
  const result = await (await ambiguous.run()).json();
  assert.equal(result.status, 'stored');
  assert.equal(ambiguous.stored()[6], 'pending');
  assert.equal(ambiguous.stored()[7], 'pending');
  assert.equal(ambiguous.rows.length, 3);
  assert.ok(ambiguous.calls.every(([host]) => host !== 'api.resend.com'));
});

test('Resend reintenta un límite corto con el mismo correo e idempotencia; respeta esperas mayores', async () => {
  const config = {
    contactsKey: 'contacts',
    emailKey: 'email',
    from: 'AI PlayGrounds <sender@example.test>',
    replyTo: 'reply@example.test',
  };
  for (const retryAfter of ['0.001', '20']) {
    const attempts = [];
    const provider = resend(config, async (_, init) => {
      attempts.push(init);
      if (attempts.length === 1)
        return Response.json(
          { name: 'rate_limit_exceeded' },
          { status: 429, headers: { 'Retry-After': retryAfter } },
        );
      return Response.json({ id: 'message-id' });
    });
    const send = () =>
      provider.confirm('user@example.test', 'events/uuid', {
        subject: 'Fixture',
        text: 'Fixture',
        html: '<p>Fixture</p>',
      });
    if (retryAfter === '20') {
      await assert.rejects(send, /resend_http_429/);
      assert.equal(attempts.length, 1);
    } else {
      assert.equal(await send(), 'message-id');
      assert.equal(attempts.length, 2);
      assert.deepEqual(attempts[0].headers, attempts[1].headers);
      assert.equal(attempts[0].body, attempts[1].body);
    }
  }
});

test('fallos de Resend y de actualización posterior mantienen la fila y distinguen éxito parcial', async () => {
  const sync = fixture('events', { syncFails: 429 });
  const syncResult = await (await sync.run()).json();
  assert.equal(syncResult.status, 'stored');
  assert.equal(sync.stored()[6], 'sync_error');
  assert.equal(sync.stored()[7], 'not_sent');
  assert.equal(sync.stored()[9], 'resend_http_429');

  const email = fixture('academy', {
    segment: 'academy',
    topic: 'software',
    emailFails: true,
  });
  const emailResult = await (await email.run()).json();
  assert.equal(emailResult.status, 'stored');
  assert.equal(email.stored()[8], 'send_error');
  assert.equal(email.stored()[11], 'daily_quota_exceeded');

  for (const options of [{ updateFails: true }, { disappear: true }]) {
    const update = fixture('empresas', {
      ...options,
      fields: { consent: false },
    });
    const result = await (await update.run()).json();
    assert.equal(result.status, 'stored');
    assert.deepEqual(result, {
      status: 'stored',
      requestId: update.payload.submissionId,
    });
    if (options.disappear)
      assert.ok(update.calls.every(([, , method]) => method !== 'PUT'));
  }
});
