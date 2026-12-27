import { defineConfig } from 'vite';

export default defineConfig({
  root: 'webapp',
  base: '',
  oxc: {
    jsx: { runtime: 'automatic', importSource: 'preact' }
  },
  server: {
    host: '127.0.0.1',
    port: 5173
  },
  build: {
    outDir: '../www',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 900
  }
});
