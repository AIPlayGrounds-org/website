# AI PlayGrounds

Repositorio: [AIPlayGrounds-org/website](https://github.com/AIPlayGrounds-org/website).

Sitio web de AI PlayGrounds: Astro estático, TypeScript strict, Tailwind CSS 4, daisyUI 5 y Anime.js 4. Cloudflare Workers sirve los assets públicos y los endpoints de formularios.

Requisitos: Node 24.22.2 (`.nvmrc`) y npm. Los formularios están deshabilitados por defecto; no se necesitan credenciales para desarrollar o ejecutar las pruebas.

```sh
nvm use
npm ci
cp -n .env.example .env
cp -n .dev.vars.example .dev.vars
npm run dev
npm run ci:check
```

Astro sirve el sitio en `http://localhost:4321/`. Para probar también la API localmente, ejecuta `npm run build` y `npm run dev:worker -- --ip 127.0.0.1`. No configures recursos de producción para pruebas locales: Wrangler puede efectuar llamadas reales si se habilitan los formularios.

El catálogo interno está disponible en [`/design-system/`](http://localhost:4321/design-system/) con `npm run dev`. Incluye tokens, ejemplos Astro y código copiable. `npm run build:catalog` lo compila en `.wrangler/catalog`; `npm run build` genera el website desplegable en `dist`. Las previews remotas muestran el website bajo [Cloudflare Access](docs/deployment/access.md).

Workers Builds genera previews privadas para ramas de trabajo. Solicita acceso
al administrador: se utiliza Cloudflare Access con One-Time PIN por correo.
Las previews no tienen credenciales productivas y mantienen los formularios
deshabilitados. Consulta [deployment](docs/deployment/README.md).

La sección [`Motion`](http://localhost:4321/design-system/#motion) documenta previews reales y patrones experimentales. Anime.js v4 ejecuta la animación avanzada desde `src/motion/`; el feedback sencillo sigue en CSS. Consulta la [guía de movimiento](docs/implementation/motion-system.md) para añadir patrones o actualizar la dependencia.

- [Reglas para agentes](AGENTS.md)
- [Contribución](CONTRIBUTING.md)
- [Deployment y recuperación](docs/deployment/README.md)
- [Monitorización y alertas](docs/deployment/monitoring.md)
- [Variables y secretos](docs/deployment/variables.md)
- [Cloudflare Access](docs/deployment/access.md)
- [Sistema visual y tokens](DESIGN.md)
- [Arquitectura técnica](docs/implementation/technical-architecture.md)
- [Analítica del website](docs/implementation/website-analytics.md)
- [Migración a daisyUI 5](docs/implementation/design-system-migration.md)
