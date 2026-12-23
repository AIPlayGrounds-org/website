# Variables y secretos

`.env.example` enumera las variables públicas de build Astro: los tres
`PUBLIC_FORMS_*_ENABLED`, `PUBLIC_TURNSTILE_SITE_KEY`,
`PUBLIC_FORMS_POLICY_VERSION` y `PUBLIC_FORMS_PRIVACY_URL`. Pueden aparecer en
HTML: nunca pongas secretos. Los flags son `false` por defecto; la política es
`1.0` y la ruta `/privacidad/`. Los flags y la clave son necesarios solo al
habilitar cada formulario.

`.dev.vars.example` enumera todas las variables runtime. Los tres
`FORMS_*_ENABLED` son `false`; `FORMS_POLICY_VERSION` y `FORMS_PRIVACY_URL`
deben coincidir con el build. `FORMS_ALLOWED_ORIGINS` y
`TURNSTILE_ALLOWED_HOSTNAMES` restringen el origen y hostname; en producción
deben ser respectivamente `https://aiplaygrounds.org` y `aiplaygrounds.org`.
`GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SPREADSHEET_ID`, `GOOGLE_SHEET_*`,
`RESEND_FROM_*`, `RESEND_REPLY_TO`, `RESEND_SEGMENT_*` y `RESEND_TOPIC_*`
configuran las integraciones; `RESEND_TOPIC_SPONSORSHIPS_ID` es opcional.
La tabla detallada y requisitos están en
[formularios](../implementation/website-forms.md#configuración).

`GOOGLE_PRIVATE_KEY`, `TURNSTILE_SECRET_KEY`, `FORMS_RATE_HMAC`,
`RESEND_EMAIL_API_KEY` y `RESEND_CONTACTS_API_KEY` son secretos runtime:
Cloudflare los gestiona en producción, nunca GitHub ni el build. No son
necesarios para CI ni para formularios apagados. Los ejemplos no contienen
valores reales. Mantén `.env`, `.dev.vars` y credenciales fuera de Git.

En previews los tres flags públicos se establecen en `false` en Workers Builds
y los runtime en `previews.vars` de `wrangler.jsonc`. No se deben proporcionar
credenciales, bindings de escritura, servicios productivos ni analítica. La
comprobación `scripts/check-preview-isolation.mjs` falla si faltan esos flags
de build o aparecen nombres de credenciales o analítica prohibidos. No sustituye
la revisión de los bindings y secretos de Previews Base. Nunca asumas que un
dry-run confirma el estado remoto.

Las versiones históricas que sirven el catálogo requieren
`ACCESS_DESIGN_SYSTEM_AUD`. Conserva el ajuste remoto durante la ventana
de rollback. Las previews del sitio mantienen Access a nivel de plataforma.

## Analítica opcional

Las variables públicas de GA4, Clarity y Cloudflare Web Analytics son de build
y se definen en `.env.example`. Los switches son falsos por defecto; no
configurar las variables de los proveedores en previews. Para los nombres,
valores y requisitos de consentimiento, consulta
[Analítica del website](../implementation/website-analytics.md).
