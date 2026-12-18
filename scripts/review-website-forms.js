/* global document, window, Event, innerWidth, getComputedStyle */
// Build the enabled fixture (never provide credentials):
// PUBLIC_FORMS_EMPRESAS_ENABLED=true PUBLIC_FORMS_ACADEMY_ENABLED=true \
// PUBLIC_FORMS_EVENTS_ENABLED=true PUBLIC_FORMS_POLICY_VERSION=fixture \
// PUBLIC_FORMS_PRIVACY_URL=/privacidad/ PUBLIC_TURNSTILE_SITE_KEY=fixture \
// npm run build -- --outDir .astro/forms-fixture
// python3 -m http.server 4381 --bind 127.0.0.1 --directory .astro/forms-fixture
// npm run dev (for the disabled forms and Motion catalog on :4321)
// playwright-cli -s=forms open --browser=chromium http://localhost:4321/design-system/#motion
// playwright-cli -s=forms run-code "$(node --input-type=module -e \
//   "import review from './scripts/review-website-forms.js'; console.log(review.toString())")"
export default async function reviewWebsiteForms(page) {
  const fixture = 'http://127.0.0.1:4381';
  const catalog = 'http://localhost:4321';
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const forms = [
    {
      path: '/empresas/',
      action: 'organization_contact',
      id: '#organization-contact',
      section: '#EM6',
      endpoint: 'contact',
    },
    {
      path: '/formacion/',
      action: 'academy_waitlist',
      id: '#academy-form',
      section: '#F7',
      endpoint: 'academy-waitlist',
    },
    {
      path: '/comunidad/',
      action: 'events_subscription',
      id: '#C5 form',
      section: '#C5',
      endpoint: 'events-subscription',
    },
  ];
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let available = true;
  const sent = [];
  let release;
  let noteContactStarted;
  const contactStarted = new Promise((resolve) => {
    noteContactStarted = resolve;
  });
  let firstContact = true;
  await page.route('**/api/*/availability', (route) =>
    route.fulfill(
      available
        ? { json: { policyVersion: 'fixture', privacyUrl: '/privacidad/' } }
        : { status: 503, json: { error: 'unavailable' } },
    ),
  );
  await page.route('https://challenges.cloudflare.com/turnstile/**', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `let options; let count = 0; window.turnstile = {
      render(host, config) {
        options = config;
        host.dataset.fixtureAction = config.action;
        host.dataset.fixtureSize = config.size;
        const challenge = document.createElement('div');
        challenge.textContent = 'Verificación simulada';
        challenge.style.cssText = (config.size === 'compact'
          ? 'width:150px;min-height:140px;'
          : 'width:100%;min-width:300px;min-height:65px;')
          + 'padding:12px;background:#f7f7f7;border:1px solid #999';
        host.append(challenge);
        queueMicrotask(() => config.callback('fixture-token-' + ++count));
        return 'fixture-widget';
      },
      reset() { options.callback('fixture-token-' + ++count); },
      remove() { document.querySelector('[data-fixture-action]').replaceChildren(); }
    }; window.expireFixture = () => options['expired-callback']();`,
    }),
  );
  await page.route(
    /\/api\/(contact|academy-waitlist|events-subscription)$/,
    async (route) => {
      const endpoint = route.request().url().split('/').at(-1);
      const payload = route.request().postDataJSON();
      sent.push({ endpoint, payload });
      if (endpoint === 'contact' && firstContact) {
        firstContact = false;
        await new Promise((resolve) => {
          release = resolve;
          noteContactStarted();
        });
        return route.fulfill({
          status: 503,
          json: { error: 'save_unconfirmed' },
        });
      }
      return route.fulfill({
        json: {
          status: 'stored',
          requestId: payload.submissionId,
        },
      });
    },
  );

  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, height] of [
    [1440, 900],
    [768, 950],
    [390, 844],
    [320, 780],
  ]) {
    await page.setViewportSize({ width, height });
    for (const form of forms) {
      await page.goto(fixture + form.path);
      const el = page.locator(form.id);
      await page.locator(`${form.id}[data-state=initial]`).waitFor();
      check(
        await el
          .getByRole('button', { name: /Enviar|Avisarme|Suscribirme/ })
          .isDisabled(),
        'Botón cerrado sin token',
      );
      await el.locator('[name=name]').focus();
      await el.locator(`[data-fixture-action=${form.action}]`).waitFor();
      check(
        await el
          .locator('[data-turnstile]')
          .evaluate(
            (host) =>
              host.dataset.fixtureSize ===
              (host.clientWidth < 300 ? 'compact' : 'flexible'),
          ),
        'Turnstile cabe dentro de la tarjeta',
      );
      const dimensions = await page.evaluate(async () => {
        await document.fonts.ready;
        return {
          overflow: document.documentElement.scrollWidth - innerWidth,
          scroll: getComputedStyle(document.documentElement).scrollBehavior,
        };
      });
      check(
        dimensions.overflow === 0 && dimensions.scroll === 'auto',
        `Responsive y movimiento reducido: ${form.path} ${width}`,
      );
      check(
        (await el
          .getByRole('link', { name: /política de privacidad/i })
          .getAttribute('href')) === '/privacidad/',
        'Enlace de privacidad',
      );
      await page.locator(form.section).screenshot({
        path: `/tmp/opencode/website-forms-${form.endpoint}-${width}.png`,
      });
      if (width === 320 && form.endpoint === 'events-subscription') {
        await page.setViewportSize({ width: 1440, height: 900 });
        await el.locator('[data-fixture-size=flexible]').waitFor();
        await page.setViewportSize({ width, height });
        await el.locator('[data-fixture-size=compact]').waitFor();
      }
    }
  }

  for (const form of forms) {
    await page.goto(fixture + form.path);
    const el = page.locator(form.id);
    const submit = el.locator('button[type=submit]');
    const name = el.locator('[name=name]');
    const contact = form.endpoint === 'contact';
    const academy = form.endpoint === 'academy-waitlist';
    await page.locator(`${form.id}[data-state=initial]`).waitFor();
    if (contact) {
      await page.locator('a[data-cta="propose_alliance"]').click();
      check(
        (await el.locator('[name=inquiryType]').inputValue()) ===
          'institutional',
        'Preselección desde el CTA',
      );
      check(
        !(await el.getByRole('checkbox').isChecked()),
        'Consentimiento voluntario sin marcar',
      );
    }
    await name.focus();
    await submit.click();
    check(
      (await name.getAttribute('aria-invalid')) === 'true',
      'Error de nombre accesible',
    );
    check(
      await name.evaluate((node) => document.activeElement === node),
      'Foco en el primer error',
    );
    await name.fill('Persona de prueba');
    await el.locator('[name=email]').fill('persona@example.test');
    if (contact) {
      await el.locator('[name=organization]').fill('Organización de prueba');
      await el.locator('[name=message]').fill('Mensaje de prueba');
      await page.evaluate(() => window.expireFixture());
    }
    if (academy) {
      await submit.click();
      check(
        !(await el
          .locator('input[name=line]')
          .first()
          .evaluate((node) => node.validity.valid)),
        'La línea es obligatoria',
      );
      await el.locator('[name=line][value=ai-engineering]').check();
    }
    await submit.click();
    if (contact) {
      await page.locator(`${form.id}[data-state=sending]`).waitFor();
      check(
        await submit.isDisabled(),
        'Envío bloqueado mientras está en curso',
      );
      await el.evaluate((node) =>
        node.dispatchEvent(new Event('submit', { cancelable: true })),
      );
      await contactStarted;
      check(sent.length === 1 && release, 'Solo un envío en curso');
      release();
      await page.locator(`${form.id}[data-state=error]`).waitFor();
      check(
        (await name.inputValue()) === 'Persona de prueba',
        'Conserva valores al fallar',
      );
      await submit.click();
    }
    await page.locator(`${form.id}[data-state=success]`).waitFor();
    check(await submit.isDisabled(), 'No repite un registro confirmado');
  }
  check(sent.length === 4, 'Tres formularios, un solo reintento');
  check(
    sent[0].payload.submissionId === sent[1].payload.submissionId,
    'UUID estable al reintentar',
  );
  check(
    sent[0].payload.turnstileToken !== sent[1].payload.turnstileToken,
    'Token nuevo al reintentar',
  );
  check(
    sent[1].payload.consent === false &&
      sent[2].payload.consent === true &&
      sent[3].payload.consent === true,
    'Consentimiento por formulario',
  );

  available = false;
  await page.goto(fixture + '/comunidad/');
  await page
    .getByText('El formulario no está disponible en este momento.')
    .waitFor();
  check(
    await page.locator('#C5 button[type=submit]').isDisabled(),
    'Worker sin configuración',
  );
  check(
    (await page.locator('script[src*="challenges.cloudflare.com"]').count()) ===
      0,
    'Sin verificación si no está disponible',
  );
  available = true;
  await page.route('https://challenges.cloudflare.com/turnstile/**', (route) =>
    route.abort(),
  );
  await page.goto(fixture + '/comunidad/');
  await page.locator('#C5 form[data-state=initial]').waitFor();
  await page.locator('#C5 [name=name]').focus();
  await page.getByText(/No pudimos completar la verificación/).waitFor();
  check(
    await page.locator('#C5 button[type=submit]').isDisabled(),
    'Turnstile caído falla cerrado',
  );

  const plain = await page
    .context()
    .browser()
    .newContext({ javaScriptEnabled: false });
  const noJS = await plain.newPage();
  await noJS.goto(fixture + '/formacion/');
  check(
    await noJS.locator('#academy-form button').isDisabled(),
    'Sin envío nativo sin JavaScript',
  );
  await plain.close();

  for (const [width, height] of [
    [1440, 900],
    [768, 950],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(catalog + '/design-system/#motion');
    await page.locator('#motion').waitFor();
    check(
      (await page.locator('form[data-website-form][data-sitekey]').count()) ===
        0,
      'Sin endpoints habilitados en catálogo',
    );
    check(
      (await page.locator('[data-sequence-mode="events-partial"]').count()) > 0,
      'El catálogo incluye el éxito parcial',
    );
    await page.goto(catalog + '/comunidad/');
    await page.locator('#C5').screenshot({
      path: `/tmp/opencode/website-forms-disabled-community-${width}.png`,
    });
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(catalog + '/comunidad/');
  await page
    .locator('#C5 [data-scene="convergence"]')
    .evaluate((node) =>
      node.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
  await page.waitForFunction(() =>
    document
      .querySelector('#C5 [data-scene-row]')
      .getAnimations()
      .some((animation) => animation.constructor === window.Animation),
  );
  await page
    .locator('#C5 [data-scene="convergence"]')
    .dispatchEvent('pointerdown');
  check(
    await page
      .locator('#C5 [data-scene-row]')
      .evaluateAll((rows) =>
        rows.every(
          (row) =>
            !row
              .getAnimations()
              .some(
                (animation) => animation.constructor === window.Animation,
              ) &&
            (row.matches(':disabled') ||
              Number(getComputedStyle(row).opacity) === 1),
        ),
      ),
    'La escena se asienta tras interacción',
  );
  check(errors.length === 0, errors.join('\n'));
  return 'Formularios, estados, teclado, responsive, movimiento reducido y catálogo verificados con mocks.';
}
