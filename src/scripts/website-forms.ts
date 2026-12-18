import { contactEmailPattern } from '../data/organization-contact';
import { websiteForms, type WebsiteForm } from '../data/website-forms';
import { academyLine, inquiry, track, type FormContext } from './analytics';
import { wireValidation } from './form-validation';

interface Turnstile {
  render(
    host: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      size: 'compact' | 'flexible';
      'response-field': false;
      callback(token: string): void;
      'expired-callback'(): void;
      'error-callback'(): boolean;
      'timeout-callback'(): void;
    },
  ): string;
  reset(widget: string): void;
  remove(widget: string): void;
}

let verification: Promise<Turnstile> | undefined;
function loadTurnstile() {
  verification ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src =
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    const timer = window.setTimeout(() => {
      script.remove();
      reject(new Error('verification_unavailable'));
    }, 12_000);
    script.addEventListener(
      'error',
      () => {
        window.clearTimeout(timer);
        script.remove();
        reject(new Error('verification_unavailable'));
      },
      { once: true },
    );
    script.addEventListener(
      'load',
      () => {
        window.clearTimeout(timer);
        const api = (window as Window & { turnstile?: Turnstile }).turnstile;
        if (api) resolve(api);
        else reject(new Error('verification_unavailable'));
      },
      { once: true },
    );
    document.head.append(script);
  });
  return verification;
}

const unavailable = 'El formulario no está disponible en este momento.';
const unverified =
  'No pudimos completar la verificación. Si el problema continúa, recarga la página.';
const analyticsPages = {
  empresas: 'business',
  academy: 'academy',
  events: 'community',
} as const satisfies Record<WebsiteForm, FormContext['page']>;
const messages = {
  empresas: {
    success:
      'Hemos recibido tu consulta. Gracias por compartir el contexto de tu organización.',
    failure:
      'No pudimos confirmar la recepción de tu consulta. Inténtalo de nuevo.',
  },
  academy: {
    success: 'Hemos recibido tu solicitud para la lista de espera.',
    failure: 'No pudimos confirmar tu registro. Inténtalo de nuevo.',
  },
  events: {
    success: 'Hemos recibido tu solicitud de suscripción a nuestros eventos.',
    failure: 'No pudimos confirmar tu suscripción. Inténtalo de nuevo.',
  },
};

function wire(form: HTMLFormElement, kind: WebsiteForm) {
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const fields = form.querySelector('fieldset');
  const status = form.querySelector<HTMLElement>('[data-form-status]');
  const host = form.querySelector<HTMLElement>('[data-turnstile]');
  const { sitekey, policyVersion, privacyUrl } = form.dataset;
  if (!button || !fields || !status) return;
  const show = (state: string, message = '') => {
    form.dataset.state = state;
    if (kind === 'events') form.dataset.subscriptionState = state;
    status.textContent = message;
  };
  const analytics = (): FormContext => {
    const selectedLine = form.querySelector<HTMLInputElement>(
      'input[name="line"]:checked',
    )?.value;
    return {
      page: analyticsPages[kind],
      form_id: kind,
      cta_origin:
        kind === 'empresas' ? (form.dataset.ctaOrigin ?? 'direct') : 'direct',
      inquiry_type:
        kind === 'empresas'
          ? inquiry(form.querySelector('select')?.value)
          : undefined,
      academy_line: academyLine(selectedLine),
    };
  };
  const start = (event: FocusEvent) => {
    if (
      !(event.target instanceof Element) ||
      !event.target.matches('input, select, textarea, button[type="submit"]')
    )
      return;
    form.removeEventListener('focusin', start);
    track('form_start', analytics());
  };
  form.addEventListener('focusin', start);
  if (!sitekey || !policyVersion || !privacyUrl || !host) return;

  const validation = wireValidation(form, (control) => {
    const value = control.value.trim();
    if (
      control.name === 'email' &&
      value &&
      (control.validity.typeMismatch ||
        !contactEmailPattern.test(value) ||
        (kind !== 'empresas' && !value.split('@')[1]?.includes('.')))
    )
      return 'Revisa el formato de tu correo electrónico.';
    if (control.validity.tooLong) return 'Reduce la extensión de este campo.';
    if (!value) return control.dataset.requiredMessage;
  });
  let token = '';
  let ready = false;
  let busy = false;
  let terminal = false;
  let reset: (() => void) | undefined;
  let disposeWidget: (() => void) | undefined;
  const controls = () => {
    fields.disabled = !ready || busy || terminal;
    button.disabled = fields.disabled || !token;
    button.toggleAttribute('data-disabled', button.disabled);
    if (busy) fields.setAttribute('aria-busy', 'true');
    else fields.removeAttribute('aria-busy');
  };
  const clearToken = () => {
    token = '';
    controls();
  };

  async function initialize() {
    try {
      const response = await fetch(`${form.action}/availability`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error('unavailable');
      const config = await response.json();
      if (
        config.policyVersion !== policyVersion ||
        config.privacyUrl !== privacyUrl
      )
        throw new Error('policy_mismatch');
    } catch {
      show('disabled', unavailable);
      return;
    }
    ready = true;
    controls();
    show('initial');
    form.addEventListener('focusin', () => void prepareVerification(), {
      once: true,
    });
  }

  async function prepareVerification() {
    show('verifying', 'Verificando el formulario…');
    try {
      const api = await loadTurnstile();
      let widget: string | undefined;
      let renderedSize: 'compact' | 'flexible' | undefined;
      const fitWidget = () => {
        // Turnstile's flexible iframe has a 300px minimum, even inside narrower cards.
        const size = host!.clientWidth < 300 ? 'compact' : 'flexible';
        if (size === renderedSize) return;
        if (widget !== undefined) api.remove(widget);
        clearToken();
        widget = api.render(host!, {
          sitekey: sitekey!,
          action: websiteForms[kind].action,
          size,
          'response-field': false,
          callback(value) {
            token = value;
            controls();
            if (form.dataset.state === 'verifying') show('initial');
          },
          'expired-callback'() {
            clearToken();
            reset?.();
          },
          'timeout-callback'() {
            clearToken();
            if (!busy && !terminal) {
              show('verifying', unverified);
              track('form_error', { ...analytics(), reason: 'verification' });
            }
            reset?.();
          },
          'error-callback'() {
            clearToken();
            if (!busy && !terminal) {
              show('verifying', unverified);
              track('form_error', { ...analytics(), reason: 'verification' });
            }
            return true;
          },
        });
        renderedSize = size;
      };
      reset = () => {
        try {
          if (widget !== undefined) api.reset(widget);
        } catch {
          ready = false;
          controls();
          if (!terminal) show('disabled', unverified);
        }
      };
      fitWidget();
      const observer = new ResizeObserver(() => {
        if (!ready || terminal) return;
        try {
          fitWidget();
        } catch {
          observer.disconnect();
          ready = false;
          controls();
          show('disabled', unverified);
        }
      });
      observer.observe(host!);
      disposeWidget = () => {
        observer.disconnect();
        if (widget !== undefined) api.remove(widget);
      };
    } catch {
      ready = false;
      controls();
      show('disabled', unverified);
      track('form_error', { ...analytics(), reason: 'verification' });
    }
  }

  let attempt: { data: string; id: string } | undefined;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!ready || !token || busy || terminal) return;
    const context = analytics();
    if (!validation.validate() || !form.reportValidity()) {
      track('form_error', { ...context, reason: 'validation' });
      return;
    }
    const entries = Object.fromEntries(new FormData(form));
    // Academy and Events use the clearly labelled affirmative submit to grant consent.
    const data = Object.fromEntries(
      Object.entries(entries).map(([name, value]) => [
        name,
        String(value).trim(),
      ]),
    );
    const consent = kind !== 'empresas' || data.consent === 'yes';
    delete data.consent;
    const serialized = JSON.stringify({ ...data, consent });
    if (attempt?.data !== serialized)
      attempt = { data: serialized, id: crypto.randomUUID() };
    busy = true;
    controls();
    show('sending', 'Enviando…');
    let invalidField: (typeof validation.controls)[number] | undefined;
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          consent,
          policyVersion,
          turnstileToken: token,
          submissionId: attempt.id,
        }),
        signal: AbortSignal.timeout(90_000),
      });
      const result = await response.json();
      if (
        !response.ok ||
        result.status !== 'stored' ||
        result.requestId !== attempt.id
      ) {
        if (response.status === 422)
          invalidField = validation.controls.find(
            ({ name }) => name === result.field,
          );
        if (response.status === 429)
          show(
            'error',
            'Has hecho varios intentos. Espera un minuto y vuelve a intentar.',
          );
        else if (response.status === 403 && result.error === 'verification')
          show(
            'error',
            'La verificación caducó o ya se usó. Inténtalo de nuevo.',
          );
        else if (response.status === 503 && result.error === 'unavailable') {
          ready = false;
          show('disabled', unavailable);
        } else show('error', messages[kind].failure);
        track('form_error', {
          ...context,
          reason:
            result.error === 'verification' ? 'verification' : 'submission',
        });
        return;
      }
      terminal = true;
      form.reset();
      host.hidden = true;
      // A widget teardown failure must not change the saved submission result.
      try {
        disposeWidget?.();
      } catch {
        // The hidden widget cannot authorize another submission.
      }
      show('success', messages[kind].success);
      if (document.activeElement === document.body) status.focus();
      track('generate_lead', context);
    } catch {
      show('error', messages[kind].failure);
      track('form_error', { ...context, reason: 'submission' });
    } finally {
      busy = false;
      clearToken();
      if (!terminal && ready) reset?.();
      if (invalidField) {
        validation.setError(invalidField, 'Revisa el valor de este campo.');
        invalidField.focus();
      }
    }
  });
  void initialize();
}

for (const [kind, { endpoint }] of Object.entries(websiteForms)) {
  const form = document.querySelector<HTMLFormElement>(
    `form[data-website-form][action="${endpoint}"]`,
  );
  if (form) wire(form, kind as WebsiteForm);
}
