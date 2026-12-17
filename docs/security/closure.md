# Security Hardening & Cost Protection · Validación consolidada

## Estado del despliegue

El [PR #33](https://github.com/AIPlayGrounds-org/website/pull/33) contiene el candidato conservador del Bloque 2. Se comprobó el commit 031a9cb, estado mergeable, quality y Workers Builds satisfactorios. La verificación autenticada de Access y cabeceras precedió al squash e058a3369ceb465729d16525442f2132bb66eb7d. Workers Builds terminó satisfactoriamente. El MCP confirmó la versión activa e8ac7e4d-278f-470e-8ba2-19b7d559423f, publicada a las 20:31:55 UTC. La documentación del Bloque 1 está integrada por el PR #32.

| Control | Evidencia disponible | Decisión |
|---|---|---|
| Formularios y API | Gates locales con mocks cubren UUID temprano, Turnstile, origen, límites, timeouts, RAW, fallos parciales, redacción y no-store. | Conservar reconciliación por UUID. Se acepta temporalmente la concurrencia de Sheets. Reevaluar ante duplicados concurrentes o aumento significativo de volumen. |
| Cabeceras y CSP | Report-Only por documento en el candidato. Hashes sobre HTML final. Los flujos simulados y el control positivo se validaron en navegador local. | Mantener Report-Only. La promoción a enforcement queda en un PR independiente tras verificar dependencias, conformidad y rutas en el entorno real. |
| Access y previews | Playwright observó catálogo autorizado con HTTP 200 en producción, en la URL de versión del PR #33 y en su alias de rama. La misma ruta y un JS privado devolvieron 302 en las tres entradas sin sesión. Firma, audience y expiración se probaron con JWT de fixture. | Preview y alias entregaron no-store, noindex, CSP Report-Only y cabeceras base. El navegador cargó un JS privado con HTTP 200 en ambas entradas. La expiración de sesión real queda como comprobación de mantenimiento bajo la política vigente. |
| Analítica y Turnstile | Los adaptadores fueron simulados. La preview aísla analítica y formularios productivos. | Validar conexiones regionales, scripts dinámicos, consentimiento y revocación con integraciones reales en un entorno autorizado. Registrar como limitación cualquier proveedor deliberadamente deshabilitado. |
| Routing y caché | Worker-first global. El candidato local ejercitó rutas canónicas, HTML directo, assets, variantes, 404 y APIs. Hubo redirecciones de normalización que requieren observar la cadena completa en edge. | Aplazar antes de desplegar por falta de evidencia equivalente en edge. Verificar también noindex, no-store, ETag/304, fingerprints y la ausencia de contenido privado en cada salto. |
| Consumo | 32.144 invocaciones medidas en siete días; 22.841 solicitudes potencialmente elegibles y 9.303 invocaciones modeladas. | La diferencia aproximada del 71 % es una estimación. Medir periodos comparables antes y después de cualquier cambio futuro. |

## Gates de calidad

- Node 24.22.2. npm ci y ci:check satisfactorios. 63/63 pruebas unitarias frente a 62. El nuevo caso verifica igualdad entre cabeceras canónicas y HTML directo, Report-Only, caché privada y rechazo de assets sin fingerprint en el prefijo immutable.
- Build dual, Wrangler dry-run, validación de aislamiento, SEO y auditoría de 216 archivos de dist más un artefacto del Worker. Sin despliegue desde esta rama.
- npm audit conserva cuatro entradas moderadas y cero altas o críticas. Se mantiene la aceptación temporal de la cadena de SVG hasta el 16 de enero de 2027 o antes si hay actualización compatible o cambio de exposición. E1-B pasó de 18 a cuatro.
- Gitleaks con redacción total volvió a detectar ocho coincidencias de historial y una en el HTML del catálogo, con las mismas rutas normalizadas, reglas y líneas. Se conserva la clasificación de dos identificadores públicos, dos ejemplos y cinco falsos positivos. Cero credenciales confirmadas.
- Playwright del candidato conservador registró nueve pares visuales iguales, flujos simulados de consentimiento, navegación, analítica y formularios, y comprobaciones de movimiento reducido. El control positivo observó un evento CSP sin bloquear el script de prueba.
- Lighthouse local en portada, carga móvil de laboratorio, obtuvo 96 en rendimiento y 100 en accesibilidad, buenas prácticas y SEO. Esta prueba no mide experiencia real ni acredita todas las páginas.
- Smoke público por GET del 17 de diciembre. Portada, robots, sitemap y disponibilidad devolvieron 200. Disponibilidad conservó no-store y noindex. Catálogo anónimo devolvió 302 Access con no-store. El smoke posterior al squash comprobó nueve solicitudes, con 308 preservando consulta, tres endpoints de disponibilidad con no-store y noindex, 302 de Access, 404 con no-store, y CSP Report-Only en portada. Durante la propagación hubo muestras con cabeceras previas. La comprobación repetida en portada desde dos puntos de presencia confirmó la política nueva. HSTS max-age=300 siguió presente en HTTPS.
- SSL Labs completó la comprobación con A en los cuatro endpoints evaluados. Security Headers y HTTP Observatory no devolvieron una calificación verificable en este entorno, y Radar devolvió 403. Security Insights conserva las observaciones DMARC del Bloque 1. La muestra del MCP volvió a registrar 20 bloqueos del ruleset gestionado y uno de Browser Integrity Check. [SSL Labs](https://www.ssllabs.com/ssltest/analyze.html?d=aiplaygrounds.org) · [Security Headers](https://securityheaders.com/?q=aiplaygrounds.org) · [HTTP Observatory](https://developer.mozilla.org/en-US/observatory/analyze?host=aiplaygrounds.org)

## Pendientes y mantenimiento

- DNSSEC. Los resolvers Cloudflare y Google devolvieron DNSKEY de zona y clave de firma. DS sigue ausente. Al vencer el plazo documentado de uno a dos días, verificar CDS/CDNSKEY de ambos autoritativos, DS esperado en el padre y estado de Cloudflare Registrar. Mantener firma y delegación durante el diagnóstico.
- Operador de identidad y monitorización. Agrupar acceso autenticado y expirado, aliases nombrados, estado de monitores UptimeRobot y recepción efectiva de alertas en buzón autorizado. El MCP OAuth releyó 25 entradas en el historial de notificaciones y la disponibilidad por HTTPS respondió 200. La entrega al buzón requiere evidencia del operador.
- Operador de cuenta. Confirmar suscripciones, uso agregado e inventario administrativo en dashboard. Los 403 de Billing y Members documentados en el Bloque 1 limitan la comprobación por OAuth.
- Mantener piloto HSTS. Rate limiting de edge y Bot Fight Mode aplazados. Revisar eventos e indexación de Bing tras la corrección acotada. Para DNSSEC, HSTS, TLS, redirección y WAF aplicar el procedimiento de reversión del [Bloque 1](block-1.md).

## Integración, reversión y release

1. Para próximos despliegues, verificar commit, checks, cabeceras de preview y sesión real. Tras el squash, comprobar Workers Builds, versión activa en main y repetir el smoke público y autorizado.
2. Si falla el cambio de aplicación, revertir el squash mediante PR y corroborar build, versión en producción y smoke. Usar la versión anterior de Workers ante incidente que exija restauración rápida y sincronizar luego main con esa versión.
3. Mantener los cambios de routing y enforcement separados. Para revertir un candidato futuro, volver a Worker-first global o a Report-Only y repetir las comprobaciones de aislamiento y compatibilidad.
4. Proponer release **1.0.1**, por endurecimiento compatible, cuando estén integrados los cambios conservadores y se compruebe el despliegue. Las notas y la fecha están en el changelog bajo 1.0.1.

La [matriz](audit-baseline.md) conserva los 46 controles y el [baseline reutilizable](reusable-security-baseline.md) reúne los procedimientos para futuros proyectos.

La [matriz de transferencia a Edhutech](edhutech-transfer.md) identifica qué reutilizar, adaptar, reconstruir o mantener en este proyecto.

## Traffic Abuse & Cost Protection

**Baseline v1.0.1, 17 de diciembre de 2026 UTC.** Producción y previews
ordinarias conservan Worker-first global. El candidato se genera por separado
para el Worker existente y sólo usa flags de preview, el audience de Access de
preview y su copia del build. No comparte bindings productivos. Las cabeceras
de esa copia mantienen `no-store` y `noindex` también en respuestas directas.

- **Routing y cache busting.** El candidato fuerza Worker en `/api`, `/api/*`,
  `/design-system`, `/design-system/*` y `/design-system.html`. Wrangler local
  con marcador de ejecución confirmó entrega directa de HTML, imagen, fuente,
  CSS y JS públicos con la URL original y dos consultas distintas. Coincidieron
  cuerpos y ETag. If-None-Match devolvió 304 sin ejecución. HTML y SVG estable
  conservaron revalidación y los fingerprints, un año immutable. Es evidencia
  del router local. La clave efectiva del CDN queda fuera de esa medición.
- **Aislamiento.** En local, rutas canónicas privadas y su JS denegaron con 403.
  Una variante codificada del JS retornó 307 directo sin contenido antes del
  403 canónico. APIs desconocidas conservaron 404 JSON, no-store y noindex.
  Availability quedó deshabilitada. Para validar en edge, registrar cada salto
  del alias y de la URL inmutable, en sesión anónima y autorizada y tras cierre
  o expiración. En la preview protegida, comparar ruta, destino y cabeceras
  con producción bajo su política equivalente. Confirmar ejecución con trazas
  del deployment filtradas por el conjunto de solicitudes, sin capturar
  identidad, o con instrumentación temporal sólo en la preview.
- **Preview real.** Se publicó `traffic-selective-v101` en el Worker existente
  con Wrangler OAuth y `--ignore-base-config`. Los metadatos de deployment
  confirmaron el array, ASSETS, audience de preview y los tres flags falsos.
  En el alias y el deployment inmutable, portada, catálogo, JS privado,
  variante codificada y availability anónimos devolvieron 302 a Access con
  no-store desde el primer salto. El acceso autenticado y las trazas de edge
  quedan para la sesión conjunta. La cobertura de Access de toda la preview
  es distinta de la aplicación por ruta del apex.
- **404.** `404-page` se ensayó por separado. El build carece de `404.html` y
  tanto navegación como solicitud directa siguieron ejecutando el Worker
  para el miss público probado. Se conserva `none`. Una futura página 404
  debe conservar el estado 404, no-store y cabeceras en la URL pedida.
- **Cuota y gasto.** La consulta adaptativa de cuenta del 9 al 16 de diciembre
  UTC registró 36.217 invocaciones y pico diario de 5.387. Free Website es el
  plan de zona. Workers, consumo facturable, CPU configurada, ciclo,
  suscripciones y Spending Policies quedan pendientes de Billing Read o
  confirmación en Dashboard. Si se confirma Free, 100.000 solicitudes por
  día UTC y 10 ms de CPU son los límites del plan. Sólo evaluar avisos
  50 % y 80 % si el mecanismo representa un contador agregado diario UTC.
  Las alertas monetarias de ciclo no representan esa cuota. Las cuatro
  políticas existentes entregan por correo según su configuración y la API
  devolvió 25 registros de historial. Verificar recepción, monitores y
  una cobertura específica de 429 si el mecanismo nativo lo admite.
- **Rate limiting.** La muestra adaptativa del 10 al 16 de diciembre UTC
  mostró 5.980 respuestas de availability y ningún grupo de los tres paths
  exactos de envío. La zona registró 3.280 respuestas 404 y la consulta por estado no devolvió grupos 429, 500, 502, 503 ni 504. Hay 404 de escáneres fuera del filtro propuesto. La
  muestra no establece percentiles de ráfaga, legitimidad ni impacto de NAT.
  Preparar una regla Block para el conjunto exacto de paths, con IP y
  `cf.colo.id`, ventana y mitigación de 10 s. Mantener 30 como candidato,
  seis veces el límite por minuto de aplicación en una ventana más corta.
  Activar tras revisión administrativa con evidencia suficiente o durante
  un incidente con abuso concentrado en esos paths y autorización específica.
  Mantener Turnstile, origen, esquema y límites existentes. Availability y
  monitores quedan fuera. Rollback por desactivación de esa única regla.
- **DNSSEC.** OAuth devuelve pending. Ambos servidores Cloudflare publican
  CDS y CDNSKEY. Los seis NS de .org consultados siguen sin DS. Cloudflare
  y Google resuelven sin AD y delv devuelve unsigned answer. Mantener el
  seguimiento del Bloque 1. Si pasa la ventana de uno a dos días, contrastar
  DS esperado con CDS/CDNSKEY y Manage Domains, y escalar al registrador
  conservando el firmado.

### Preparar y validar el candidato

Ejecutar en un checkout limpio, con los tres `PUBLIC_FORMS_*_ENABLED=false`,
`WORKERS_CI=1`, `WORKERS_CI_BRANCH` igual a la rama de preview y sin secretos o
variables de producción. Ejecutar `npm run ci:check` y a continuación
`node scripts/prepare-traffic-preview.mjs selective`. El modo `404` cambia
también el fallback, y `global` permite una comparación. El manifiesto
generado requiere el comando `wrangler preview` del Worker existente, con
nombre exclusivo, cuenta AI PlayGrounds, Access comprobado y
`--ignore-base-config` para no importar bindings. Los flags de runtime salen
de `previews.vars`. El manifiesto carece de rutas de producción.

### Respuesta a incidentes y medición

1. Correlacionar por hora UTC rutas, tráfico, Security Events, 429/5xx,
   invocaciones, CPU, consumo y monitores. Distinguir 429 de plataforma,
   aplicación y mitigación de edge.
2. Aplicar la medida autorizada de menor alcance. Usar Block para abuso
   identificado en APIs y Managed Challenge en navegación HTML afectada.
   Reservar Under Attack Mode para ataques activos que superen las medidas
   acotadas. Registrar responsable y hora de reevaluación.
3. Verificar navegación legítima, availability y Access con solicitudes
   acotadas. Retirar reglas temporales cuando se normalicen tráfico y
   monitores, y verificar nuevamente.
4. Antes y después de cualquier promoción, comparar siete días UTC
   equivalentes. Registrar invocaciones, entrega directa, APIs, 404, 429,
   CPU, disponibilidad, WAF, errores y cargos cuando Billing esté disponible.
   Usar trazas controladas para atribución de routing. El 71 % anterior sigue
   siendo una estimación. Ante regresión, restaurar la versión estable y
   revertir por PR el array a `true`. Verificar Access, aliases y cabeceras.

El tutorial de midudev usa rate limiting de 10/10 s y TTL de dos horas con
Ignore Query String en ejemplos de CDN. Aquí el umbral se dimensiona para
tres formularios y NAT, y Static Assets sirve archivos públicos sin cómputo
en el candidato. Workers Cache, disponible desde julio de 2026, contabiliza
peticiones incluso en hits y se omite. Los límites monetarios de noviembre
de 2026 se evalúan sin bloqueo. No se inspeccionó la transcripción completa.
Referencias: [tutorial](https://www.youtube.com/watch?v=I2mv4456l74),
[routing selectivo](https://developers.cloudflare.com/changelog/post/2025-06-17-advanced-routing/),
[rate limiting](https://developers.cloudflare.com/waf/rate-limiting-rules/),
[Workers Cache](https://blog.cloudflare.com/workers-cache/) y
[Spending Limits](https://developers.cloudflare.com/changelog/post/2026-11-13-spend-management/).

### Revisión del PR #36

- **Auditoría determinista.** El control de salida verifica que el catálogo
  y sus recursos exclusivos viven bajo `/design-system/`. Se enumeraron los
  75 archivos de ese prefijo en el build. Sus 75 rutas canónicas devolvieron
  403 y ejecutaron el Worker en el candidato local con JWT ausente. Raíz con
  y sin barra, alias HTML, barra duplicada y segmento de punto también
  ejecutaron el control. La variante codificada del JS probada devolvió
  primero 307 directo sin cuerpo privado y después 403 con ejecución y
  no-store. Access del apex tiene un destino específico `/design-system`.
  Access cubre toda la preview y su 302 anónimo no prueba qué capa atiende
  variantes en el apex. Conservar Worker-first global mientras falte
  evidencia equivalente sobre la normalización y el primer salto de todas
  las familias privadas. La alternativa mínima conserva el Worker y difiere
  el array hasta que se pueda verificar esa cobertura en edge.
- **Experimento 404 definitivo.** Astro carece de página 404 propia y el
  runtime devuelve el 404 de Assets con no-store. Se probó un archivo
  temporal con el layout HTML del sitio y un mensaje de no encontrado.
  Con `404-page` el miss devolvió 404 directo con y sin cabecera de
  navegación. Perdió no-store y CSP Report-Only en la URL solicitada.
  API desconocida conservó 404 JSON y el miss privado devolvió 403 con
  ejecución antes de Assets. Los headers por ruta del archivo de fallback no
  acreditan los mismos headers en todas las URLs inexistentes. El
  experimento se descarta y se conserva `none`.
- **Rate limiting provisional aprobado para revisión conjunta.** 30 por IP
  y centro de datos cada 10 s, Block por 10 s, sólo
  `/api/contact`, `/api/academy-waitlist` y `/api/events-subscription`.
  Es un umbral conservador sin calibración de ráfagas suficientemente
  granular. A partir de la activación, revisar cada día durante siete días
  los eventos de la regla, 429 de edge y del Worker, tráfico legítimo y
  señales de usuarios tras NAT, conversiones agregadas y monitores. Evitar
  registrar IPs. Al día siete, conservar el valor si el patrón mitigado y
  la experiencia legítima lo justifican. Ante falsos positivos que afecten
  usuarios, deshabilitar sólo esa regla. Cualquier ajuste se revisa con el
  operador. Availability permanece fuera.
- **Alertas técnicas.** OAuth expone Custom Analytics y Workers Observability.
  Las políticas activas no tienen selector de 429. Custom Analytics permite
  un monitor por estado 429 del apex sobre el mismo dataset HTTP que 5xx,
  sujeto a revisión y validación de entrega. No se confirmó notificación
  nativa para el contador agregado de cuota diaria UTC de Workers. Los
  avisos de consumo de Billing son una comprobación administrativa
  independiente. Billing Read queda pendiente y no bloquea el trabajo
  técnico. DNSSEC sigue pending y conserva el seguimiento del Bloque 1.

Release propuesto: **v1.0.2**, tras revisión conjunta, merge aprobado,
verificación del deployment y smoke. El rollback del routing es restaurar
la versión estable y revertir el manifiesto por PR. La alerta o el rate limit
se revierten deshabilitando sólo la política afectada.

### Cierre operativo del PR #36

**17 de diciembre de 2026 UTC.** Se activó la única regla de
`http_ratelimit`, referencia `aipg_form_submission_burst`. La relectura de
la API confirmó Block, 30 por 10 s, mitigación de 10 s y agrupación por
`cf.colo.id` e IP, exclusivamente en los tres endpoints de envío.
La activación fue a las 22:32 UTC. El umbral es provisional y conservador,
sin calibración mediante ráfagas suficientemente granulares. El seguimiento
de siete días comienza con esa activación. En Security Events, filtrar por
la regla y correlacionar con 429 del apex, límites de aplicación y monitores.
Deshabilitar sólo esta regla ante falsos positivos que afecten envíos.

Se activó **AIPG - HTTP 429** mediante Custom Analytics, usando el dataset
HTTP de la alerta 5xx, con filtro exclusivo del apex y estado 429,
evaluación de un minuto y aviso desde un evento en esa ventana. Se
verificaron los dos destinos de correo heredados de 5xx y la permanencia de
las cuatro políticas anteriores. La entrega al buzón sigue sin verificarse.
Correlacionar cada aviso con Security Events y resultados del Worker antes
de atribuirlo a WAF, aplicación o cuota. No se verificó una alerta nativa
para la cuota diaria UTC. Billing sigue pendiente y no bloquea el cierre.

**Frontera privada.** El build copia únicamente `/design-system/` desde la
salida del catálogo y el control de salida rechaza rutas ajenas al inventario,
enlaces simbólicos y referencias al catálogo desde documentos públicos.
El inventario observado es de 75 archivos bajo ese prefijo: un HTML, un CSS,
27 JS, 3 fuentes y 43 imágenes. Por bytes, 33 coinciden con recursos que el
sitio público ya genera independientemente, entre ellos fuentes, imágenes
y un módulo. Los 42 restantes son exclusivos. Las 75 URLs del catálogo
siguen privadas. El artefacto privado ocupa 7,9 MB sin compresión. No hace
falta mover recursos ni modificar el build.

**Prueba adicional con un solo Worker.** Se ensayó Worker-first por defecto
con excepciones para páginas públicas exactas y prefijos públicos auditados.
Fue distinta del array previo. La variante codificada del JS pasó de
307 directo a 403 del Worker desde el primer salto, y las 75 rutas
canónicas se denegaron con no-store. Las páginas públicas de muestra
siguieron directas. Una URL inexistente bajo `/images/` también quedó
directa y perdió no-store. Además, una variante con separador codificado
probada bajo ese prefijo dio un 404 directo. Limitar las excepciones a
archivos exactos no cubre los 102 archivos de `/_astro/` y las otras
rutas públicas dentro del máximo de 100 patrones. Se descarta este array.
La normalización efectiva de zona es Cloudflare con alcance incoming.
Eso ayuda a Access y WAF, pero no valida por sí mismo todas las
equivalencias con el router de Assets en el apex.

**Telemetría de preview.** Se habilitaron temporalmente trazas e
invocation logs al 100 % sólo en `traffic-selective-v101`, con consultas
redactadas y sin exportaciones. El deployment instrumentado respondió a
las sondas anónimas con 302 de Access y no-store antes del Worker, también
para consultas distintas y el JS codificado. GraphQL no devolvió series
para ese intervalo. Eso no mide invocaciones de sesiones autenticadas.
El operador ya confirmó portada y catálogo con sesión autorizada en la
preview anterior. Una sesión nueva sólo aportaría valor para emitir
solicitudes marcadas tras Access en el deployment instrumentado. Aun
así, la política global de la preview seguiría siendo distinta del
Access por ruta del apex.

**Decisión.** Conservar Worker-first global en producción y previews
ordinarias, caché nativa y `not_found_handling: "none"`. La alternativa
mínima es un entorno de prueba con el mismo Worker, normalización y
Access por ruta equivalentes al apex, autorizado por separado si se
necesita una entrada aislada adicional. Separar el catálogo no es
necesario para mantener la protección. Retirarlo del router público
mediante otro almacenamiento o servicio haría inequívoca la frontera,
pero añadiría operación de publicación, autorización y rollback, y
podría generar costos. No se propone contratarlo para v1.0.2.

DNSSEC sigue pending desde las 19:37 UTC. Los seis NS de .org carecen
de DS y ambos autoritativos Cloudflare publican DNSKEY, CDS y CDNSKEY.
Se mantiene la ventana del registrador y el diagnóstico del Bloque 1.
La reducción histórica del 71 % sigue siendo una estimación.

Referencias: [rutas de Access](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/),
[normalización](https://developers.cloudflare.com/rules/normalization/how-it-works/),
[Static Assets](https://developers.cloudflare.com/workers/static-assets/binding/) y
[telemetría de preview](https://developers.cloudflare.com/workers/previews/test-and-debug/).
