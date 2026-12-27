import { createBrowserRouter, Link } from 'react-router-dom';
import { EmptyState } from '@farmer/ui';
import { AuthGate } from './AuthGate.js';
import { Layout } from './Layout.js';
import { DashboardPage } from '../features/dashboard/DashboardPage.js';
import { CapturePage } from '../features/vouchers/CapturePage.js';
import { SettingsPage } from '../features/settings/SettingsPage.js';
import { frontendModules } from './moduleRegistry.js';
function NotFound() {
  return (
    <div className="page">
      <EmptyState
        title="Page not found"
        action={<Link to="/" className="text-link">Back to dashboard</Link>}
      />
    </div>
  );
}
export function buildRouter(enabledIds: string[]) {
  const moduleRoutes = enabledIds.flatMap((id) => frontendModules[id]?.routes ?? []);
  return createBrowserRouter([
    { element: <AuthGate><Layout /></AuthGate>, children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/capture', element: <CapturePage /> },
      ...moduleRoutes.map((r) => ({ path: r.path, element: r.element })),
      { path: '/settings', element: <SettingsPage /> },
      { path: '*', element: <NotFound /> },
    ] },
  ]);
}
