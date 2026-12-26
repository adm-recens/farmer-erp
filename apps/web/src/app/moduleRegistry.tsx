import type { FrontendModule, NavItem } from '@farmer/ui';

export const frontendModules: Record<string, FrontendModule> = {};

export function enabledNavItems(
  enabledIds: readonly string[],
  registry: Record<string, FrontendModule>,
): NavItem[] {
  const items: NavItem[] = [];
  for (const id of enabledIds) {
    const navItem = registry[id]?.navItem;
    if (navItem) items.push(navItem);
  }
  return items.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}
