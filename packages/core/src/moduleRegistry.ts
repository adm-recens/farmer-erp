import type { Router } from 'express';
import semver from 'semver';
import { KERNEL_API_VERSION } from '@farmer/shared';
import type { KernelContext } from './context.js';
import type { EventHandler } from './events.js';

export interface ModuleUiMeta {
  navItem?: { label: string; icon: string; to: string; order: number };
  routes: { path: string; title: string }[];
  widgets?: { id: string; title: string; order: number }[];
}
export interface ModuleManifest {
  id: string; name: string; version: string; kernelVersion: string; dependsOn?: string[];
  settingsSchema?: Record<string, unknown>; eventsPublished?: string[]; eventsConsumed?: string[]; ui?: ModuleUiMeta;
  createModule(ctx: KernelContext): ModuleRuntime;
}
export interface ModuleRuntime {
  mounts: { prefix: string; router: Router }[];
  eventHandlers?: { eventType: string; handlerId: string; handler: EventHandler }[];
  onBoot?(): Promise<void>; onShutdown?(): Promise<void>;
}
export interface LoadedModules {
  enabled: { id: string; name: string; version: string; ui?: ModuleUiMeta }[];
  mounts: { moduleId: string; prefix: string; router: Router }[];
  runtimes: { moduleId: string; runtime: ModuleRuntime }[];
}
export async function loadModules(opts: {
  manifests: ModuleManifest[]; enabledIds: string[]; ctx: KernelContext;
  stateLookup?: (moduleId: string) => Promise<boolean>;
}): Promise<LoadedModules> {
  const byId = new Map<string, ModuleManifest>();
  for (const m of opts.manifests) {
    if (byId.has(m.id)) throw new Error(`Duplicate module id: ${m.id}`);
    byId.set(m.id, m);
  }
  for (const id of opts.enabledIds) if (!byId.has(id)) throw new Error(`Unknown module: ${id}`);
  const stateLookup = opts.stateLookup ?? (async (id) => {
    const res = await opts.ctx.db.query<{ enabled: boolean }>('SELECT enabled FROM core.module_state WHERE module_id = $1', [id]);
    return res.rows[0]?.enabled ?? true;
  });
  const activeIds: string[] = [];
  for (const id of opts.enabledIds) if (await stateLookup(id)) activeIds.push(id);
  for (const id of activeIds) {
    const m = byId.get(id)!;
    if (!semver.satisfies(KERNEL_API_VERSION, m.kernelVersion)) {
      throw new Error(`Module ${id} requires kernel ${m.kernelVersion}, have ${KERNEL_API_VERSION}`);
    }
    for (const dep of m.dependsOn ?? []) {
      if (!activeIds.includes(dep)) throw new Error(`Module ${id} missing dependency ${dep}`);
    }
  }
  const mounts: LoadedModules['mounts'] = [];
  const runtimes: LoadedModules['runtimes'] = [];
  const enabled: LoadedModules['enabled'] = [];
  const prefixes = new Set<string>();
  for (const id of activeIds) {
    const m = byId.get(id)!;
    const runtime = m.createModule(opts.ctx);
    if (!Array.isArray(runtime.mounts)) throw new Error(`Module ${id} must return mounts array`);
    for (const mount of runtime.mounts) {
      if (!/^[a-z0-9-]+$/.test(mount.prefix)) throw new Error(`Module ${id} invalid mount prefix: ${mount.prefix}`);
      if (prefixes.has(mount.prefix)) throw new Error(`Duplicate mount prefix: ${mount.prefix}`);
      prefixes.add(mount.prefix);
      mounts.push({ moduleId: id, prefix: mount.prefix, router: mount.router });
    }
    for (const h of runtime.eventHandlers ?? []) opts.ctx.events.registerHandler(h.eventType, `${id}:${h.handlerId}`, h.handler);
    runtimes.push({ moduleId: id, runtime });
    enabled.push({ id: m.id, name: m.name, version: m.version, ui: m.ui });
  }
  return { enabled, mounts, runtimes };
}
