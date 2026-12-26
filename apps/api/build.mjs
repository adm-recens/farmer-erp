import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const tsconfig = JSON.parse(readFileSync(path.join(root, 'tsconfig.base.json'), 'utf8'));
const paths = tsconfig.compilerOptions.paths;
await build({
  entryPoints: ['src/server.ts'],
  bundle: true, platform: 'node', format: 'esm', target: 'node20',
  outfile: 'dist/server.js', sourcemap: true, logLevel: 'info',
  plugins: [{
    name: 'workspace-and-externals',
    setup(b) {
      b.onResolve({ filter: /^[^./]/ }, (args) => {
        const target = paths[args.path]?.[0];
        if (target) return { path: path.join(root, target) };
        return { path: args.path, external: true };
      });
    },
  }],
});
