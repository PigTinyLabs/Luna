import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const removeCrossoriginPlugin = () => {
  return {
    name: 'remove-crossorigin',
    transformIndexHtml(html: string) {
      return html.replace(/ crossorigin/g, '');
    },
  };
};

const isTauriBuild = Boolean(process.env.TAURI_ENV_PLATFORM);

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/Luna/' : './',
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2021',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules\/(react|react-dom|react-router|react-router-dom)\//,
              priority: 20,
            },
            {
              name: 'motion',
              test: /node_modules\/framer-motion\//,
              priority: 15,
            },
            {
              name: 'icons',
              test: /node_modules\/lucide-react\//,
              priority: 15,
            },
            {
              name: 'date',
              test: /node_modules\/date-fns\//,
              priority: 15,
            },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    removeCrossoriginPlugin(),
    ...(!isTauriBuild
      ? [
          VitePWA({
            registerType: 'autoUpdate',
            devOptions: {
              enabled: false,
            },
            manifest: {
              name: 'Luna',
              short_name: 'Luna',
              description: 'Luna Tracker App',
              theme_color: '#f5f6fa',
              background_color: '#f5f6fa',
              display: 'standalone',
              icons: [
                {
                  src: 'pwa-192x192.png',
                  sizes: '192x192',
                  type: 'image/png',
                },
                {
                  src: 'pwa-512x512.png',
                  sizes: '512x512',
                  type: 'image/png',
                },
                {
                  src: 'maskable-icon-512x512.png',
                  sizes: '512x512',
                  type: 'image/png',
                  purpose: 'maskable',
                },
              ],
            },
          }),
        ]
      : []),
  ],
});
