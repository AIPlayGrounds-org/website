# Routing de Static Assets y catálogo local

En v1.0.3, `run_worker_first: true` anteponía el Worker a los assets.
Astro compilaba el catálogo por separado y copiaba su subárbol a `dist`.
Access y el JWT del Worker protegían tanto los ejemplos exclusivos como
las copias de assets compartidos bajo ese prefijo. Los [resultados históricos](../security/closure.md)
siguen vigentes como registro de las pruebas sobre esa arquitectura.

El candidato mantiene un Worker y un directorio de despliegue, `dist`.
`npm run dev` sirve el catálogo en `/design-system/` y
`npm run build:catalog` lo compila en `.wrangler/catalog`. CI ejecuta ambos
builds, valida las reglas del Design System y audita el sitio y el bundle.
El catálogo usa su propio directorio público, actualmente vacío. La lista
permitida de salida rechaza el antiguo prefijo, rutas de documentación y
tipos no aprobados. La inspección de contenido detecta referencias al
catálogo y marcadores de sus demos incluso en rutas públicas.

La comparación SHA-256 de ambos builds encontró 75 archivos en el catálogo.
Hay 42 exclusivos: 1 HTML, 1 CSS, 26 módulos JavaScript y 13 imágenes
(12 WebP y 1 PNG). Otros 33 tienen contrapartidas con bytes
idénticos generadas independientemente por el website. Las 75 rutas del
catálogo quedan fuera de `dist`. Los componentes y las fuentes de los
recursos siguen en Git.

## Routing y controles

| Solicitud | Tratamiento |
| --- | --- |
| HTML existente, imágenes, SVG externo, CSS, JS, fuentes, sitemap y robots | Static Assets primero. Astro conserva las rutas con barra final. |
| `/api` y `/api/*` | Worker primero. Disponibilidad, formularios, método, validación, Turnstile, límites IP/email, Google Sheets y Resend conservan sus contratos. |
| Archivo o página inexistente | Con `not_found_handling: none`, el Worker delega a `ASSETS` y conserva el 404 con cabeceras base y `no-store`. Sigue consumiendo una invocación. |
| Catálogo histórico | Conserva las aplicaciones Access y los ajustes remotos de rollback. Las versiones anteriores conservan su validador JWT. |

La base de seguridad y la CSP Report-Only del HTML se generan en
`_headers`. El HTML revalida y los archivos fingerprinted en `/_astro/`
son inmutables durante un año. Los assets públicos sin fingerprint
conservan la revalidación de Static Assets. Las APIs conservan
`no-store` y `noindex, nofollow`. En Workers Builds de preview esas dos
cabeceras se generan también para los assets directos. Los flags públicos
y runtime de formularios permanecen deshabilitados en previews y se mantiene
el requisito de aislamiento de secretos, bindings, analítica y datos.
HTTPS, HSTS, normalización y las reglas WAF se administran en la zona.
El Worker candidato retira la verificación JWT exclusiva del catálogo.
El ensayo histórico con `404-page` perdió `no-store` y CSP en la URL
inexistente, por lo que se mantiene el fallback existente.
[Routing y 404 en Cloudflare](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/).

## Resistencia al abuso y coste

Cloudflare documenta solicitudes a Static Assets gratuitas e ilimitadas
y sin cobro por transferencia de esos assets. El tráfico servido
directamente no emplea CPU del Worker ni genera llamadas a terceros.
En Workers Free la cuota de cómputo de 100.000 solicitudes diarias es de
cuenta y se reinicia a medianoche UTC. Cloudflare documenta 429 para rutas
Worker-first selectivas al agotar la cuota y Error 1027 para el límite
general del Worker. El contenido estático existente debería seguir
disponible sin cómputo. Las APIs y el fallback de 404 quedan expuestos
al límite. En Workers Paid se miden por separado invocaciones y CPU.
Turnstile, Sheets y Resend tienen sus propios límites y consumo.
Las solicitudes a rutas inexistentes, a disponibilidad y a APIs siguen
siendo vectores de consumo del Worker. Los límites de los formularios
reducen el consumo aguas abajo y no evitan la invocación inicial.
[Facturación de assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/),
[precios](https://developers.cloudflare.com/workers/platform/pricing/),
[límites](https://developers.cloudflare.com/workers/platform/limits/).

Cloudflare ofrece alertas de presupuesto, alertas de gasto por correo y
límites de gasto por producto para Workers y Durable Objects. El límite
de Workers se aplica al producto en la cuenta y puede interrumpir
operaciones. Billing devolvió 403 por falta de Billing Read. El plan
Workers efectivo, el gasto agregado y las políticas activas siguen
pendientes de confirmación. No se cambiaron planes, límites ni alertas.
[Controles de gasto](https://developers.cloudflare.com/billing/manage/spend-management/).

Entre el 10 y el 17 de diciembre se registraron 32.144 invocaciones y
22.841 solicitudes de edge potencialmente elegibles. En el modelo
uno a uno, quedarían 9.303 invocaciones semanales, una reducción cercana
al 71,1 %. Son conjuntos adaptativos de poblaciones diferentes. Se
observó localmente la separación de routing. La reducción en producción
se medirá después del despliegue. [Baseline](../security/block-2.md).

## Verificación y ventana coordinada

El smoke de Wrangler local añadió una marca temporal en las respuestas
del Worker. Portada, HTML canónico, variantes con redirect, imagen con
query, SVG, CSS, JavaScript, fuente, sitemap y robots omitieron ese
handler. Las APIs desconocidas respondieron 404, los tres endpoints de
disponibilidad respondieron 503 con configuración local de preview, y
los misses públicos y del catálogo respondieron 404 con `no-store`.
La redirección de una ruta pública sin barra puede emitirse antes de
aplicar las reglas por archivo. Comprueba ambos saltos durante la
publicación. Estas observaciones corresponden al runtime local.

El apex todavía redirige el catálogo a Access. Los aliases de las dos
versiones de producción más recientes y el alias histórico
`traffic-selective-v101` devolvieron 302 al consultar el catálogo sin
sesión. El host base de workers.dev devolvió 404. El MCP confirma las dos
aplicaciones Access y las URLs de versión habilitadas. La muestra anónima
no cubre todas las versiones retenidas ni valida su contenido autenticado.
Conserva las versiones y sus protecciones.

1. Con la autorización conjunta, abre el PR y verifica `quality`.
   En la preview de Workers Builds, confirma Access para el host completo,
   ausencia del catálogo, headers y las tres respuestas de disponibilidad
   503. Inspecciona Previews Base para confirmar el aislamiento.
2. Registra la versión estable activa antes del squash a `main`. Comprueba
   el commit y la versión publicados por Workers Builds. Haz un smoke acotado
   en apex, sin enviar formularios. Incluye HTTP→HTTPS, HSTS, canonical y
   alias con query, CSP, ETag/304, 404 público y de API, disponibilidad y
   rutas históricas. Un 302 de Access no acredita qué capa atendió el recurso.
3. Correlaciona en Analytics conteos positivos de solicitudes por capa
   y ventana con métricas de invocación del Worker. Comprueba que el tráfico
   API de control figura en el dataset de cómputo y compara periodos
   equivalentes, con su muestreo y denominadores. La falta de logs por sí
   sola no acredita entrega directa. Usa el apex para validar diferencias
   de normalización que Access de preview oculte.
4. Detén el release si falla el build o el smoke, surge contenido del
   catálogo, fallan Access o disponibilidad, o se pierden cabeceras de
   seguridad en respuestas finales. Ante una regresión activa, restaura
   la versión estable registrada siguiendo el [procedimiento de recuperación](README.md).
   Confirma que la versión restaurada y Access vuelven a proteger el
   catálogo y revierte el cambio por PR. Etiqueta v1.0.4 después de verificar
   el despliegue y registra la versión de Cloudflare en el release.
