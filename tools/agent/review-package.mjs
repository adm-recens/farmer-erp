#!/usr/bin/env node
// Host-agnostic review package generator. Run inside node container:
// docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/review-package.mjs <BASE> <HEAD>
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

function fail(message) {
  console.error(`review-package: ${message}`);
  process.exit(1);
}
const [, , base, head = 'HEAD'] = process.argv;
if (!base) fail('usage: review-package.mjs <BASE> [HEAD]');

function git(args, allowFailure = false) {
  const result = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) {
    if (allowFailure) return '';
    fail(`git ${args.join(' ')} failed: ${result.stderr || result.stdout}`);
  }
  return result.stdout;
}

const root = git(['rev-parse', '--show-toplevel']).trim();
const fullBase = git(['rev-parse', base]).trim();
const fullHead = git(['rev-parse', head]).trim();
const shortBase = fullBase.slice(0, 7);
const shortHead = fullHead.slice(0, 7);
const dir = path.join(root, 'docs', 'execution', 'reviews', 'packages');
mkdirSync(dir, { recursive: true });
const outFile = path.join(dir, `${shortBase}..${shortHead}.md`);

const commits = git(['log', '--oneline', `${fullBase}..${fullHead}`]);
const stat = git(['diff', '--stat', `${fullBase}..${fullHead}`]);
const diff = git(['diff', '-U10', `${fullBase}..${fullHead}`]);
const content = [
  `# Review package ${shortBase}..${shortHead}`,
  '',
  `- Base: ${fullBase}`,
  `- Head: ${fullHead}`,
  '',
  '## Commits',
  '',
  '```text',
  commits.trimEnd(),
  '```',
  '',
  '## Diff stat',
  '',
  '```text',
  stat.trimEnd(),
  '```',
  '',
  '## Diff',
  '',
  '```diff',
  diff.trimEnd(),
  '```',
  '',
].join('\n');

writeFileSync(outFile, content, 'utf8');
console.log(outFile);
