import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const tsconfig = JSON.parse(readFileSync(path.join(root, 'tsconfig.base.json'), 'utf8'));
const paths = tsconfig.compilerOptions.paths;
const entry = process.env.BUILD_ENTRY ?? 'src/server.ts';
const outfile = process.env.BUILD_OUTFILE ?? 'dist/server.js';
await build({
  entryPoints: [entry],
  bundle: true, platform: 'node', format: 'esm', target: 'node20',
  outfile, sourcemap: true, logLevel: 'info',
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
