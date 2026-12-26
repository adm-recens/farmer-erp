import { useMemo } from 'react';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { Banner } from '@farmer/ui';
import { apiRequest } from '../api/client.js';
import { createAppQueryClient } from './queryClient.js';
import { buildRouter } from './router.js';
function Boot() {
  const modules = useQuery({ queryKey: ['modules'], queryFn: () => apiRequest<{ modules: { id: string }[] }>('/v1/modules') });
  const router = useMemo(() => (modules.data ? buildRouter(modules.data.modules.map((m) => m.id)) : null), [modules.data]);
  if (modules.isLoading) return <div role="status" aria-live="polite">Loading…</div>;
  if (modules.isError) return <Banner tone="error">Failed to load app. Reload to retry.</Banner>;
  return router ? <RouterProvider router={router} /> : null;
}
export function AppShell() { const qc = useMemo(() => createAppQueryClient(), []); return <QueryClientProvider client={qc}><Boot /></QueryClientProvider>; }
