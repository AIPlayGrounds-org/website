import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://aiplaygrounds.org',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    sitemap({
      filter: (page) =>
        !/^\/(?:design-system|inicio-atlas|404(?:\.html)?)(?:\/|$)/.test(
          new URL(page).pathname,
        ),
    }),
    {
      name: 'internal-design-system',
      hooks: {
        'astro:config:setup': ({ command, injectRoute }) => {
          if (command === 'dev') {
            injectRoute({
              pattern: '/design-system',
              entrypoint: new URL(
                './src/design-system/Gallery.astro',
                import.meta.url,
              ),
            });
          }
        },
      },
    },
  ],
  vite: {
    plugins: [tailwindcss()],
    // Lazy demos use additional ESM subpaths; avoid dev-only re-optimization
    // invalidating earlier imports while a preview is open.
    optimizeDeps: { exclude: ['animejs'] },
  },
});
