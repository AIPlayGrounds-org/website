# Historial de cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y versiones [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

## [1.0.5] - 2026-12-23

- Entrega directa de 404 desde Static Assets con revalidación, ETag y cabeceras conservadas.
- Baseline económico y procedimiento para campañas y eventos masivos.

## [1.0.4] - 2026-12-23

- El catálogo del Design System se compila y consulta localmente. CI audita su exclusión del artefacto desplegable.
- Static Assets entrega los archivos públicos existentes. El Worker atiende las APIs y conserva el tratamiento de rutas inexistentes.

## [1.0.3] - 2026-12-18

### Seguridad

- Acuses de formularios limitados a confirmar la recepción.
- Controles de integridad y aislamiento en herramientas de mantenimiento.
- Respaldo programado desde la rama principal y cabeceras del Worker en errores.

## [1.0.2] - 2026-12-17

### Seguridad

- Rate limiting provisional de edge para los tres endpoints de envío y alerta
  nativa para HTTP 429 en el apex.
- Procedimiento de contención, rollback y seguimiento de cuota. Producción
  conserva un solo Worker, Worker-first global y la política de caché vigente.
  El routing selectivo queda aplazado.

## [1.0.1] - 2026-12-17

### Seguridad

- Validación temprana del UUID de formularios y cobertura de respuestas privadas
  con JWT, noindex y no-store. La reconciliación conserva el UUID.
- Cabeceras base y política CSP Report-Only con hashes por documento. El routing
  global del Worker y el aislamiento de previews se conservan.
- Caché immutable para recursos con fingerprint verificado en el build y
  revalidación de HTML público.
- Baseline de seguridad reutilizable, evidencia de validación y condiciones de
  revisión para las excepciones temporales.

## [1.0.0] - 2026-12-02

### Añadido

- Primera versión estable del website institucional con contenido versionado,
  diseño responsive y secciones de AI Labs e Investigación, AI Academy,
  comunidad y eventos.
- Design System y Motion System reutilizables, con catálogo interno protegido.
- Formularios institucionales con Turnstile y conexión a Google Sheets y Resend;
  consentimiento y adaptadores de analítica sujetos a su configuración.
- Sitemap, metadatos y controles de indexación para el contenido público.
- Despliegue automatizado mediante GitHub Actions y Cloudflare Workers Builds,
  previews aisladas y protegidas con Access, monitorización y procedimientos
  de recuperación y respaldo del repositorio.
- Validaciones automatizadas de contenido, accesibilidad técnica, sistemas de
  diseño y movimiento, build y salida, además de las mejoras de calidad de la
  etapa 11.

### Limitaciones conocidas

- Quedan pendientes la comprobación de Safari en dispositivo físico y una
  cobertura completa con lectores de pantalla. No se acredita conformidad
  WCAG 2.2 AA completa.
- Los Core Web Vitals de campo se revisarán con las herramientas existentes
  cuando haya tráfico representativo.
- El administrador gestiona los asuntos legales independientemente y confirma
  que los formularios ya fueron validados. No se acredita cumplimiento legal.
