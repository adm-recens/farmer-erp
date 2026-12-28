import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { matchPath, Outlet, useLocation } from 'react-router-dom';
import { AppBar, Banner, BottomNav, ToastProvider, type NavItem } from '@farmer/ui';
import { apiRequest } from '../api/client.js';
import { enabledNavItems, frontendModules } from './moduleRegistry.js';
import { APP_VERSION } from '@farmer/shared';
import { useOnline } from '../hooks/useOnline.js';

const STATIC_TITLES: Record<string, string> = { '/': 'Dashboard', '/capture': 'Scan receipts', '/settings': 'Settings' };
export function Layout() {
  const online = useOnline();
  const location = useLocation();

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname]);
  const modules = useQuery({ queryKey: ['modules'], queryFn: () => apiRequest<{ modules: { id: string }[] }>('/v1/modules') });
  const enabledIds = (modules.data?.modules ?? []).map((m) => m.id);
  const items: NavItem[] = [
    { label: 'Dashboard', to: '/', icon: 'home', order: 0 },
    ...enabledNavItems(enabledIds, frontendModules),
    { label: 'Settings', to: '/settings', icon: 'settings', order: 999 },
  ];
  const moduleRoutes = enabledIds.flatMap((id) => frontendModules[id]?.routes ?? []);
  const matched = moduleRoutes.find((route) =>
    matchPath({ path: route.path, end: true }, location.pathname),
  );
  const fallback = location.pathname.startsWith('/vouchers')
    ? location.pathname === '/vouchers'
      ? 'Vouchers'
      : location.pathname.endsWith('/edit')
        ? 'Edit voucher'
        : 'Voucher'
    : 'Not found';
  const title = STATIC_TITLES[location.pathname] ?? matched?.title ?? fallback;
  return (
    <ToastProvider>
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
        <AppBar title={title} />
        {!online && <Banner tone="error">No connection — actions disabled</Banner>}
        <main
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            maxWidth: 'var(--app-content-max)',
            width: '100%',
            margin: '0 auto',
            padding: 'var(--space-4) var(--app-gutter)',
            paddingBottom: 'calc(104px + env(safe-area-inset-bottom))',
            boxSizing: 'border-box',
          }}
        >
        <Outlet />
          <footer
            data-testid="app-version"
            style={{
              marginTop: 'auto',
              paddingTop: 'var(--space-5)',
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
      </div>
    </ToastProvider>
  );
}
