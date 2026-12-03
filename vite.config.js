import { defineConfig } from 'vite';

export default defineConfig({ base: '/caption-lab/', build: { target: 'es2022', chunkSizeWarningLimit: 900 } });
