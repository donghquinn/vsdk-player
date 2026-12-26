import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// <script src=".../vsdk-player.min.js"> build for pages without a bundler.
export default defineConfig({
  build: {
    copyPublicDir: false,
    emptyOutDir: false, // runs after the library build into the same dist/
    lib: {
      entry: fileURLToPath(new URL('./src/standalone.js', import.meta.url)),
      name: 'VsdkPlayer',
      formats: ['iife'],
      fileName: () => 'vsdk-player.min.js',
    },
  },
});
