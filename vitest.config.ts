import { defineConfig } from 'vitest/config';
import path from 'node:path';

const root = path.resolve(__dirname);
export default defineConfig({
  resolve: {
    alias: {
      '@farmer/shared': path.join(root, 'packages/shared/src/index.ts'),
      '@farmer/core': path.join(root, 'packages/core/src/index.ts'),
      '@farmer/ui': path.join(root, 'packages/ui/src/index.ts'),
      '@farmer/module-vouchers/backend': path.join(root, 'modules/vouchers/backend/index.ts'),
      '@farmer/module-vouchers/frontend': path.join(root, 'modules/vouchers/frontend/index.ts'),
      '@farmer/module-suppliers/backend': path.join(root, 'modules/suppliers/backend/index.ts'),
      '@farmer/module-suppliers/frontend': path.join(root, 'modules/suppliers/frontend/index.tsx'),
    },
  },
  test: {
    include: ['packages/**/test/**/*.test.ts', 'modules/*/test/**/*.test.ts', 'apps/api/test/**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
