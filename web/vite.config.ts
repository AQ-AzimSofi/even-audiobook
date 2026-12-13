import { defineConfig } from 'vite';

const SERVER = 'http://localhost:8787';

export default defineConfig({
  build: { target: 'es2022' },
  server: {
    proxy: {
      '/api': SERVER,
      '/ws': { target: SERVER, ws: true },
    },
  },
});
