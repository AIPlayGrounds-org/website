import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://aiplaygrounds.org',
  srcDir: './src/design-system',
  publicDir: './src/design-system/public',
  outDir: './.wrangler/catalog',
  trailingSlash: 'always',
  build: { format: 'directory', assets: 'design-system/_astro' },
  vite: { plugins: [tailwindcss()] },
  integrations: [
    {
      name: 'local-design-system',
      hooks: {
        'astro:config:setup': ({ injectRoute }) => {
          injectRoute({
            pattern: '/design-system',
            entrypoint: new URL(
              './src/design-system/Gallery.astro',
              import.meta.url,
            ),
          });
        },
      },
    },
  ],
});
