# Deployment y recuperación

Consulta [monitorización y alertas](monitoring.md) para disponibilidad,
observabilidad, cuotas y respuesta a incidentes.
Consulta [seguridad E1](../security/e1.md) para la redirección del dominio y
la validación de la cadena de suministro.

## Estado real

El Worker `aiplaygrounds-website` sirve https://aiplaygrounds.org. El
repositorio `AIPlayGrounds-org/website` fue renombrado desde `app-aiplaygrounds`.
La versión manual anterior `4fd4fa22-5f88-48ca-83f2-67e9306f1560` es una
referencia de recuperación; no se ha establecido su correspondencia con un
commit. Access protege el [catálogo](https://aiplaygrounds.org/design-system/)
y las previews; Astro local sirve el catálogo sin autenticación.

Flujo: rama temporal → PR → GitHub Actions `quality` y preview privada
→ squash a `main` → Workers Builds → Worker y dominio existentes. No hay
staging. GitHub Actions no despliega. `quality` ejecuta `npm run ci:check` con
Node de `.nvmrc`; el comando incluye lint, formato, Astro, tipos del Worker,
contenido, Design System, tests con mocks, build, dry-run y auditoría de salida.
El dry-run no verifica configuración remota.

## Cloudflare Workers Builds

Configuración comunicada por el administrador: rama de producción `main`, raíz
`/`, Node 24.22.2, caché de build habilitada y token
`aiplaygrounds-production-builds`. El comando de build es `npm run ci:check`
(incluye `npm run build`) y el comando de deployment es
`npx wrangler deploy --keep-vars`. Los builds de preview usan una configuración
separada, con `npm run ci:check` y `npx wrangler preview`.
Workers Builds instala dependencias desde el lockfile; GitHub Actions ejecuta
`npm ci`. Un fallo del build impide el deployment.

El flag `--keep-vars` conserva variables administradas remotamente; los secretos
se conservan en despliegues normales. Antes de cambios de configuración, revisa
rutas, bindings, límites y colisiones de variables sin imprimir secretos. Tras
cada merge, consulta **Workers & Pages → aiplaygrounds-website → Builds** y
comprueba el commit, resultado del build y versión desplegada. GitHub Actions
no realiza deployments.

El sitemap se genera como `/sitemap-index.xml` y `/sitemap-0.xml` con la
integración oficial de Astro; `robots.txt` anuncia el índice. El catálogo se
compila por separado y se incorpora al mismo deployment bajo `/design-system/`,
fuera del sitemap y de la navegación pública.
El detalle de canonical, metadatos sociales, imágenes y exclusiones está en
[SEO e indexación](../implementation/seo-indexacion.md).

`npm run build` ejecuta primero `astro.config.mjs` y luego
`astro.catalog.config.mjs`. El segundo genera los ejemplos y las plantillas de
variantes a partir de los componentes Astro. `src/design-system/gallery.ts`
lee la selección de la URL y actualiza el ejemplo y el código copiable en el
navegador sin solicitar un nuevo render. La auditoría de salida comprueba que
las rutas públicas no incluyan el catálogo ni sus módulos.

Workers Previews (`wrangler preview`, no Version URLs) tienen configuración
`previews` aislada. Los flags públicos y runtime de formularios son falsos y no
se configuran secretos ni recursos productivos o de analítica. Access protege
todo el Worker en modo preview, sin proteger la producción completa. El enlace
estable de la rama y los enlaces de deployments individuales se muestran en
Workers & Pages > aiplaygrounds-website > Builds/Previews y en el PR cuando
Cloudflare publica el comentario. Solicita acceso al administrador.

Al borrar una rama, Workers Builds tiene `auto_delete` habilitado para su
preview. Para una limpieza manual, identifica primero el nombre exacto y usa
`npx wrangler preview delete --name <nombre>`, comprobando la confirmación.
La eliminación retira la preview y sus deployments; nunca la confundas con un
deployment de producción. Ver [Access](access.md) y [variables](variables.md).

## Recuperación

1. Identifica cuenta y Worker: `npx wrangler whoami` y
   `npx wrangler deployments list`. Guarda la versión estable identificada.
2. Revisa `npx wrangler rollback --help` y ejecuta el rollback de esa versión
   únicamente ante un incidente. Puede restaurar configuración anterior;
   comprueba flags, secretos, rutas y protección Access después del cambio.
3. Revierte el cambio en Git mediante un PR (`git revert <commit>`); no uses
   force push. Detén o corrige el trigger de Builds antes de que vuelva a
   publicar el commit defectuoso.
4. Verifica dominio, privacidad, assets, endpoints de disponibilidad y Access.
   Para una emergencia de formularios desactiva los tres flags runtime en
   Cloudflare y verifica respuestas 503; después fija los tres flags públicos y
   runtime en `false` en la configuración fuente y despliega por PR. Un cambio
   remoto de variables puede crear un deployment; comprueba siempre la versión.

## Versiones

El flujo es rama de desarrollo → PR → checks → merge en `main` → deployment
automático → release cuando corresponda. No todos los despliegues requieren un
GitHub Release. Mantén `CHANGELOG.md` y usa SemVer: MAJOR para incompatibilidades,
MINOR para funciones y PATCH para correcciones.

Publica una versión estable tras comprobar la estabilidad técnica, los checks
requeridos y el deployment del commit integrado. Crea un tag anotado sobre ese
commit, súbelo y publica el GitHub Release; registra el commit y la versión de
Cloudflare en las notas. Los asuntos legales los gestiona independientemente el
administrador y no condicionan el release técnico. El administrador confirma que
los formularios ya fueron validados y no exige nuevas pruebas para el release.
Esta decisión no acredita cumplimiento legal.
