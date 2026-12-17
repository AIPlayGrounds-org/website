/* global window, document, Event, localStorage, sessionStorage, performance */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Evaluated by playwright-cli run-code.
async function verifyAnalytics(page) {
  const origin = 'https://aiplaygrounds.org';
  const preview = 'https://analytics-preview.example.test';
  const local = 'http://127.0.0.1:4397';
  const trackers = [];
  let responseMode = 'mismatch';
  let posts = 0;
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const context = page.context();
  const cspViolations = [];
  await context.exposeBinding('recordCspDirective', (_source, directive) => {
    cspViolations.push(directive);
  });
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      window.recordCspDirective(event.effectiveDirective);
    });
  });
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (
      [
        'www.googletagmanager.com',
        'www.clarity.ms',
        'static.cloudflareinsights.com',
      ].includes(url.hostname)
    ) {
      trackers.push(url.hostname);
      return route.fulfill({
        contentType: 'text/javascript',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body:
          url.hostname === 'www.clarity.ms'
            ? `window.initialClarity = window.clarity.q.slice();
               window.clarity = (...args) => window.initialClarity.push(args);
               document.cookie = '_clck=fixture; Path=/; Secure';
               sessionStorage.setItem('_cltk', 'fixture');`
            : url.hostname === 'www.googletagmanager.com'
              ? `document.cookie = '_ga=fixture; Path=/; Secure';`
              : `window.mockBeacon = JSON.parse(document.querySelector('[data-cf-beacon]').dataset.cfBeacon);`,
      });
    }
    if (url.hostname === 'challenges.cloudflare.com')
      return route.fulfill({
        contentType: 'text/javascript',
        body: `window.turnstile = {
          render(_host, options) { window.issueToken = () => options.callback('fixture-only'); window.issueToken(); return 'widget'; },
          remove() {}, reset() { window.issueToken(); },
        };`,
      });
    if (![origin, preview].includes(url.origin)) return route.abort();
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname.endsWith('/availability'))
        return route.fulfill({
          json: { policyVersion: '1.0', privacyUrl: '/privacidad/' },
        });
      posts++;
      const submitted = route.request().postDataJSON();
      return route.fulfill({
        json: {
          status: 'stored',
          requestId:
            responseMode === 'mismatch'
              ? 'wrong-request'
              : submitted.submissionId,
          recorded: false,
          subscription: 'pending',
          email: 'send_error',
        },
      });
    }
    const response = await context.request.get(`${local}${url.pathname}`);
    return route.fulfill({
      response,
      headers: { ...response.headers(), 'cache-control': 'no-store' },
    });
  });

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const banner = page.locator('#cc-main .cm');
  const modal = page.locator('#cc-main .pm');
  const launcher = page.locator('[data-cookie-launcher] button');
  const footerControl = page.locator(
    'footer [data-cookie-action="preferences"]',
  );
  const accept = (surface) =>
    surface.getByRole('button', { name: 'Aceptar todo' });
  const reject = (surface) =>
    surface.getByRole('button', { name: 'Rechazar todo' });
  const ready = () => footerControl.waitFor();
  const ga = () =>
    page.evaluate(
      () => window.dataLayer?.map((entry) => Array.from(entry)) ?? [],
    );
  const getEvents = async (name) =>
    (await ga()).filter(
      ([command, event]) => command === 'event' && event === name,
    );
  const tap = (selector) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => {
        const prevent = (event) => event.preventDefault();
        element.addEventListener('click', prevent, { once: true });
        element.click();
      });

  let navigations = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations++;
  });
  const initialResponse = await page.goto(origin);
  const originalDocument = await page.evaluate(() => performance.timeOrigin);
  await banner.getByRole('button', { name: 'Aceptar todo' }).waitFor();
  check(!(await launcher.isVisible()), 'Launcher hidden before a decision');
  await tap('[data-cta="home_community"]');
  check(
    !trackers.length && !(await ga()).length,
    'No pre-consent requests or GA queue',
  );
  const before = await page.evaluate(() => [
    localStorage.length,
    sessionStorage.length,
  ]);
  check(
    before.every((count) => count === 0) && !(await context.cookies()).length,
    'No pre-consent storage',
  );
  await page.evaluate(() => window.scrollTo(0, 300));
  const initialScroll = await page.evaluate(() => window.scrollY);
  await reject(banner).click();
  await launcher.waitFor();
  await page.waitForTimeout(350);
  check(
    navigations === 1 &&
      (await page.evaluate(() => performance.timeOrigin)) === originalDocument,
    'First rejection keeps the same document',
  );
  check(
    (await page.evaluate(() => window.scrollY)) === initialScroll,
    'First rejection preserves scroll',
  );
  await launcher.focus();
  await page.keyboard.press('Enter');
  await modal.getByRole('button', { name: 'Guardar preferencias' }).waitFor();
  check(!(await launcher.isVisible()), 'Launcher hidden during preferences');
  await modal.getByRole('button', { name: 'Analítica', exact: true }).click();
  await modal
    .locator('summary')
    .filter({ hasText: 'Microsoft Clarity' })
    .click();
  await modal.getByText('_cltk', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await launcher.waitFor();
  check(
    await launcher.evaluate((control) => document.activeElement === control),
    'Focus returns to floating launcher',
  );
  await launcher.click();
  await modal.getByRole('button', { name: 'Guardar preferencias' }).click();
  await page.waitForTimeout(350);
  check(
    navigations === 1 &&
      (await page.evaluate(() => performance.timeOrigin)) === originalDocument,
    'Opening, closing and saving unchanged preferences keep the same document',
  );
  await page.reload();
  await ready();
  await launcher.waitFor();
  check(!trackers.length && !(await banner.isVisible()), 'Rejection persists');
  const preference = (await context.cookies(origin)).find(
    ({ name }) => name === '__Host-aipg_consent',
  );
  check(
    preference?.secure &&
      preference.sameSite === 'Lax' &&
      preference.path === '/' &&
      Math.abs(preference.expires - Date.now() / 1000 - 180 * 86400) < 120,
    'Secure first-party preference lasts 180 days',
  );

  await footerControl.click();
  await modal.getByRole('button', { name: 'Guardar preferencias' }).waitFor();
  await page.keyboard.press('Escape');
  check(
    await footerControl.evaluate(
      (control) => document.activeElement === control,
    ),
    'Focus returns to footer',
  );
  await footerControl.click();
  const documentBeforeAccept = await page.evaluate(
    () => performance.timeOrigin,
  );
  const scrollBeforeAccept = await page.evaluate(() => window.scrollY);
  await accept(modal).click();
  await launcher.waitFor();
  await page.waitForTimeout(350);
  check(
    (await page.evaluate(() => performance.timeOrigin)) ===
      documentBeforeAccept,
    'Granting consent after rejection keeps the same document',
  );
  check(
    (await page.evaluate(() => window.scrollY)) === scrollBeforeAccept,
    'Granting consent preserves scroll',
  );
  await page.waitForFunction(() => window.initialClarity && window.mockBeacon);
  check(trackers.length === 3, 'All three providers start exactly once');
  check(
    await page.evaluate(
      () =>
        window.initialClarity[0][0] === 'consentv2' &&
        window.initialClarity[0][1].ad_Storage === 'denied' &&
        window.initialClarity[0][1].analytics_Storage === 'granted',
    ),
    'Clarity consent v2',
  );
  const commands = await ga();
  check(
    commands[0][2].analytics_storage === 'denied' &&
      commands[1][2].analytics_storage === 'granted' &&
      ['ad_storage', 'ad_user_data', 'ad_personalization'].every(
        (key) => commands[1][2][key] === 'denied',
      ),
    'Basic consent signals',
  );
  check((await getEvents('page_view')).length === 1, 'One manual page view');
  check(!(await getEvents('cta_click')).length, 'No replay of pre-consent CTA');

  await tap('[data-cta="home_community"]');
  check((await getEvents('cta_click')).length === 1, 'Delegated CTA once');
  trackers.length = 0;
  await page.goto(`${origin}/?private=private@example.test#private-token`);
  await page.waitForFunction(() => window.mockBeacon);
  check(
    trackers.length === 2 && !trackers.includes('www.clarity.ms'),
    'Consent persists and query disables Clarity',
  );
  check(
    !JSON.stringify(await ga()).includes('private'),
    'No raw location in GA',
  );

  const secondTab = await context.newPage();
  await secondTab.goto(origin);
  await secondTab.waitForFunction(
    () => window.initialClarity && window.mockBeacon,
  );
  await footerControl.click();
  const revoked = page.waitForEvent('load');
  const otherReload = secondTab.waitForEvent('load');
  await modal.getByRole('checkbox', { name: 'Analítica' }).uncheck();
  await modal.getByRole('button', { name: 'Guardar preferencias' }).click();
  await Promise.all([revoked, otherReload]);
  check(
    await secondTab.evaluate(() => sessionStorage.getItem('_cltk') === null),
    'Clarity session storage revoked in the active tab',
  );
  await secondTab.close();
  await ready();
  check(
    !(await context.cookies()).some(({ name }) =>
      ['_ga', '_clck'].includes(name),
    ),
    'GA and Clarity cookies revoked',
  );
  check(trackers.length === 5 && !(await ga()).length, 'No provider restarted');

  await page.goto(preview);
  await accept(banner).click();
  await launcher.waitFor();
  check(trackers.length === 5 && !(await ga()).length, 'Preview excluded');
  const catalog = await context.newPage();
  await catalog.goto(`${origin}/design-system/#cookie-consent`);
  await catalog.getByRole('button', { name: 'Mostrar banner' }).click();
  await accept(catalog.locator('#cc-main .cm')).click();
  await catalog.locator('[data-cookie-launcher] button').waitFor();
  check(
    trackers.length === 5 && !(await catalog.evaluate(() => window.dataLayer)),
    'Catalog isolated',
  );
  await catalog.close();
  const publicChoice = (await context.cookies(origin)).find(
    ({ name }) => name === '__Host-aipg_consent',
  );
  check(
    !JSON.parse(decodeURIComponent(publicChoice.value)).categories.includes(
      'analytics',
    ),
    'Demo cannot change public preferences',
  );
  for (const [path, id] of [
    ['empresas', 'empresas'],
    ['formacion', 'academy'],
    ['comunidad', 'events'],
  ]) {
    trackers.length = 0;
    posts = 0;
    responseMode = 'mismatch';
    await page.goto(`${origin}/${path}/`);
    await footerControl.click();
    await accept(modal).click();
    await page.waitForFunction(() => window.mockBeacon);
    if (id === 'empresas')
      check(!trackers.includes('www.clarity.ms'), 'No Clarity on Empresas');
    if (id === 'events') {
      await tap('a[href*="chat.whatsapp.com"]');
      await tap('a[data-event-id]');
      check(
        (await getEvents('whatsapp_click')).length === 1,
        'WhatsApp intent',
      );
      check((await getEvents('event_click')).length === 1, 'Luma intent');
      await page.locator('#event-search').fill('private@example.test');
      await page.locator('#event-search').fill('private@example.test updated');
      check(
        (await getEvents('search_use')).length === 1,
        'No search per keystroke',
      );
      const year = page.locator('select[name="year"]');
      await year.selectOption({ index: 1 });
      check((await getEvents('filter_use')).length === 1, 'One filter event');
    }
    const form = page.locator('form[data-website-form]');
    check(
      (await form.getAttribute('data-clarity-mask')) === 'true',
      'Form wrapper masked',
    );
    await form.locator('[name="name"]').fill('Private Fixture');
    const submit = form.locator('button[type="submit"]');
    await page.waitForFunction(() => window.issueToken);
    await submit.click();
    check(
      !(await getEvents('generate_lead')).length && posts === 0,
      'Invalid form does not convert',
    );
    check((await getEvents('form_error')).length === 1, 'Validation error');
    await form.locator('[name="email"]').fill('private@example.test');
    if (id === 'empresas') {
      await form.locator('[name="inquiryType"]').selectOption('commercial');
      await form.locator('[name="organization"]').fill('Private Organization');
      await form.locator('[name="message"]').fill('Private message');
    }
    if (id === 'academy')
      await form.locator('[value="ai-engineering"]').check();
    await submit.click();
    await page.waitForFunction(
      () =>
        document.querySelector('form[data-website-form]').dataset.state ===
        'error',
    );
    check(
      !(await getEvents('generate_lead')).length && posts === 1,
      'Mismatched ID does not convert',
    );
    responseMode = 'stored';
    await page.evaluate(() => window.issueToken());
    await submit.click();
    await page.waitForFunction(
      () =>
        document.querySelector('form[data-website-form]').dataset.state ===
        'partial',
    );
    await form.evaluate((element) =>
      element.dispatchEvent(new Event('submit', { cancelable: true })),
    );
    const leads = await getEvents('generate_lead');
    check(
      leads.length === 1 && leads[0][2].form_id === id && posts === 2,
      `One lead after confirmed storage and partial follow-up: ${id}`,
    );
    check((await getEvents('form_start')).length === 1, 'One form start');
    check(
      !/private|fixture-only|submissionId|chat\.whatsapp\.com/.test(
        JSON.stringify(await ga()),
      ),
      'No visitor fields, tokens or destinations sent',
    );
  }
  const firstAccept = await context.newPage();
  await context.clearCookies();
  let firstAcceptNavigations = 0;
  firstAccept.on('framenavigated', (frame) => {
    if (frame === firstAccept.mainFrame()) firstAcceptNavigations++;
  });
  await firstAccept.goto(origin);
  const initialDocument = await firstAccept.evaluate(
    () => performance.timeOrigin,
  );
  await accept(firstAccept.locator('#cc-main .cm')).click();
  await firstAccept.waitForTimeout(350);
  check(
    firstAcceptNavigations === 1 &&
      (await firstAccept.evaluate(() => performance.timeOrigin)) ===
        initialDocument,
    'First acceptance keeps the same document',
  );
  await firstAccept.close();
  await context.clearCookies();
  if (initialResponse.headers()['content-security-policy-report-only']) {
    check(
      cspViolations.length === 0,
      'Unexpected CSP directives: ' + [...new Set(cspViolations)].join(', '),
    );
  }
  return 'Mocked provider requests, consent, privacy, exclusions and forms passed';
}
