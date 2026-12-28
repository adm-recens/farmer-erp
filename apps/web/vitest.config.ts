import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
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
  test: { environment: 'jsdom', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'], setupFiles: ['src/test/setup.ts'], globals: false },
});
