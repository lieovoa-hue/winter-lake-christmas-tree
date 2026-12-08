import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: {
    target: 'es2020',
    assetsInlineLimit: mode === 'single' ? 100000000 : 2000000,
    cssCodeSplit: false,
  },
  server: {
    port: 5178,
  },
}));
