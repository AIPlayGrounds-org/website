# Resiliencia económica de AI PlayGrounds

## Punto de partida y primer candidato 404

Producción parte de v1.0.4. La decisión posterior se registra en
[404 directos en v1.0.5](#404-directos-en-v105). Static Assets resuelve los archivos conocidos y
el Worker conserva `/api`, `/api/*` y la respuesta de rutas inexistentes.
El catálogo permanece local. No se añadieron servicios ni bindings.
El [baseline anterior](../security/closure.md) conserva los experimentos
y sus condiciones originales.

Astro genera `404.html` con el layout interior, navegación y botón comunes.
La URL técnica canónica `/404/` tiene noindex y no-store. Una navegación
GET o HEAD a una ruta inexistente recibe ese documento con estado 404 y
su CSP Report-Only. Los subrecursos y otros métodos conservan su respuesta
anterior; las APIs siguen siendo JSON según su contrato. No se modifica la
normalización de zona ni el alcance de Access.

| Solicitud | Worker con configuración conservadora | Resultado local |
| --- | --- | --- |
| HTML, imagen, CSS/JS, SVG, fuente, sitemap, robots, favicon existentes | No | Asset directo; sus variantes con query conservan política y ETag |
| Navegación GET/HEAD a página inexistente | Sí | 404, cabeceras base, CSP Report-Only y no-store; HEAD sin cuerpo |
| Imagen, SVG, CSS/JS o fuente inexistente | Sí | 404 y no-store sin fallback HTML de navegación |
| POST público inexistente | Sí | 404, contrato anterior |
| API | Sí | 503 en preview deshabilitada; 405 para método incorrecto; 404 JSON desconocida |
| Ruta histórica del catálogo | Access en edge, luego fallback si procede | El catálogo y sus recursos siguen excluidos de dist |

Se compararon dos instancias locales con una marca temporal positiva en el
handler. Con `404-page` el miss público GET/HEAD recibió 404 sin la marca,
incluidas solicitudes de subrecursos. El catch-all conservó cabeceras base,
pero la URL inexistente no recibió la CSP del documento. Un miss en
`/_astro/` heredó un año de caché immutable y recibió HTML. Un POST
inexistente cambió a 405 desde Assets. Por ello el candidato conserva
`not_found_handling: none`. No se adopta un cambio que pueda mantener errores
de despliegue en caché o entregar HTML a una carga de script.

La regla global de cabeceras de Static Assets aplica por URL solicitada.
Cambiarla a no-store para todo sacrificaría el contrato de caché de los
archivos existentes. Una Response Header Transform acotada al apex HTTPS,
HTTP 404 y fuera de API podría fijar no-store; habría que validar acceso
al campo de estado, precedencia frente a otras reglas, CSP del HTML,
conducta intermedia de caché y métodos en edge. HSTS sigue en su regla actual.
La alternativa requiere una ventana autorizada de infraestructura y una
prueba de edge. No se activó. [404 de Cloudflare](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/)
· [Transform Rules](https://developers.cloudflare.com/rules/transform/response-header-modification/).

## Activos, caché y controles perimetrales

Los raster se generan en build como WebP/AVIF con variantes responsive
donde se usan; fuentes WOFF2, SVG externos, Open Graph, CSS y JS se sirven
como archivos. Los SVG inline viajan dentro del HTML. El diseño, los
recursos de animación y las ilustraciones se conservan. Los assets con
fingerprint mantienen immutable, el HTML revalida y APIs, previews y errores
del Worker usan no-store. No se cambian claves de caché ni formatos de
imágenes en este alcance; la revisión se concentró en evitar invocaciones.

La zona Free Website expone DDoS L7 administrado, Managed Free Ruleset,
Browser Integrity Check activo, TLS mínimo 1.2, HTTPS 308 y HSTS del apex.
El ajuste SSL de zona reporta Flexible. El apex usa el dominio personalizado
del Worker; ese ajuste no describe por sí mismo el TLS de un origen externo.
AI Crawl Control tiene una regla activa con excepción acotada para Bing
verificado y robots. No se alteran reglas ni se añaden bloqueos por extensión,
país, VPN, IP o imágenes. No se identificó evidencia que justifique quitar
la regla de formularios o limitar archivos existentes.

La regla efectiva bloquea diez segundos tras 30 solicitudes por IP y colo
en diez segundos para los tres paths de envío exactos. La expresión actual
coincide por path, independientemente del método. El Worker aplica 5/min
por IP y 3/min por correo con los bindings vigentes, validaciones, límites
y timeouts de proveedor. El volumen distribuido no está limitado por un
contador global. Free publica una regla y capacidades de conteo limitadas;
Advanced y Global Rate Limiting dependen de la oferta aplicable. [Límites
de reglas](https://developers.cloudflare.com/waf/rate-limiting-rules/).
No se probaron límites generando tráfico.

Usar Under Attack Mode solo ante degradación atribuible a un incidente
activo que las reglas existentes no contengan. Delimitar duración,
responsable, criterio de salida y efecto sobre clientes sin JS,
accesibilidad y crawlers. [DDoS](https://developers.cloudflare.com/ddos-protection/).

## Modelo económico

La cuota Free de Workers documentada es 100.000 solicitudes por cuenta y
día UTC, con 10 ms de CPU por invocación. Los assets directos son gratuitos
e ilimitados y no consumen CPU de usuario. Las reglas Worker-first pueden
devolver 429 cuando se agota la cuota. Los assets conocidos permanecen
disponibles y las APIs y misses del candidato conservador dependen del
Worker. En Paid las invocaciones y CPU se contabilizan por separado.
Utilizar el mínimo de USD 5/mes, 10 M de invocaciones incluidas,
USD 0,30 por millón adicional, 30 M de CPU-ms incluidos y USD 0,02 por millón
adicional. Son valores oficiales de referencia, no el plan confirmado.
[Precios](https://developers.cloudflare.com/workers/platform/pricing/) ·
[Límites](https://developers.cloudflare.com/workers/platform/limits/) ·
[Facturación de Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).

Para N solicitudes que atraviesan el perímetro, los multiplicadores de
invocación son los siguientes. Los bloqueos WAF previos pueden reducir N.
El rate limiting dentro de la aplicación ya requiere una invocación.

| Tráfico | v1.0.3 | v1.0.4 y candidato seguro | Variante si se habilitan 404 directos |
| --- | ---: | ---: | ---: |
| Assets existentes | N | 0 | 0 |
| Miss público | N | N | 0 para GET/HEAD verificados |
| API o formularios | N | N | N |
| Mixto ilustrativo, 90 % existentes, 8 % misses, 1 % API, 1 % formularios | N | 0,10 N | 0,02 N |

| Solicitudes | Mixto v1.0.3 | Mixto seguro | Mixto 404 directo | Exceso Paid de invocaciones, v1.0.3 / seguro / directo |
| ---: | ---: | ---: | ---: | ---: |
| 100.000 | 100.000 | 10.000 | 2.000 | USD 0 / 0 / 0 |
| 1.000.000 | 1.000.000 | 100.000 | 20.000 | USD 0 / 0 / 0 |
| 10.000.000 | 10.000.000 | 1.000.000 | 200.000 | USD 0 / 0 / 0 |
| 100.000.000 | 100.000.000 | 10.000.000 | 2.000.000 | USD 27 / 0 / 0 |

Modelo sin consumo previo, mínimo del plan, CPU ni terceros. Para tráfico
puro con factor N el exceso Paid es USD 27 solo en 100 M; con factor 0
siempre es cero. En Free, si todo llega el mismo día, 100.000 invocaciones
agotan el presupuesto teórico. El exceso no se convierte en factura y
las rutas dependientes de cómputo pueden fallar. Para CPU usar
`max(0, invocaciones × CPU-ms promedio − 30 M) × 0,02 / 1 M`.
Las subrequests y cuotas de Sheets, Resend y Turnstile se registran por
separado: una solicitud rechazada antes de salir no equivale a una llamada
a cada proveedor. La transferencia no añade cargo de egress de Workers
según la tarifa documentada.

Billing sigue devolviendo 403. Con Billing Read o por el administrador,
consultar Workers & Pages → plan de Workers y Billing → Subscriptions,
Billable Usage, Spending limits y Budget alerts. Verificar período,
consumo agregado de cuenta, políticas activas y cobertura. Los límites
por producto pueden interrumpir operaciones y no cubren todos los demás
productos. No hay evidencia de un límite específico de este Worker, ni
se asume medición instantánea. [Controles de gasto](https://developers.cloudflare.com/billing/manage/spend-management/).

## Observabilidad y eventos

Cruzar Analytics de zona por estado/ruta con Static Assets y Workers
Metrics por versión (invocaciones, CPU, subrequests). Los agregados
adaptativos de edge y cómputo no son correlación petición a petición.
Separar 404, 429 y 5xx. Correlacionar 429 con eventos WAF, logs de
aplicación y consumo acumulado antes de atribuirlo a una cuota. GA4
y Clarity ayudan con tráfico interactivo consentido y no miden el costo
ni el tráfico automatizado completo.

El API de alertas confirma `AIPG - HTTP 429` activo con dos destinos,
además de las políticas de 5xx, Issues, excepciones e integraciones.
El [registro de monitorización](monitoring.md) conserva umbrales y
destinatarios. La entrega al buzón y falsos positivos requieren
comprobación independiente. Verificar alertas nativas de cuota 50/80/95 %
solo si se confirma el agregado diario correcto. El inventario histórico
de UptimeRobot separa 10 rutas públicas y 3 endpoints de disponibilidad.
Los GET de disponibilidad no prueban comunicación con terceros. El MCP
de UptimeRobot no está expuesto en esta sesión; la lectura en vivo queda
pendiente de una sesión autenticada.

- **Antes del evento.** Registrar deployment estable, confirmar recursos
  críticos, routing, headers y ETag, probar disponibilidad sin envío y
  comprobar cuotas, avisos, Access, DDoS y WAF.
- **Durante.** Comparar monitor público y API, revisar 404/429/5xx,
  formularios e invocaciones, distinguir misses de tráfico legítimo y
  aplicar solo mitigaciones justificadas.
- **Después.** Comparar consumo con el modelo, revisar falsos positivos,
  documentar incidentes y ajustar umbrales con evidencia.

## Baseline para futuros sitios

| Capa | Universal | Aplicación contextual |
| --- | --- | --- |
| Arquitectura | Generación estática, CDN, versionado y compresión en build, 404 reales | Cloudflare Static Assets y verificación de rutas directas; CMS con caché e invalidación según contenido |
| Perímetro | TLS, HTTPS, HSTS, filtrado basado en evidencia | DDoS/WAF y Access en previews Cloudflare; eventos con mitigación temporal |
| Aplicación | Separar rutas dinámicas y fallar con estados explícitos | Formularios con validación, Turnstile, rate limits, timeouts y contratos de integración; CMS con administración aislada |
| Economía | Medir unidades facturables, proteger límites y ensayar rollback | Alertas y presupuesto por cuenta y producto, controles para eventos según plan; en AI PlayGrounds medir edge y Worker por separado |

## Ventana del candidato conservador anterior

Propuesta v1.0.5 para la página 404 segura. Revisar el PR, CI y preview
protegida con los tres formularios desactivados. Repetir GET/HEAD,
subrecursos inexistentes, API JSON, 405, ETag/304, cabeceras y exclusión
del catálogo. Tras autorización, integrar y verificar el build y la versión
en edge. Si falla una condición de seguridad o funcionalidad, detener la
ventana y restaurar la versión activa de v1.0.4 registrada antes del merge.
Conservar Access y verificar de nuevo las rutas históricas.
[Recuperación](README.md). La activación de 404 directos queda condicionada a
una solución probada para caché, CSP y métodos. No exige retrasar la 404
segura.

### Muestra de referencia de v1.0.4

En 24 horas, Analytics reportó 4.054 solicitudes en la capa Assets del
apex y 4.460 invocaciones del Worker con aproximadamente 4,72 s de CPU.
Edge registró 1.152 respuestas 404 y ningún grupo 429 o 5xx en la muestra.
Workers registró 1.168 respuestas 404. La diferencia entre capas y el
muestreo impiden restar estos valores para obtener una cifra facturable o
atribuir todos los 404 a una causa. El dataset de eventos WAF devolvió una
restricción de acceso, por lo que no se verificaron sus eventos ni sus
falsos positivos en esa ventana.

## Exploración anterior con immutable como requisito

Se conserva la configuración segura de v1.0.5. Las alternativas locales
se probaron con una copia aislada del artefacto y una marca de invocación
en el handler. La instrumentación quedó fuera del repositorio y del
despliegue.

### Transform Rules y fronteras de caché

Free Website admite 10 Transform Rules activas, sin expresiones regulares.
El entitlement de zona confirmó 10 y el entrypoint de respuesta contiene
la regla HSTS del apex. El entrypoint de Cache Rules no existe en la zona.
La referencia de la fase `http_response_headers_transform` enumera
`http.response.code` para expresiones de valor. La referencia del campo
condiciona su disponibilidad al producto y plan. El entitlement consultado
no verifica su aceptación como filtro en este tenant ni su ejecución
sobre un 404 de Static Assets. El soporte documentado para errores
generados por Cloudflare tampoco acredita esa combinación concreta.

Una Response Header Transform puede sustituir Cache-Control y añadir
cabeceras de seguridad en la respuesta enviada al cliente. La documentación
sitúa la transformación después de la decisión de caché; no cambia el
almacenamiento interno, tampoco mediante `CDN-Cache-Control`. La regla no
cambia el routing ni el estado HTTP. Static Assets selecciona los archivos
del manifiesto de la versión y mantiene su propia caché distribuida. Un
`HIT` puede corresponder al documento de fallback y no demuestra que se haya
almacenado el error bajo la URL ausente. Cloudflare también advierte que el
indicador de caché de Assets puede ser inexacto. Una Cache Rule actúa antes
y no se ha demostrado que gobierne la caché interna de Static Assets.

Una futura regla en el apex afectaría respuestas de distintas versiones
servidas por ese host, incluido un rollback. Los aliases de
`workers.dev` de previews e históricos no son un entorno de prueba de
una regla de la zona del apex. El filtro de prueba debe acotarse a un
host de preview autorizado, HTTPS y errores públicos, preservando HSTS
y excluyendo APIs y todas las rutas protegidas. No se editó ninguna regla.

[Disponibilidad de Transform Rules](https://developers.cloudflare.com/rules/transform/)
· [Campos de respuesta](https://developers.cloudflare.com/rules/transform/response-header-modification/reference/fields-functions/)
· [Orden y caché](https://developers.cloudflare.com/rules/transform/response-header-modification/)
· [Caché de Static Assets](https://developers.cloudflare.com/workers/static-assets/#caching-behavior).

### Resultados del laboratorio

| Alternativa | Evidencia | Decisión |
| --- | --- | --- |
| `404-page` y `/_astro/*` immutable | GET/HEAD directo; un miss CSS/JS recibió HTML con caché de un año. | Descartada. |
| `404-page`, no-store y CSP globales, immutable por archivo | GET/HEAD de misses devolvieron 404 directo con no-store, CSP y nosniff. Un CSS existente con regla exacta conservó immutable. El HTML de inicio mostró directivas de caché combinadas en el ensayo. | Habría 131 reglas con los 102 archivos versionados y las 29 reglas restantes, frente al límite de 100. Una regla con comodín o placeholder también coincide con nombres inexistentes. |
| Conservar solo un subconjunto de reglas exactas | Caben 71 archivos con el resto de las reglas actuales. Los demás tendrían que revalidar o quedar sin caché de cliente, según la política global. | Cambiaría el contrato de archivos existentes; no se adopta como optimización transparente. |
| `404-page` con política conservadora y Transform para éxitos | Permitiría estudiar caché larga solo en éxitos, sin depender de corregir posteriormente la caché interna de fallos. | Requiere comprobar el filtro sobre Assets, variantes 304, el orden de headers y la caché en una zona autorizada. |

Con la política global no-store, el 404 directo expuso el ETag del
documento de fallback. Reenviarlo manualmente al mismo miss dio 304.
Después de incorporar ese path al manifiesto local y repetir la solicitud
condicional, devolvió 200 con otro ETag. Esto verifica una transición local.
Un cliente que respeta no-store no debería reusar el ETag de un error
almacenado. Un filtro restringido a estado 404 no intercepta el 304 probado.

Perder CSP Report-Only pierde observación, no una política activa de
bloqueo. El fallback actual carga scripts y estilos del layout compartido.
Un documento sin scripts ni dependencias externas y con CSP en un
`meta` podría reducir la superficie, pero una CSP en meta no sustituye
Report-Only ni todas las directivas de cabecera. Tampoco cambia el
problema de caché. Se conserva la CSP del documento y las cabeceras base.

Un 405 en un POST público es semánticamente admisible cuando el recurso
no soporta ese método. Ningún endpoint público de envío fuera de
`/api` depende del 404 anterior. El 405 de Assets en el laboratorio
careció de Allow, que RFC 9110 exige, mientras el 405 del formulario
mantuvo Allow y no-store. No se observó que el cambio afectara el
contrato de la API, y no se elige el estado por similitud con el anterior.
[Headers y límites de Static Assets](https://developers.cloudflare.com/workers/static-assets/headers/)
· [HTTP 405](https://www.rfc-editor.org/rfc/rfc9110.html#name-405-method-not-allowed).

### Prueba remota preparada

1. Usar el mismo Worker con preview aislada y Access de host completo.
   Confirmar que los tres flags build/runtime son falsos y que la preview
   no contiene el catálogo, secretos, integraciones ni analítica.
   En la preview estándar se puede probar Assets. La regla zonal
   requiere un hostname de preview dentro de una zona autorizada.
2. Comparar dos deployments de prueba con el mismo manifiesto, primero
   sin regla y luego con la transformación acotada. Registrar GET y HEAD
   de HTML existente, GET de CSS con fingerprint, ETag/304, GET/HEAD de
   páginas y archivos inexistentes (incluido `/_astro/`), consulta y
   normalización, y un POST vacío a una ruta pública inexistente. Verificar
   estado, cuerpo, Allow, Cache-Control, CSP, nosniff, XFO y HSTS donde
   aplique. Verificar 503 de disponibilidad y 404/405 JSON de API, solo
   mediante GET. Confirmar denegación anónima y ausencia autenticada
   del catálogo.
3. Usar una marca temporal positiva del handler en la preview y contrastar
   el control API con métricas de Assets y cómputo. Probar un miss seguido
   de la publicación de ese mismo path como fixture inocuo en la preview.
   Repetir desde el mismo colo con y sin el ETag del fallback. Exigir un 200
   del nuevo asset con su ETag y sin una respuesta de error obsoleta.
4. Detener ante immutable en errores, estado incorrecto, pérdida de
   cabeceras o alteración de Access o API. Restaurar la preview del PR y
   retirar la regla de prueba en la misma ventana. Hasta que exista esa
   evidencia, v1.0.5 se publica únicamente con el fallback seguro.

## 404 directos en v1.0.5

La decisión posterior acepta revalidación en los assets con fingerprint para
evitar ejecución en los misses. Static Assets usa `404-page` y reserva
Worker-first para `/api` y `/api/*`. La página existente se sirve con estado
404 en una URL ausente, también cuando se pide como imagen, fuente o script.
La respuesta es HTML con `nosniff`, por lo que no se interpreta como script
o CSS. Las solicitudes públicas con método no soportado reciben 405 y
`Allow: GET, HEAD`. Las APIs mantienen su routing y respuestas propias.

En producción, Static Assets aplica su revalidación por defecto, incluso
bajo `/_astro/`. Se conservan ETag y fingerprinting. Desaparece el año
immutable, lo que puede añadir solicitudes condicionales y latencia
de red tras la primera visita. No se midió latencia bajo tráfico real.
Las previews mantienen su directiva no-store e indexación deshabilitada.
HSTS conserva su alcance de zona. El HTML conocido conserva su CSP
Report-Only con hashes específicos. Dos patrones que excluyen la raíz
entregan la política del documento de error a las URLs de fallback.
Las reglas exactas reemplazan esa política para el HTML conocido. Esto
evita dos políticas a la vez y mantiene el resto de cabeceras base.

La zona Free tiene un entitlement de diez Cache Response Rules y carece de
entrypoint activo para `http_response_cache_settings`. La documentación
permite condicionar reglas a `http.response.code`, retirar ETag y cambiar
directivas antes de caché en respuestas de origen. No establece que esa
fase alcance las respuestas del router de Static Assets. El host de
preview en `workers.dev` permite probar el router, pero está fuera de la
zona del apex. No se aplicó una regla de producción para inferir
compatibilidad. La estrategia adoptada no depende de esa fase.
[Cache Response Rules](https://developers.cloudflare.com/cache/how-to/cache-response-rules/)
· [Campos y acciones](https://developers.cloudflare.com/cache/how-to/cache-response-rules/settings/)
· [Cabeceras de Static Assets](https://developers.cloudflare.com/workers/static-assets/headers/).

En Wrangler local, un contexto de navegador con caché habilitada cambió
dos URLs idénticas de 404→200 y 200→404 al actualizar el manifiesto.
Se conservaron revalidación y ETag, y el recurso publicado recibió un
ETag distinto al fallback. La página, el sitio y los assets se probaron
también con GET/HEAD, ETag, query strings y normalización. Las APIs
codificadas muestreadas redirigieron a su ruta normalizada y conservaron
el contrato JSON en el destino.

### Perfiles para el futuro template

| Perfil | Predeterminado | Condición para ampliar |
| --- | --- | --- |
| Landing estática | HTML generado, CDN, 404 reales de entrega directa, fingerprint, caché diferenciada, HTTPS/WAF y métricas de disponibilidad | Optimizar TTL largos cuando los errores estén aislados de esa política |
| Landing con formularios y API | Lo anterior, con ejecución reservada a rutas dinámicas, validación, rate limiting, límites de proveedor y métricas separadas | Añadir cómputo para un contrato funcional explícito y medible |
| Aplicación dinámica | Inventariar datos públicos y privados, aislar rutas de cómputo, conservar páginas y archivos estáticos cuando sea posible | Elegir caché y cómputo según autenticación, invalidación y presupuesto |

Estos perfiles son independientes del framework y del proveedor. En
AI PlayGrounds se aplican Astro y Cloudflare como implementación. Evitar
caché negativa prolongada, distinguir navegador de CDN y ensayar
transiciones de versión incluso cuando la URL tenga fingerprint.

### Evidencia de edge y publicación

En la preview protegida, el mismo documento de Orca hizo fetch con la
caché normal habilitada, sin recargar ni variar las dos URLs. Cloudflare
confirmó el cambio de `993502b6-bea1-4e5e-bf3d-47d0b2470237` a
`13dcf0e5-f2a1-4488-ad8a-5fe8898820db`. El colo observado fue MIA.

| Ruta de prueba | Build A | Build B |
| --- | --- | --- |
| `/_astro/transition-in.Abcdef12.js` | 404, HIT de Assets, sin ETag | 200, MISS, cuerpo esperado y ETag nuevo |
| `/_astro/transition-out.Bcdef234.js` | 200, ETag del archivo | 404, HIT de Assets, sin ETag |
| `/api/transition-probe` | 404 JSON, marca del Worker | 404 JSON, marca del Worker |

Ambos assets carecieron de la marca temporal de invocación y devolvieron
no-store en preview. Los HIT del router no retuvieron una respuesta
obsoleta para ninguno de los paths. El conjunto adicional de 22 controles
pasó y el SVG existente devolvió 304 con su ETag. Access negó solicitudes
anónimas; se confirmó de nuevo que protege el apex histórico y los aliases
muestreados. La transición de producción con revalidación se probó
localmente; la de edge se probó con no-store de preview. La instrumentación
y los archivos de prueba se retiran del candidato final.

En la ventana autorizada, registrar primero la versión activa de v1.0.4
`d72fc822-e0b0-45dc-b06f-605879f8217f`. Integrar por PR, comprobar
Workers Builds y verificar en el apex que tanto el asset vigente como
el miss bajo `/_astro/` revalidan y que ningún error tiene immutable.
Revisar 404/405, Allow, 304 del asset vigente, CSP sin duplicados, HSTS,
APIs, ausencia del catálogo y Access histórico. Contrastar Assets
Analytics y métricas del Worker por versión con los controles de API.
Si aparece una regresión material, restaurar v1.0.4 y comprobar de nuevo
los contratos y Access antes de publicar el tag. No se requieren cambios
zonales ni alta de servicios para publicar la alternativa de revalidación.

Durante los siete días posteriores a la publicación, registrar diariamente
solicitudes a Assets, invocaciones del Worker, CPU, 404/429/5xx y latencia
de recursos revalidados. Comparar con una semana de v1.0.4 de tráfico
comparable. Billing Read, entrega de alertas y verificación en vivo de
UptimeRobot quedan en el seguimiento administrativo.
