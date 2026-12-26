import { describe, expect, it } from 'vitest';
import express from 'express';
import semver from 'semver';
import { KERNEL_API_VERSION } from '@farmer/shared';
import { loadModules, type ModuleManifest } from '../src/moduleRegistry';

const fakeCtx = { events: { registerHandler: () => undefined } } as never;
const manifest = (id: string, overrides: Partial<ModuleManifest> = {}): ModuleManifest => ({
  id, name: id, version: '1.0.0', kernelVersion: `^${semver.major(KERNEL_API_VERSION)}.0.0`,
  createModule: () => ({ mounts: [{ prefix: id, router: express.Router() }] }), ...overrides,
});

describe('module registry', () => {
  it('loads enabled modules and rejects duplicate/unknown', async () => {
    const ok = await loadModules({ manifests: [manifest('alpha')], enabledIds: ['alpha'], ctx: fakeCtx, stateLookup: async () => true });
    expect(ok.enabled.map((m) => m.id)).toEqual(['alpha']);
    expect(ok.mounts.map((m) => m.prefix)).toEqual(['alpha']);
    await expect(loadModules({ manifests: [], enabledIds: ['ghost'], ctx: fakeCtx, stateLookup: async () => true })).rejects.toThrow(/Unknown module/);
    await expect(loadModules({ manifests: [manifest('a'), manifest('b', { createModule: () => ({ mounts: [{ prefix: 'a', router: express.Router() }] }) })], enabledIds: ['a', 'b'], ctx: fakeCtx, stateLookup: async () => true })).rejects.toThrow(/Duplicate mount prefix/);
  });
  it('skips DB-disabled modules and enforces kernel compatibility', async () => {
    const res = await loadModules({ manifests: [manifest('alpha')], enabledIds: ['alpha'], ctx: fakeCtx, stateLookup: async () => false });
    expect(res.enabled).toEqual([]);
    await expect(loadModules({ manifests: [manifest('old', { kernelVersion: '^0.0.0' })], enabledIds: ['old'], ctx: fakeCtx, stateLookup: async () => true })).rejects.toThrow(/kernel/);
  });
});
