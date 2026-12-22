#!/usr/bin/env node
// Extracts tasks from a plan doc into self-contained packets under docs/execution/tasks/.
// Run inside node container:
// docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/build-packets.mjs 01
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const plansDir = path.join(root, 'docs', 'superpowers', 'plans');
const tasksDir = path.join(root, 'docs', 'execution', 'tasks');
const planArg = process.argv[2];
if (!planArg) {
  console.error('build-packets: usage: build-packets.mjs <planNumber e.g. 01>');
  process.exit(1);
}
const planNumber = planArg.padStart(2, '0');
const planFile = readdirSync(plansDir).find((f) => f.startsWith(`2026-12-22-${planNumber}-`) || f.startsWith(`-${planNumber}-`) || f.includes(`-${planNumber}-`));
if (!planFile) {
  console.error(`build-packets: no plan file found for plan ${planNumber}`);
  process.exit(1);
}
const planPath = path.join(plansDir, planFile);
const lines = readFileSync(planPath, 'utf8').split(/\r?\n/);

const taskStarts = [];
lines.forEach((line, i) => {
  if (/^### Task \d+:/.test(line)) taskStarts.push(i);
});
if (taskStarts.length === 0) {
  console.error('build-packets: no "### Task N:" headings found');
  process.exit(1);
}
const sharedStart = lines.findIndex((l) => l.startsWith('## Global Constraints'));
if (sharedStart < 0) {
  console.error('build-packets: no "## Global Constraints" section found');
  process.exit(1);
}
const sharedEnd = taskStarts[0];
const sharedBlock = lines.slice(sharedStart, sharedEnd).join('\n').replace(/\n---\s*$/, '').trimEnd();
let acceptanceEnd = lines.findIndex((l, i) => i > taskStarts[taskStarts.length - 1] && /^## Plan \d+ Acceptance Checklist/.test(l));
if (acceptanceEnd < 0) acceptanceEnd = lines.length;
const acceptanceBlock = lines.slice(acceptanceEnd).join('\n').trimEnd();

const state = JSON.parse(readFileSync(path.join(root, 'docs', 'execution', 'state.json'), 'utf8'));
mkdirSync(tasksDir, { recursive: true });
const summary = [];

for (let idx = 0; idx < taskStarts.length; idx += 1) {
  const start = taskStarts[idx];
  const end = idx + 1 < taskStarts.length ? taskStarts[idx + 1] : acceptanceEnd;
  const heading = lines[start];
  const match = /^### Task (\d+):\s*(.*)$/.exec(heading);
  const taskNum = Number(match[1]);
  const title = match[2].trim();
  const id = `P${Number(planNumber)}-T${String(taskNum).padStart(2, '0')}`;
  const body = lines.slice(start, end).join('\n').replace(/\n---\s*$/, '').trimEnd();
  const deps = state.tasks[id]?.dependsOn ?? [];
  const relPlan = path.relative(root, planPath).replace(/\\/g, '/');
  const packet = [
    `# Task Packet ${id} — ${title}`,
    '',
    `- **Plan:** \`${relPlan}\` (Task ${taskNum})`,
    `- **State:** authoritative status in \`docs/execution/state.json\` (never edit state in implementer sessions)`,
    `- **Branch:** \`build/v1\``,
    `- **Depends on:** ${deps.length ? deps.join(', ') : 'none'}`,
    '',
    '## Shared Plan Context (Global Constraints & Interfaces)',
    '',
    sharedBlock,
    '',
    '---',
    '',
    '## Task Requirements (from plan)',
    '',
    body,
    '',
    '---',
    '',
    '## Execution Contract',
    '',
    `- Read \`AGENTS.md\` and \`docs/execution/PROTOCOL.md\` before editing.`,
    `- Allowed edits: files named above + \`docs/execution/tasks/${id}.report.md\`.`,
    `- Implement test-first, run packet verification commands via Docker Compose, commit with message ending \`[${id}]\`.`,
    `- Do not edit state.json, plans, spec, or reviews.`,
    `- Write full report to \`docs/execution/tasks/${id}.report.md\` using the Implementer Contract template in PROTOCOL.md and return only status, commits, one-line test summary, concerns.`,
    `- If a requirement is ambiguous or conflicts with spec/plan, stop and return NEEDS_CONTEXT/BLOCKED; record via controller in decisions.md.`,
    '',
    '## Plan-Level Acceptance Context (reference only; final task in plan runs verification)',
    '',
    acceptanceBlock,
    '',
  ].join('\n');
  const outFile = path.join(tasksDir, `${id}.md`);
  writeFileSync(outFile, packet, 'utf8');
  summary.push(`${id}: ${title}`);
}
console.log(`Wrote ${summary.length} packets from ${planFile}`);
for (const s of summary) console.log(`- ${s}`);
