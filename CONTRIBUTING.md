# Contribuir

Usa Node 24.22.2 y npm. Instala con `npm ci` y consulta el README para iniciar
Astro y el Worker. Copia los ejemplos locales sin sobrescribir archivos existentes;
no compartas secretos ni uses integraciones productivas para pruebas.
El repositorio es `https://github.com/AIPlayGrounds-org/website`.

```bash
git switch main
git pull --ff-only
git switch -c feat/descripcion-breve
npm ci
npm run ci:check
git add <archivos-revisados>
git commit -m "feat: describe el cambio"
git push -u origin feat/descripcion-breve
gh pr create --base main
```

Usa `feat/`, `fix/`, `refactor/`, `docs/` o `chore/`; los commits siguen
Conventional Commits (`feat`, `fix`, `docs`, `refactor`, `test`, `ci`, `build`
o `chore`). Revisa archivos y secretos antes de versionar. No hagas force push.

El PR debe superar el job `quality` de GitHub Actions, resolver conversaciones
y revisarse en la preview privada cuando esté disponible. Integra con squash
and merge; GitHub elimina automáticamente la rama integrada. Actualmente no se
exige una aprobación independiente; cuando haya más mantenedores, configura
aprobaciones obligatorias y, si corresponde, CODEOWNERS en la protección de
`main`. No desplegar directamente desde ramas de trabajo.

El catálogo y las reglas del Design System están en `DESIGN.md` y `AGENTS.md`.
Consulta el [estado de deployment](docs/deployment/README.md) antes de operar
Cloudflare: Workers Builds despliega `main` y genera previews de ramas con
Access. Solicita al administrador que añada tu correo al grupo de desarrolladores;
recibirás un One-Time PIN. Nunca pruebes envíos reales desde una preview.
Consulta el catálogo en `/design-system/` con `npm run dev`. El build
independiente `npm run build:catalog` forma parte de CI y queda fuera del
directorio desplegable.
