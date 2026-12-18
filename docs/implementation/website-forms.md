# Formularios del website

Astro genera las páginas estáticas y el Worker compartido atiende `/api/*`.
Se reutilizan `FormCTA`, `FormField`, `Button`, `Radio`, `Checkbox`, las escenas aprobadas y la validación accesible. Los tres formularios están apagados por defecto en el build y el Worker.

## Estado de cierre de implementación

El flujo de CI/CD previsto y el estado real están en [deployment](../deployment/README.md).
El administrador autorizó el lanzamiento técnico y la activación pública de los
tres formularios el 30 de noviembre de 2026, aun estando pendiente la identificación
completa y el domicilio del responsable. Este pendiente debe resolverse e
incorporarse posteriormente a la política; la autorización no acredita cumplimiento
legal ni resuelve los demás pendientes de privacidad. Para activar, configura
el flag `PUBLIC_FORMS_*_ENABLED` del build y su `FORMS_*_ENABLED` runtime
correspondiente, con clave pública Turnstile y configuración privada verificadas;
ambos deben coincidir. Para desactivar de inmediato, apaga el flag runtime,
verifica disponibilidad 503 y corrige también el flag público mediante PR.
La validación completa usa solo correos propios autorizados: un envío por
formulario, widget real y verificación de fila, consentimiento, recepción y
segmento/Topic cuando corresponda.

- Cloudflare: cuenta **AI PlayGrounds**, Worker `aiplaygrounds-website`, dominio personalizado `aiplaygrounds.org`; `workers.dev` y Version URLs deshabilitados en la configuración. La versión desplegada registrada al cierre es `4fd4fa22-5f88-48ca-83f2-67e9306f1560`.
- Al cierre de la integración local los seis flags estaban en `false`; la activación autorizada se realiza mediante el flujo de CI/CD. La política es la versión `1.0`, ruta `/privacidad/`. El origen autorizado del Worker es `https://aiplaygrounds.org` y el hostname autorizado es `aiplaygrounds.org`.
- Google Sheets: se utiliza el CRM configurado y las pestañas Empresas, AI Academy y Eventos. La cuenta de servicio usa OAuth; las filas guardan evidencia de consentimiento y estados de integración conforme al esquema de abajo.
- Resend: se usan los tres segmentos y cinco Topics de la tabla. La clave de contactos y la clave restringida de envío son distintas. Las preferencias y supresiones preexistentes se respetan.
- Turnstile: un widget existente admite `aiplaygrounds.org`. El Worker verifica Siteverify, action y hostname. Las claves oficiales de prueba no son compatibles con este contrato: la respuesta de prueba no incluye action y devuelve un hostname fijo.
- Los valores de integración se cargaron como secretos de la versión remota; `.env` y `.dev.vars` son locales e ignorados por Git. No hay una regla WAF temporal creada para estas pruebas.

### Resultados ya obtenidos

- `npm run ci:check` con Node 24.22.2: 46 pruebas automatizadas aprobadas, build estático, validaciones y dry-run del Worker. Los escenarios de integración de los tests utilizan mocks, no proveedores reales.
- La revisión de navegador con fixture y proveedores simulados pasó para formularios, estados, teclado, responsive y movimiento reducido. Se actualizó la fixture para usar `/privacidad/`.
- Google OAuth y lectura de metadatos de Sheets respondieron correctamente; se confirmó la existencia de las tres pestañas. Se consultaron segmentos y Topics de Resend en modo lectura y se localizaron los configurados.
- Resend aceptó un correo TEST enviado directamente con la clave restringida y el destinatario confirmó su recepción. Esto verifica el envío directo, no el flujo completo de un formulario.
- Se verificó el sitio y `/privacidad/` con HTTP 200. Los tres endpoints de disponibilidad respondieron 503 con los formularios deshabilitados.
- En una prueba manual local posterior, expresamente autorizada y con tres
  direcciones propias, los tres formularios completaron el flujo real. Cada uno
  mostró éxito y generó una única fila con sus datos y consentimiento; Sheets
  registró `subscribed` y `accepted` sin errores. Resend confirmó los tres
  contactos, sus segmentos y Topics autorizados con `opt_in`, y notificó
  `delivered` para los tres correos. La recepción en los buzones no se confirmó
  por separado. Tras comprobar los identificadores, se eliminaron solo las tres
  filas y los tres contactos de prueba; se conservó el historial de correos.
- Los intentos iniciales fallaron porque el runtime de Workers con la fecha de
  compatibilidad configurada no admite `fetch` con `redirect: 'error'`. Las
  llamadas a Siteverify, Google y Resend usan `redirect: 'manual'` y rechazan
  respuestas no exitosas, sin seguir redirecciones. Los tests con mocks cubren
  esa protección. Para servir la prueba local con Wrangler fue necesario
  `--host localhost:8787` para preservar el origen local en el Worker.

### Validación confirmada por el administrador

El administrador confirma que los tres formularios ya fueron validados y que no
se requieren nuevas pruebas como condición del release. Esta confirmación no
aporta detalles adicionales sobre fechas o resultados de esas pruebas; los
resultados históricos conocidos permanecen arriba. Los asuntos legales se
gestionan independientemente por el administrador.

| Formulario | Endpoint POST | Action Turnstile | Pestaña | Segmento y Topic |
| --- | --- | --- | --- | --- |
| Empresas | `/api/contact` | `organization_contact` | Empresas | Empresas → Alianzas institucionales (`institutional`) o Soluciones y servicios de IA (`commercial`), solo con casilla marcada |
| AI Academy | `/api/academy-waitlist` | `academy_waitlist` | AI Academy | AI Academy → Software with AI (`software-with-ai`) o AI Engineering (`ai-engineering`), mediante el envío informado |
| Comunidad | `/api/events-subscription` | `events_subscription` | Eventos | Eventos → Eventos y encuentros, mediante el envío informado |

Cada endpoint tiene un `GET …/availability` que devuelve la versión y la ruta pública de privacidad si la configuración local del Worker es suficiente. No llama a proveedores; no comprueba permisos, cuotas, cabeceras de Sheets ni disponibilidad real de terceros. Se comprueba la concordancia con el build antes de permitir la edición en una instancia habilitada y se requiere un token del widget antes de habilitar el envío. Los demos del catálogo son locales y no envían.

## Contrato y controles

El POST es `application/json` del mismo origen. Los campos técnicos son `submissionId` (UUID v4), `policyVersion`, `turnstileToken` y `consent` (booleano). Campos de negocio: `name`, `email`; Empresas también `inquiryType`, `organization`, `message`; Academy también `line`. No se admiten claves adicionales. Límite del cuerpo: 32 KiB en Empresas y 8 KiB en Academy y Eventos. Los valores en el documento son privados; no se almacenan IP, token Turnstile ni payloads en logs o en almacenamiento persistente del navegador.

Se conserva el límite por IP **antes** de Siteverify para proteger el servicio; el límite por email normalizado se aplica **después** de verificar hostname y action. Las claves de ambos límites son HMAC. El Worker valida el UUID, verifica encabezados y guarda la fila antes de tocar Resend. Academy y Eventos confirman por correo tras completar la suscripción; Empresas confirma la consulta sin exigir autorización de marketing. Si la dirección está suprimida se respeta la supresión de Resend. No se cambian las preferencias globales del contacto ni se elimina ningún segmento o Topic.

| Resultado | Contrato y operación |
| --- | --- |
| Worker bloqueado/incompleto | `503 unavailable`; no se leen ni procesan datos. |
| Origen/verificación inválida, formato, tamaño o campos | `403`, `415`, `413` o `422`; no se almacena. |
| Límite local | `429`, `Retry-After: 60`. |
| UUID reutilizado con otros datos | `409 submission_conflict`; no se modifica la fila. |
| Almacenamiento no confirmado | `503 save_unconfirmed`; no se llama a Resend. Si la respuesta del append se perdió, el próximo intento con el mismo UUID busca esa fila antes de escribir. |
| Registro almacenado | `200`, `status: stored`, `requestId`. El navegador confirma la recepción y conserva ese identificador. |

Los resultados de sincronización y correo se registran en las columnas privadas de Sheets. El acuse público confirma el almacenamiento de la solicitud. Las respuestas usan `Cache-Control: no-store`. Para conciliar un resultado, utiliza el identificador del envío y el procedimiento de recuperación descrito abajo.

## Configuración

### Pública — Astro (`.env.example`)

- `PUBLIC_FORMS_EMPRESAS_ENABLED`, `PUBLIC_FORMS_ACADEMY_ENABLED`, `PUBLIC_FORMS_EVENTS_ENABLED`: `true` solo para el formulario aprobado en el entorno.
- `PUBLIC_TURNSTILE_SITE_KEY`: clave pública del mismo widget para los tres formularios.
- `PUBLIC_FORMS_POLICY_VERSION`, `PUBLIC_FORMS_PRIVACY_URL`: versión aprobada y ruta interna del aviso publicado, con `/` inicial. Deben coincidir con el Worker. No hay una URL legal de producción asumida en el código.

### Privada — configuración del Worker (`.dev.vars.example`)

| Variables | Valor |
| --- | --- |
| `FORMS_EMPRESAS_ENABLED`, `FORMS_ACADEMY_ENABLED`, `FORMS_EVENTS_ENABLED` | Interruptores independientes; por defecto `false`. |
| `FORMS_ALLOWED_ORIGINS` | Lista separada por comas de orígenes exactos, esquema y puerto incluidos si corresponde, sin `/` final. HTTPS excepto loopback local. |
| `TURNSTILE_ALLOWED_HOSTNAMES` | Lista separada por comas de hostnames exactos sin esquema ni puerto; Siteverify debe devolver el hostname de la solicitud. |
| `FORMS_POLICY_VERSION`, `FORMS_PRIVACY_URL` | Misma versión y ruta que el build público. Cambiar la versión si cambia el aviso de consentimiento y conservar el texto de cada versión. |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SPREADSHEET_ID` | `client_email` del JSON de la cuenta de servicio; ID del documento. Para **AI PlayGrounds — CRM** el ID es `1JbZIpBLoVCaopw5Q1T-1kInhYkIOPb3VCSfyM8v1-sU`. Usar otro ID en pruebas autorizadas. |
| `GOOGLE_SHEET_EMPRESAS`, `GOOGLE_SHEET_ACADEMY`, `GOOGLE_SHEET_EVENTS` | `Empresas`, `AI Academy`, `Eventos`, respectivamente. |
| `RESEND_FROM_EMAIL`, `RESEND_FROM_NAME`, `RESEND_REPLY_TO` | Remitente verificado en el dominio institucional, nombre visible y buzón de respuesta confirmado y atendido. El buzón debe tramitar también peticiones de baja. |
| `RESEND_SEGMENT_EMPRESAS_ID`, `RESEND_SEGMENT_ACADEMY_ID`, `RESEND_SEGMENT_EVENTS_ID` | IDs de los tres segmentos existentes. |
| `RESEND_TOPIC_INSTITUTIONAL_ID`, `RESEND_TOPIC_COMMERCIAL_ID`, `RESEND_TOPIC_SOFTWARE_WITH_AI_ID`, `RESEND_TOPIC_AI_ENGINEERING_ID`, `RESEND_TOPIC_EVENTS_ID` | IDs de los cinco Topics usados por los formularios. |
| `RESEND_TOPIC_SPONSORSHIPS_ID` | Reservado y opcional. Patrocinios y becas se gestiona manualmente; no representa un tipo de consulta, un nuevo segmento ni un formulario. |

Bindings: `ASSETS`, `FORMS_IP_LIMIT` (5/60 s) y `FORMS_EMAIL_LIMIT` (3/60 s). Los límites son transversales a los tres formularios, aproximados por ubicación. Antes de trasladar la configuración a un entorno separado, elegir `namespace_id` numéricos libres en la cuenta y distintos de los de producción.

### Secretos

| Secret | Valor |
| --- | --- |
| `GOOGLE_PRIVATE_KEY` | `private_key` PKCS#8 de la cuenta de servicio; PEM multilínea o con `\n` literales. |
| `TURNSTILE_SECRET_KEY` | Secret del widget del entorno. Las claves dummy oficiales no pasan el contrato real, ya que la respuesta de prueba no incluye `action`. Las pruebas simuladas inyectan Siteverify o el widget. |
| `FORMS_RATE_HMAC` | Secreto aleatorio de al menos 32 caracteres; distinto por entorno. Firma también la huella de reintentos. |
| `RESEND_EMAIL_API_KEY` | Permiso de envío (`sending_access`), restringido al dominio institucional. |
| `RESEND_CONTACTS_API_KEY` | Clave distinta para Contacts, Segments, Topics y Suppressions. Si el dashboard solo ofrece envío o acceso completo, esta clave requiere `full_access`; el código la usa únicamente para esos recursos. |

### Local: archivos ignorados

Con la versión de Node de `.nvmrc`, ejecuta `npm ci`. Inicializa los archivos solo si aún no existen:

```bash
git check-ignore -q .env && git check-ignore -q .dev.vars && (
  umask 077
  test -e .env || cp .env.example .env
  test -e .dev.vars || cp .dev.vars.example .dev.vars
  chmod 600 .env .dev.vars
)
```

Edita los archivos con tu editor local. Antes de añadir los campos de Google con este comando, elimina las dos asignaciones vacías correspondientes en `.dev.vars`. Guarda el JSON de Google fuera del proyecto, con permisos de usuario:

```bash
read -r -p 'Ruta local al JSON de la cuenta de servicio: ' GOOGLE_JSON
git check-ignore -q .dev.vars && (
  umask 077
  jq -er '"GOOGLE_SERVICE_ACCOUNT_EMAIL=" + (.client_email | strings), "GOOGLE_PRIVATE_KEY=" + (.private_key | strings | @json)' \
    "$GOOGLE_JSON" >> .dev.vars
)
unset GOOGLE_JSON
```

Para generar y almacenar el HMAC sin mostrarlo, elimina primero su asignación vacía y ejecuta:

```bash
git check-ignore -q .dev.vars && (
  umask 077
  printf 'FORMS_RATE_HMAC=%s\n' "$(openssl rand -hex 32)" >> .dev.vars
)
```

No uses recursos productivos en `.dev.vars` para QA automatizado. Una prueba
manual controlada con Google Sheets y Resend de producción requiere autorización
expresa del administrador y datos propios, sin afectar registros preexistentes.
`npm run build` genera los assets; `npm run dev:worker -- --ip 127.0.0.1 --host localhost:8787`
sirve esos assets y la API desde el mismo origen local. El modo local de Wrangler
sí puede hacer llamadas salientes reales una vez habilitado; para mocks usa el
flujo de pruebas de abajo.

### Cloudflare: preparar secretos sin activar producción

No ejecutes comandos remotos hasta confirmar cuenta, entorno y autorización. En un Worker **ya existente y confirmado**, `versions secret put` prepara una versión sin desplegarla; `secret put` sí activa una versión. No uses este último para preparar producción. Ejemplo para una configuración de pruebas autorizada, desde la raíz, con el binario Wrangler del proyecto (4.158.0) o una instalación verificada equivalente:

```bash
export WRANGLER_LOG=error WRANGLER_WRITE_LOGS=false
read -r -p 'Ruta al wrangler.jsonc del entorno autorizado: ' FORMS_WRANGLER_CONFIG
./node_modules/.bin/wrangler whoami
./node_modules/.bin/wrangler versions secret list --config "$FORMS_WRANGLER_CONFIG"
./node_modules/.bin/wrangler versions secret put TURNSTILE_SECRET_KEY --config "$FORMS_WRANGLER_CONFIG"
./node_modules/.bin/wrangler versions secret put RESEND_EMAIL_API_KEY --config "$FORMS_WRANGLER_CONFIG"
./node_modules/.bin/wrangler versions secret put RESEND_CONTACTS_API_KEY --config "$FORMS_WRANGLER_CONFIG"
openssl rand -hex 32 | ./node_modules/.bin/wrangler versions secret put FORMS_RATE_HMAC --config "$FORMS_WRANGLER_CONFIG"
read -r -p 'Ruta local al JSON de la cuenta de servicio: ' GOOGLE_JSON
jq -er '.private_key | strings' "$GOOGLE_JSON" |
  ./node_modules/.bin/wrangler versions secret put GOOGLE_PRIVATE_KEY --config "$FORMS_WRANGLER_CONFIG"
unset GOOGLE_JSON
```

Si se usa un entorno nombrado, añade `--env NOMBRE` a **cada** comando de listado o escritura. Para aplicar los cinco secretos a una misma versión remota es preferible la operación `versions secret bulk` con un único JSON privado (mismas cinco claves) desde stdin: `./node_modules/.bin/wrangler versions secret bulk --config "$FORMS_WRANGLER_CONFIG" < "$FORMS_SECRETS_JSON"`. Mantén el archivo fuera del repositorio, con permisos `0600`. Los valores privados que no son secretos van en `vars` de la configuración efectiva del entorno y las variables públicas en el build de Astro. Revisar las cinco vinculaciones en la versión que se quiera probar; las llamadas individuales crean versiones separadas.

### Obtener IDs de Resend

En **Audience → Segments** y **Audience → Topics**, localiza los nombres exactos de la tabla y copia los IDs de los recursos existentes. Alternativa de solo lectura: `GET https://api.resend.com/segments?limit=100` y `GET https://api.resend.com/topics?limit=100` con la clave de gestión como `Authorization: Bearer …`; copia `data[].id` por `data[].name`. No incluyas la clave en argumentos, historial ni salida:

```bash
read -rs -p 'Clave de gestión de Resend: ' resend_key
printf '\n'
for resource in segments topics; do
  printf 'Authorization: Bearer %s\n' "$resend_key" |
    curl -fsS -H @- "https://api.resend.com/$resource?limit=100" |
    jq -r '.data[] | [.name, .id] | @tsv'
done
unset resend_key
```

Verifica en el dashboard que los seis Topics son públicos y con predeterminado **Opt-out** (solo reciben quienes optan explícitamente). Los Topics son globales e independientes de segmentos. Para futuros Broadcasts manuales, selecciona **segmento y Topic** e incluye el enlace de baja de Resend. No borres contactos dados de baja como forma de limpiar filas: se perdería la señal de preferencia. El código escribe `opt_in` únicamente en el Topic autorizado y conserva opciones existentes. Un `opt_out` informado por la API para un contacto existente se respeta aunque Resend no especifique si es predeterminado o resultado de una baja: resolver con revisión manual, nunca por la sola edición del contacto.

## Google Sheets: preparar el esquema

Compartir el documento solo con la cuenta de servicio como **Editor** y colaboradores autorizados. Sin delegación de dominio ni permisos extra en Drive. La cuenta solicita solo `https://www.googleapis.com/auth/spreadsheets`; los access tokens se reutilizan en memoria de cada isolate mientras sigan válidos.

Confirmar la fila 1 y agregar las cuatro columnas en **negrita** inmediatamente después de `Estado del correo`, manteniendo intactas las celdas históricas:

- **Empresas** `A:Q`: ID | Fecha | Nombre completo | Organización | Correo electrónico | Tipo de consulta | Mensaje | Estado | Responsable | Consentimiento | Resend ID | Estado de sincronización | Estado del correo | **Resend Email ID** | **Error de sincronización** | **Error de correo** | **Huella de solicitud**
- **AI Academy** `A:M`: ID | Fecha | Nombre | Correo electrónico | Línea formativa | Consentimiento | Resend ID | Estado de sincronización | Estado del correo | **Resend Email ID** | **Error de sincronización** | **Error de correo** | **Huella de solicitud**
- **Eventos** `A:L`: ID | Fecha | Nombre | Correo electrónico | Consentimiento | Resend ID | Estado de sincronización | Estado del correo | **Resend Email ID** | **Error de sincronización** | **Error de correo** | **Huella de solicitud**

`Consentimiento` contiene evidencia JSON con fecha UTC ISO 8601, decisión, finalidad, tratamiento, mecanismo, versión, ruta de la política y origen. Archivar una copia de los avisos por versión. `Estado` empieza en `Nuevo` y `Responsable` en blanco; ambos son seguimiento manual. El tipo de consulta no acredita la relación. Escribir con `RAW` conserva valores literales incluso si empiezan por `=`. Mantener una tabla continua, una fila por solicitud, y usar **vistas de filtro** para ordenar en vez de reordenar filas físicas durante la captación. El Worker verifica el ID antes de actualizar y busca su nueva posición si se movió. Las columnas técnicas no se deben editar salvo reconciliación autorizada.

## Reintentos y recuperación

1. Busca la fila por `ID`. Mantén su `Consentimiento` y campos manuales. Para un estado `pending`, `sync_error` o `send_error`, revisa los códigos guardados, la actividad y los límites de Resend. Si falló la escritura final, el log estructurado contiene UUID, formulario y estados, sin datos ingresados.
2. Para sincronizar manualmente, comprueba primero la autorización de la fila, la supresión del destinatario y las preferencias actuales del contacto y Topic. Si hubo baja expresa o la procedencia es incierta, no la reviertas sin verificar la autorización aplicable. Crea o localiza el contacto por email y aplica únicamente el segmento y Topic autorizados. Guarda el resultado y el Resend ID en esa fila.
3. Para correo, busca por destinatario y hora en Resend y comprueba el tag `request_id` si hay resultado. Si ya existe, registra el ID y `accepted`; revisa por separado si fue entregado, rebotó o fue suprimido. Si está comprobado que nunca fue aceptado y procede enviar, usa la plantilla del repositorio, el mismo payload y `Idempotency-Key: <empresas|academy|events>/<UUID>` en `POST /emails`. Academy/Eventos requieren suscripción confirmada. Si el resultado es incierto y ya pasaron 24 h, no reenvíes automáticamente. Registra el resultado en la fila.

El navegador impide envíos en paralelo y conserva el UUID para reintentar los mismos datos en la misma vista. El Worker consulta Sheets por ese UUID y contrasta una huella HMAC; los reintentos no relanzan operaciones ya asociadas a una fila. Sheets no tiene unicidad ni actualización condicional: dos solicitudes simultáneas pueden superar la lectura previa, y un ordenamiento físico entre la verificación y la escritura aún puede mover la fila. La clave de correo de Resend deduplica durante 24 h. No hay deduplicación entre recargas, dispositivos o UUID distintos ni reintento automático de escrituras ambiguas. Rotar el HMAC invalida las huellas de intentos previos.

El límite por equipo de Resend se comparte entre claves; verificar los límites reales del dashboard. El Worker reintenta una vez un `rate_limit_exceeded` con `Retry-After` de hasta un segundo. Para esperas mayores, cuotas o fallos, registra la operación para revisión. Revisar cuotas de lectura/escritura de Sheets conforme crezca la tabla; la búsqueda lee la columna de IDs. Evitar trazas de subrequests que capturen URLs de Resend con email y evitar logs de cuerpos.

## Pruebas y condiciones de activación

- `npm run ci:check` con Node 24.22.2: mocks del Worker, JWT, Sheets y Resend, tipos, build estático, dry-run y comprobación de artefactos.
- `scripts/review-website-forms.js`: fixture de navegador con widget, disponibilidad y envío interceptados. Verifica deshabilitado, foco, validación, envío, bloqueo, reintento, éxito parcial, layout responsive y Motion. No usa credenciales. Consulta sus instrucciones al inicio.
- El administrador confirma la validación previa de los formularios; no se requieren nuevas pruebas para el release.

Referencias: [OAuth para cuentas de servicio](https://developers.google.com/identity/protocols/oauth2/service-account), [Sheets append](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append), [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), documentación oficial de Resend sobre [contactos](https://resend.com/docs/api-reference/contacts/create-contact), [segmentos](https://resend.com/docs/api-reference/contacts/add-contact-to-segment), [Topics](https://resend.com/docs/api-reference/contacts/update-contact-topics), [supresiones](https://resend.com/docs/api-reference/suppressions/get-suppression), [correo](https://resend.com/docs/api-reference/emails/send-email), [idempotencia](https://resend.com/docs/dashboard/emails/idempotency-keys) y [límites](https://resend.com/docs/api-reference/rate-limit).
