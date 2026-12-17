/* global window, document, Element, MutationObserver, performance */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Evaluated by playwright-cli run-code.
async function verifyCookieBanner(page) {
  const context = page.context();
  const site = 'https://aiplaygrounds.org';
  const local = 'http://127.0.0.1:4402';
  const requests = [];
  let blockOpening = false;
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (/googletagmanager|clarity\.ms|cloudflareinsights/.test(url.hostname)) {
      requests.push(url.hostname);
      return route.fulfill({
        contentType: 'text/javascript',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: '',
      });
    }
    if (url.origin !== site) return route.abort();
    if (blockOpening && url.pathname.includes('/SceneMotion.astro')) {
      return route.abort();
    }
    const response = await context.request.get(local + url.pathname);
    return route.fulfill({
      response,
      headers: { ...response.headers(), 'cache-control': 'no-store' },
    });
  });
  await context.addInitScript(() => {
    const evidence = { start: null, duration: 0, settled: null, banner: null };
    window.bannerEvidence = evidence;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      if (this.closest('[data-scene="kinetic"],[data-scene="geo"]')) {
        if (window.location.search === '?slow-opening')
          window.requestAnimationFrame(() => {
            animation.playbackRate = 0.25;
          });
        evidence.start ??= performance.now();
        evidence.duration = Math.max(
          evidence.duration,
          Number(animation.effect.getComputedTiming().endTime),
        );
      }
      return animation;
    };
    document.addEventListener(
      'motion:opening-settled',
      () => {
        evidence.settled ??= performance.now();
      },
      { capture: true },
    );
    new MutationObserver(() => {
      if (document.documentElement.classList.contains('show--consent')) {
        evidence.banner ??= performance.now();
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });
  });

  const region = page.getByRole('region', { name: 'Cookies y privacidad' });
  const accept = region.getByRole('button', { name: 'Aceptar todo' });
  const reject = region.getByRole('button', { name: 'Rechazar todo' });
  const footer = page.locator('footer [data-cookie-action="preferences"]');
  const modal = page.getByRole('dialog', { name: 'Preferencias de cookies' });
  const getEvidence = () => page.evaluate(() => window.bannerEvidence);
  const firstVisit = async (path) => {
    await page.goto('about:blank');
    await context.clearCookies();
    await page.goto(site + path, { waitUntil: 'domcontentloaded' });
  };
  const observations = [];
  for (const [path, width, height] of [
    ['/', 1440, 900],
    ['/empresas/', 768, 1024],
    ['/formacion/', 390, 844],
    ['/ai-labs/', 1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await firstVisit(path);
    await page.waitForFunction(() => window.bannerEvidence.start !== null);
    const main = page.locator('main');
    const before = await main.boundingBox();
    assert(!(await region.isVisible()), `Early banner on ${path}`);
    await region.waitFor();
    const box = await region.boundingBox();
    const after = await main.boundingBox();
    assert(
      before.y === after.y && before.width === after.width,
      'Notice shifted main',
    );
    const result = await getEvidence();
    assert(
      result.settled !== null &&
        result.banner >= result.settled &&
        result.banner - result.settled < 125,
      `Banner lagged or preceded opening on ${path}`,
    );
    assert(
      box.width < width && box.height < height * 0.65,
      `Notice overflows on ${path}`,
    );
    const [a, r] = await Promise.all([
      accept.boundingBox(),
      reject.boundingBox(),
    ]);
    assert(
      (width <= 640 || a.y === r.y) &&
        Math.abs(a.width - r.width) < 1 &&
        a.height >= 44 &&
        a.height === r.height,
      'Accept and reject must be equal and comfortably sized',
    );
    observations.push({ path, ...result, height: Math.round(box.height) });
  }
  assert(!requests.length, 'No optional requests before consent');

  await firstVisit('/?slow-opening');
  await page.waitForFunction(() => window.bannerEvidence.start !== null);
  await page.waitForFunction(() => performance.now() >= 3200);
  assert(!(await region.isVisible()), 'Fallback interrupted a running hero');
  await region.waitFor();
  const slow = await getEvidence();
  assert(
    slow.settled !== null && slow.banner >= slow.settled,
    'Slow hero was interrupted',
  );

  blockOpening = true;
  await firstVisit('/');
  await footer.waitFor();
  const initialized = await page.evaluate(() => performance.now());
  await footer.click();
  await modal.waitFor();
  // Wait for the fallback to become due while the preferences remain open.
  await page.waitForFunction(
    (time) => performance.now() - time >= 3050,
    initialized,
  );
  assert(!(await region.isVisible()), 'Notice overlaid the preferences');
  await page.keyboard.press('Escape');
  await region.waitFor();
  const fallback = await getEvidence();
  assert(
    fallback.settled === null && fallback.banner - initialized >= 2900,
    'Fallback did not wait or depend on the opening',
  );
  assert(
    await footer.evaluate((e) => document.activeElement === e),
    'Automatic banner stole restored focus',
  );
  await reject.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert(
    !(await region.evaluate((e) => e.contains(document.activeElement))),
    'Tab trapped inside notice',
  );
  await reject.click();
  await page.reload();
  await footer.waitFor();
  assert(
    !(await region.isVisible()) && !requests.length,
    'Rejection was not respected',
  );

  await firstVisit('/');
  const failedOpeningStart = await page.evaluate(() => performance.now());
  await region.waitFor();
  const failed = await getEvidence();
  assert(
    failed.settled === null &&
      failed.banner - failedOpeningStart >= 2700 &&
      failed.banner - failedOpeningStart <= 3300,
    'Missing three-second fallback',
  );
  blockOpening = false;

  // Privacy now has a managed geo scene; a Labs detail has no opening scene.
  await firstVisit('/ai-labs/eira/');
  await region.waitFor();
  const staticPage = await getEvidence();
  assert(
    staticPage.start === null && staticPage.banner < 1000,
    'Static page waited',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await firstVisit('/');
  await region.waitFor();
  const reduced = await getEvidence();
  assert(
    reduced.start === null && reduced.banner < 1000,
    'Reduced motion waited',
  );
  const wasCovered = await footer.evaluate((control) => {
    const banner = document
      .querySelector('#cc-main .cm')
      .getBoundingClientRect();
    const before = control.getBoundingClientRect();
    window.scrollBy({ top: before.top - banner.top - 12, behavior: 'instant' });
    const rect = control.getBoundingClientRect();
    control.focus({ preventScroll: true });
    return (
      rect.top >= banner.top &&
      rect.bottom <= banner.bottom &&
      rect.left >= banner.left &&
      rect.right <= banner.right
    );
  });
  assert(wasCovered, 'Focus fixture must begin behind the notice');
  await footer.evaluate(
    () =>
      new Promise((resolve) => {
        window.requestAnimationFrame(() =>
          window.requestAnimationFrame(resolve),
        );
      }),
  );
  assert(
    await footer.evaluate((control) => {
      const overlay = document
        .querySelector('#cc-main .cm')
        .getBoundingClientRect();
      const rect = control.getBoundingClientRect();
      return rect.bottom <= overlay.top || rect.top >= overlay.bottom;
    }),
    'Focused footer action remained obscured by the notice',
  );
  await accept.click();
  await page.waitForFunction(() =>
    window.dataLayer?.some((args) => args[1] === 'page_view'),
  );
  assert(!(await region.isVisible()), 'Banner stayed after accepting');

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('about:blank');
  await page.goto(site, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() =>
    window.dataLayer?.some((args) => args[1] === 'page_view'),
  );
  assert(
    !(await region.isVisible()) && (await getEvidence()).settled === null,
    'Stored consent waited for the hero',
  );

  return {
    observations,
    fallback: failed.banner - failedOpeningStart,
    staticPage,
    reduced,
  };
}
