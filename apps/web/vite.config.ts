import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@farmer/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
      '@farmer/ui': fileURLToPath(new URL('../../packages/ui/src/index.ts', import.meta.url)),
      '@farmer/module-vouchers/frontend': fileURLToPath(new URL('../../modules/vouchers/frontend/index.tsx', import.meta.url)),
      '@farmer/module-suppliers/frontend': fileURLToPath(new URL('../../modules/suppliers/frontend/index.tsx', import.meta.url)),
    },
  },
  server: { host: true, port: 5173, allowedHosts: ['e2e-web', 'localhost', '127.0.0.1'], proxy: { '/api': { target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3000', changeOrigin: true } } },
});
