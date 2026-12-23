# Resiliencia económica de AI PlayGrounds

## Arquitectura y decisión sobre 404

Producción parte de v1.0.4. Static Assets resuelve los archivos conocidos y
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

## Ventana de publicación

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
