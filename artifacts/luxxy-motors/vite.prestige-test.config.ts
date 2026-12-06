import path from 'node:path';
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';

export default mergeConfig(base, defineConfig({
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/prestige-test/public'),
    rollupOptions: { input: path.resolve(import.meta.dirname, 'preview/prestige-showroom.html') },
  },
}));
