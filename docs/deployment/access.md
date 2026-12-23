# Cloudflare Access

Estado: Zero Trust está habilitado y existen aplicaciones Access separadas para
`/design-system` y las previews del Worker. Ambas usan One-Time PIN, sesiones
de 24 horas y la política reutilizable Allow del grupo **AI PlayGrounds
Developers**, inicialmente limitado a `edhutech@proton.me`. No hay bypass
público. Las previews automáticas están habilitadas mediante Workers Builds
con la aplicación Access específica del Worker.

Desde v1.0.3 y versiones anteriores que contienen el catálogo, Access
protege sus URLs y el Worker valida el JWT antes de entregar los archivos.
El nuevo build excluye el catálogo y el Worker actual prescinde de ese
validador. Conserva ambas aplicaciones Access para las previews activas y
para el rollback de versiones anteriores.

Para agregar o retirar desarrolladores, edita los correos explícitos del grupo
en Zero Trust > Access > Access Groups. No es necesario cambiar el código.
Solicita acceso a la persona administradora y nunca compartas códigos o tokens.

En una preview nueva, verifica la denegación anónima del sitio y sus assets.
Tras autenticarte, comprueba que no se entrega el catálogo, que los tres
endpoints de disponibilidad responden 503 y que el sitio muestra los
formularios deshabilitados.

El acceso local sigue funcionando en `http://localhost:4321/design-system/`.
La recuperación administrativa se realiza desde el dashboard
de Cloudflare con una cuenta administradora autorizada; nunca compartas códigos
ni tokens. Verifica login autorizado y denegación con otra identidad; no
consideres completada la prueba hasta introducir el código recibido.
