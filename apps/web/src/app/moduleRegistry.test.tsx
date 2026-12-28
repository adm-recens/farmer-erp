import { describe, expect, it } from 'vitest';
import type { FrontendModule } from '@farmer/ui';
import { enabledNavItems, frontendModules } from './moduleRegistry.js';

const testModule: FrontendModule = {
  id: 'vouchers',
  routes: [],
  navItem: { label: 'Vouchers', to: '/vouchers', icon: 'receipt', order: 20 },
};

describe('moduleRegistry', () => {
  it('is an empty registry object', () => {
    expect(frontendModules).toBeTypeOf('object');
  });

  it('includes the suppliers nav item when enabled', () => {
    const items = enabledNavItems(['vouchers', 'suppliers'], frontendModules);
    expect(items.map((item) => item.label)).toEqual(['Vouchers', 'Suppliers']);
  });

  it('returns enabled nav items from the injected registry', () => {
    const items = enabledNavItems(['vouchers'], { ...frontendModules, vouchers: testModule });
    expect(items).toEqual([{ label: 'Vouchers', to: '/vouchers', icon: 'receipt', order: 20 }]);
  });
});
