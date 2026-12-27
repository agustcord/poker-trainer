import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'fonts/*.woff2', 'avatars/*.webp', 'sounds/*.wav', 'cards/*.svg'],
      manifest: {
        name: 'Kicker — Entrenador de Póker',
        short_name: 'Kicker',
        description: 'Entrenador de póker local-first en español con mesa y coach en vivo',
        lang: 'es',
        display: 'standalone',
        start_url: './',
        background_color: '#0b1210',
        theme_color: '#0b1210',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,json,png,webp,wav,webmanifest,woff2}'],
        maximumFileSizeToCacheInBytes: 8388608,
        navigateFallback: 'index.html',
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
  },
});
