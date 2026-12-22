#!/usr/bin/env node
// Validates docs/execution/state.json. Run inside node container:
// docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/validate-state.mjs
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const statePath = path.join(root, 'docs', 'execution', 'state.json');
const errors = [];

if (!existsSync(statePath)) {
  console.error('validate-state: docs/execution/state.json missing');
  process.exit(1);
}
let state;
try {
  state = JSON.parse(readFileSync(statePath, 'utf8'));
} catch (err) {
  console.error(`validate-state: invalid JSON: ${err.message}`);
  process.exit(1);
}

const statuses = new Set(['pending', 'in_progress', 'implemented', 'changes_requested', 'blocked', 'done']);
if (state.schemaVersion !== 1) errors.push('schemaVersion must be 1');
if (typeof state.project !== 'string' || !state.project) errors.push('project missing');
if (typeof state.branch !== 'string' || !state.branch) errors.push('branch missing');
if (!Array.isArray(state.taskOrder) || state.taskOrder.length === 0) errors.push('taskOrder must be non-empty array');
if (!state.tasks || typeof state.tasks !== 'object') errors.push('tasks object missing');

const tasks = state.tasks ?? {};
const ids = Object.keys(tasks);
const order = Array.isArray(state.taskOrder) ? state.taskOrder : [];
if (new Set(order).size !== order.length) errors.push('taskOrder has duplicates');
for (const id of ids) if (!order.includes(id)) errors.push(`task ${id} not present in taskOrder`);
for (const id of order) if (!tasks[id]) errors.push(`taskOrder references unknown task ${id}`);

const inProgress = [];
for (const [id, task] of Object.entries(tasks)) {
  if (!statuses.has(task.status)) errors.push(`${id}: invalid status ${task.status}`);
  if (task.status === 'in_progress') inProgress.push(id);
  if (!Array.isArray(task.dependsOn)) errors.push(`${id}: dependsOn must be array`);
  for (const dep of task.dependsOn ?? []) {
    if (!tasks[dep]) errors.push(`${id}: unknown dependency ${dep}`);
  }
  if (task.status === 'done') {
    if (!task.implementedCommit) errors.push(`${id}: done requires implementedCommit`);
    if (!task.reviewedCommit) errors.push(`${id}: done requires reviewedCommit`);
    if (!task.review) errors.push(`${id}: done requires review file`);
    if (!task.verification || task.verification.exitCode !== 0) errors.push(`${id}: done requires verification exitCode 0`);
  }
  if (task.status !== 'pending' && !task.packet) errors.push(`${id}: non-pending task requires packet path`);
}
if (inProgress.length > 1) errors.push(`more than one in_progress task: ${inProgress.join(', ')}`);
if (state.currentTask && !tasks[state.currentTask]) errors.push(`currentTask unknown: ${state.currentTask}`);
if (state.currentTask && tasks[state.currentTask]?.status === 'done') errors.push(`currentTask is done: ${state.currentTask}`);
if (state.currentTask && inProgress.length === 1 && state.currentTask !== inProgress[0]) {
  errors.push(`currentTask ${state.currentTask} does not match in_progress ${inProgress[0]}`);
}

if (errors.length > 0) {
  console.error('validate-state: FAILED');
  for (const e of errors) console.error(`- ${e}`);
  process.exit(1);
}
const counts = {};
for (const task of Object.values(tasks)) counts[task.status] = (counts[task.status] ?? 0) + 1;
console.log(`validate-state: OK (${ids.length} tasks: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(', ')})`);
