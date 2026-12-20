import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Em desenvolvimento, a API roda em outra porta; o proxy evita CORS e funciona com SSE.
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: true } },
  },
});
