import { useQuery } from '@tanstack/react-query';
import { Outlet, useLocation } from 'react-router-dom';
import { AppBar, Banner, BottomNav, ToastProvider, type NavItem } from '@farmer/ui';
import { apiRequest } from '../api/client.js';
import { enabledNavItems, frontendModules } from './moduleRegistry.js';
import { APP_VERSION } from '@farmer/shared';
import { useOnline } from '../hooks/useOnline.js';

const STATIC_TITLES: Record<string, string> = { '/': 'Dashboard', '/capture': 'Capture receipts', '/settings': 'Settings' };
export function Layout() {
  const online = useOnline();
  const location = useLocation();
  const modules = useQuery({ queryKey: ['modules'], queryFn: () => apiRequest<{ modules: { id: string }[] }>('/v1/modules') });
  const enabledIds = (modules.data?.modules ?? []).map((m) => m.id);
  const items: NavItem[] = [
    { label: 'Dashboard', to: '/', icon: 'home', order: 0 },
    ...enabledNavItems(enabledIds, frontendModules),
    { label: 'Settings', to: '/settings', icon: 'settings', order: 999 },
  ];
  const title = STATIC_TITLES[location.pathname] ?? 'Farmer App';
  return (
    <ToastProvider>
      <AppBar title={title} />
      {!online && <Banner tone="error">No connection — actions disabled</Banner>}
      <main style={{ maxWidth: 720, margin: '0 auto', padding: 16, paddingBottom: 88 }}>
        <Outlet />
        <footer
          data-testid="app-version"
          style={{
            marginTop: 'var(--space-5)',
            paddingTop: 'var(--space-3)',
            borderTop: '1px solid var(--color-border)',
            textAlign: 'center',
            color: 'var(--color-muted)',
            fontSize: '0.75rem',
          }}
        >
          Farmer App · v{APP_VERSION}
        </footer>
      </main>
      <BottomNav items={items} />
    </ToastProvider>
  );
}
