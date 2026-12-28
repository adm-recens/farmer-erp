import { describe, expect, it } from 'vitest';
import { buildRouter } from './router.js';

describe('buildRouter', () => {
  it('includes static and enabled module routes', () => {
    const router = buildRouter(['vouchers']);
    const root = router.routes[0];
    const paths = (root?.children ?? []).map((child) => child.path);

    expect(paths).toContain('/');
    expect(paths).toContain('/capture');
    expect(paths).toContain('/vouchers');
    expect(paths).toContain('/vouchers/:id');
    expect(paths).toContain('/vouchers/:id/edit');
    expect(paths).toContain('/settings');
    expect(paths).toContain('*');
  });

  it('includes supplier routes when the suppliers module is enabled', () => {
    const router = buildRouter(['vouchers', 'suppliers']);
    const root = router.routes[0];
    const paths = (root?.children ?? []).map((child) => child.path);
    expect(paths).toContain('/suppliers');
    expect(paths).toContain('/suppliers/:id');
    expect(paths).toContain('/suppliers/:id/details');
    expect(paths).toContain('/suppliers/:id/insights');
  });

  it('omits module routes for disabled modules', () => {
    const router = buildRouter([]);
    const root = router.routes[0];
    const paths = (root?.children ?? []).map((child) => child.path);

    expect(paths).not.toContain('/vouchers');
    expect(paths).toContain('/');
    expect(paths).toContain('/capture');
    expect(paths).toContain('/settings');
    expect(paths).toContain('*');
  });
});
