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
