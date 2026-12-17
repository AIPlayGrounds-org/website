# Bloque 1 · Evidencia de cierre técnico y pendientes

**17 de diciembre de 2026 UTC.** E1-A y E1-B están cerradas. Se aplicaron TLS 1.2 mínimo y el piloto HSTS del apex. El firmado DNSSEC está iniciado y queda por comprobar la cadena con el registro .org. Este documento consolida la intervención y los controles E1–E4. La [matriz de 46 controles](audit-baseline.md) conserva los estados restantes.

## Cambios y rollback

| Control | Estado inicial → efectivo | Evidencia | Rollback |
|---|---|---|---|
| E1-A · HTTPS | HTTP público 200 → Single Redirect apex HTTP a HTTPS con **308**. Always Use HTTPS sigue off. | 19/19 verificaciones en 307 y 19/19 en 308. Ruta y query exactas, campos repetidos y codificados. Catálogo, disponibilidad y 404 conservan el resultado HTTPS correspondiente. | Deshabilitar sólo la regla aipg_apex_http_to_https. Confirmar HTTPS directo, Access y monitores. Algunos clientes conservan un 308 cacheado. |
| E2 · TLS | Mínimo 1.0 → **1.2**, TLS 1.3 on. Modo Flexible conservado. | La lectura de zona identificó un único hostname web proxificado, el apex, y cero overrides por hostname. El cambio se aplica a HTTPS proxificado por la zona, incluidos futuros hosts salvo override. En ambas IPv4 del apex, TLS 1.0 y 1.1 recibieron alerta remota 70; 1.2 y 1.3 negociaron y validaron certificado. Smoke público 19/19 tras el cambio. | Restaurar min_tls_version a 1.0 desde Edge Certificates o PATCH del ajuste de zona, sólo ante incidente de compatibilidad autorizado. Volver a comprobar 1.2/1.3, rutas, Access y monitores. |
| E2 · HSTS | Cabecera ausente → **max-age=300**, exclusivamente por HTTPS en apex. HSTS global permanece apagado. | Transform Rule aipg_hsts_apex con filtro (http.host eq "aiplaygrounds.org" and ssl) y operación set para evitar duplicados. Una cabecera en páginas, APIs, catálogo, asset protegido, robots, sitemap, favicon y 404 muestreados. HTTP y las URLs muestreadas de workers.dev no la reciben. | Editar sólo la regla a max-age=0, mantener HTTPS durante al menos la edad máxima previamente servida y verificar la cabecera de revocación. Después deshabilitar la regla. |
| E2 · DNSSEC | Disabled → **pending** después de activar firmado. | Cloudflare, Inc. confirmado por RDAP y registro API activo. Delegación .org coincide con los dos NS autoritativos de Cloudflare. Los dos servidores de .org consultados no tenían DS previo. Después del cambio ambos autoritativos de la zona publican dos DNSKEY, pero los dos servidores del padre consultados aún carecen de DS. Cloudflare y Google resuelven el A y delv devuelve unsigned answer. La cadena sigue pendiente de publicar y validar. | Mantener firma y DNSKEY hasta que el registrador retire el DS del padre y expire su TTL en cachés. Con Cloudflare Registrar usar su flujo coordinado y comprobar retirada en el padre y resolutores antes de apagar la firma. No borrar claves ni forzar el estado disabled con un DS aún publicado. |

El registrador y DNS autoritativo son Cloudflare. El DS se publica automáticamente y el proceso documentado puede tardar **uno a dos días**. Completar sólo cuando DS aparezca en los autoritativos .org, coincida con la configuración publicada, los dos NS de zona respondan con DNSKEY y RRSIG, y Cloudflare y Google resuelvan con AD y delv muestre fully validated. Si falla la resolución, escalar de inmediato al operador y conservar el orden de rollback. [DNSSEC en Cloudflare Registrar](https://developers.cloudflare.com/registrar/get-started/enable-dnssec/) · [TLS mínimo](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/minimum-tls/) · [Transform Rules](https://developers.cloudflare.com/rules/transform/response-header-modification/)

**Mantenimiento HSTS.** Observar disponibilidad y renovaciones antes de cada incremento. Valores candidatos: 86.400, 2.592.000 y 15.552.000 segundos. Cada incremento requiere evidencia y una decisión separada. Mantener el alcance apex, sin includeSubDomains ni preload. El calendario posterior no bloquea el Bloque 2.

## E1-B · Cadena de suministro

PR #30 integrado y desplegado con 100 % del tráfico en la versión publicada. Se mantienen la redirección y las pruebas previas de Access y disponibilidad. La aceptación de riesgo para Astro → SVGO → css-select/css-what vence el **16 de enero de 2027** o antes si aparece una actualización compatible. Mantener revisión de SVG y revocar aceptación si cambia la exposición. [Registro E1](e1.md) · [PR #30](https://github.com/AIPlayGrounds-org/website/pull/30)

## E2 · Access e identidad

- **Catálogo:** la raíz, HTML directo y un asset real del catálogo deniegan el acceso anónimo. El asset devuelve 302 a Access y no-store; la variante .html devuelve 403. En código, el Worker valida JWT RS256, firma mediante JWKS, issuer, audience y exp. Si falta o falla cualquiera de esos controles, deniega por defecto. Las pruebas verifican ese contrato con mocks.
- **Previews:** cuatro URLs inventariadas mediante OAuth devuelven 302 a Access en raíz y availability. El MCP mostró dos aplicaciones self-hosted, sesión de 24 h, Allow mediante grupo, un grupo en la cuenta y dos IdP listados. La prueba autenticada y la expiración efectiva siguen pendientes.
- **Version URLs:** workers.dev base deshabilitado y previews_enabled activo. Se listaron diez versiones, nueve con indicador has_preview. Probé las nueve URLs por prefijo de versión, tanto en raíz como en HTML directo del catálogo. Todas devolvieron 302 a Access. El listado de versiones no certifica todos los aliases nombrados y el catálogo del MCP no expuso un endpoint de inventario de aliases de Workers; cotejarlos en Deployments.
- **Permisos administrativos:** el MCP confirmó que OAuth **ya tiene Account Settings Read**, pero Members respondió 403. Ampliar ese scope de nuevo no resolvería por sí solo el bloqueo. Un administrador debe revisar inventario de miembros/roles, MFA y recuperación. No se modificó Access, un IdP ni credenciales.

## E3 · Observabilidad y costos

| Evidencia de baseline | Resultado |
|---|---|
| Worker, 10–17 dic | 32.144 invocaciones, **4.592/día** en promedio, **5.387** de pico en día completo, CPU p99 **3,219 ms** y 31,58 s agregados. |
| Edge apex, misma ventana | 32.221 solicitudes agrupadas, incluidas 6.009 availability, 57 API restantes, 21 catálogo, 2.262 assets conocidos, 3.088 otros 404 y 20.784 otras rutas. Son poblaciones distintas del cómputo Worker. |
| Notificaciones | 25 registros del proveedor, 13 Form Integration Errors y 12 HTTP 5xx. Cuatro políticas AIPG habilitadas. Recepción en buzón y filtros de clasificación de producción/previews pendientes. |
| Plan y cuenta | Free Website confirmado para la zona. Billing y suscripciones continúan con 403. El MCP indica que falta **Billing Read**. El uso de un Worker no establece la cuota, gasto ni consumo agregado de cuenta. |

El smoke confirmó los tres availability por HTTPS. Falta contrastar el estado de los monitores de UptimeRobot con el operador. La búsqueda acotada en la bandeja Gmail conectada no devolvió coincidencias de esas notificaciones. Esto no acredita entrega ni ausencia de entrega en otros buzones. No se efectuaron envíos, fallos inducidos ni cambios de alertas. El presupuesto y el routing se mantienen. [Métricas de Workers](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/)

## E4 · WAF y bots

El inventario mantiene Cloudflare Managed Free Ruleset y DDoS L7. Browser Integrity Check está activo y la muestra anterior incluyó actividad de BIC y Managed. Bot Fight Mode permanece apagado.

La regla **AI Crawl Control - Block AI bots by User Agent** está habilitada con acción **Block**. Expresión efectiva:

```text
(http.request.uri.path ne "/robots.txt") and ((http.user_agent contains "bingbot") or (http.user_agent contains "meta-externalagent"))
```

El nombre describe la intención aparente de bloquear crawlers de IA. No hay evidencia disponible de la motivación original más allá de esa descripción. El filtro no distingue bots oficiales de imitadores ni limita por método o hostname. Su lógica bloquearía Bingbot legítimo y meta-externalagent cuando coinciden, salvo robots.txt. También afecta a cualquier cliente u otro crawler cuyo User-Agent contenga esas cadenas. La consulta de 24 h por ID exacto de la regla devolvió cero eventos. La ventana y muestreo limitan esa evidencia; no se confirmó un rechazo a un origen genuino ni una pérdida de indexación. Bloquear el rastreador de Bing puede reducir descubrimiento y actualización de páginas en su índice y, donde se use ese índice, afectar visibilidad en experiencias de búsqueda con IA.

**Corrección propuesta, sin aplicar.** Si el propietario confirma que debe preservarse la indexación Bing, añadir a esta única regla una exclusión estrecha para Bingbot reconocido por Cloudflare mediante **cf.client.bot**, combinada con la categoría **Search Engine Crawler** si está disponible y validada, más el nombre de Bingbot como selector de intención. Limitar exclusión al apex, GET/HEAD y un conjunto explícito de URLs públicas indexables y sitemaps verificado contra el manifiesto. Preservar el bloqueo para meta-externalagent, imitadores, APIs y recursos privados. No usar acción Skip. Antes de aplicar, corroborar con Security Events y Bing Webmaster Tools; donde haya IP observada, contrastar lista oficial o DNS inverso y directo sin publicar direcciones. Validar mediante simulación aislada y eventos pasivos. Revertir restaurando la expresión original si cambia el comportamiento esperado. [Cloudflare cf.client.bot](https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/cf.client.bot/) · [Verificación de Bingbot](https://www.bing.com/webmasters/help/how-to-verify-bingbot-3905dc26)

**Rate limiting de edge aplazado de forma aprobada.** La regla candidata de Free cuenta por IP en ventana y mitigación de 10 s, con acción Block sólo para paths de envío exactos /api/contact, /api/academy-waitlist y /api/events-subscription. Availability queda fuera. Free no ofrece filtro de método/host en esa regla. Para dimensionarla, medir ráfagas por IP, percentiles, proporción de tráfico válido, NAT y 429 de Worker. Activar sólo ante abuso comprobado y umbral con margen suficiente. Validar paths y falsos positivos en aislamiento, revisar eventos y monitores, revertir deshabilitando sólo el nuevo rate limit. Permanecen Turnstile y los límites existentes del Worker. [WAF Rate Limiting](https://developers.cloudflare.com/waf/rate-limiting-rules/)

## Validación local

La documentación vive en una rama separada basada en ae461c0. Con Node 24.22.2 y las dependencias de E1-B, npm run ci:check pasó 59/59 pruebas, dry-run y auditoría de 215 artefactos y SEO.

## Una intervención administrativa y decisión sobre Bloque 2

1. **Access y monitores.** En una sesión de operador, abrir el catálogo y un asset con identidad autorizada, confirmar expiración del JWT según política y repetir con sesión cerrada o identidad sin acceso. En una Preview autorizada comprobar noindex y 503 en availability; en Deployments revisar aliases nombrados y verificar acceso anónimo y autenticado en una Version URL representativa. No copiar cookies, JWT ni cabeceras de identidad. Abrir UptimeRobot y cotejar los monitores previstos y su último resultado.
2. **Billing e identidad.** En la misma sesión, habilitar sólo Billing Read para OAuth si está disponible o exportar agregados en Billing → Billable Usage y Subscriptions. Registrar planes de zona y Workers por separado, solicitudes, CPU, logs y builds de la cuenta. Revisar Members y MFA desde el dashboard con el propietario; Account Settings Read ya concedido no habilitó esa API. Registrar sólo roles y verificación de MFA, sin credenciales.
3. **Alertas y WAF.** Verificar destinatarios y recepción de una prueba controlada. Contrastar filtros de producción/previews e Issues sin inducir fallos públicos. Si se plantea corregir Bingbot, presentar la evidencia del dashboard y la expresión mínima antes de autorizar la edición.

**Conclusión.** E1-A y E1-B están completadas. TLS y HSTS inicial están verificados. DNSSEC se inició y su propagación queda como pendiente técnico hasta validar DS/DNSKEY/AD; actuar si excede la ventana de Cloudflare Registrar o afecta resolución. El acceso autenticado y los aliases pendientes son una condición real antes de **modificar routing** en Bloque 2: hace falta demostrar que el catálogo y los recursos privados siguen protegidos en el camino alternativo. La comprobación de facturación, revisión de roles, recepción de avisos, análisis Bingbot y siguientes incrementos HSTS no impiden abrir el Bloque 2 para trabajo local de aplicación y cabeceras si se acepta el estado documentado. No se inició Bloque 2 ni se cambió run_worker_first.

**Actualización del PR #36.** El rate limiting de envíos y el monitor HTTP
429 se activaron y se verificaron por API. DNSSEC permanece en seguimiento.
Ver [cierre operativo](closure.md#cierre-operativo-del-pr-36).
