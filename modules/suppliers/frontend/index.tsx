import type { FrontendModule } from '@farmer/ui';
import { SuppliersListPage } from '../../../apps/web/src/features/suppliers/SuppliersListPage';
import { SupplierDashboardPage } from '../../../apps/web/src/features/suppliers/SupplierDashboardPage';
import { SupplierDetailsPage } from '../../../apps/web/src/features/suppliers/SupplierDetailsPage';
import { SupplierInsightsPage } from '../../../apps/web/src/features/suppliers/SupplierInsightsPage';

export const suppliersFrontend: FrontendModule = {
  id: 'suppliers',
  routes: [
    { path: '/suppliers', element: <SuppliersListPage />, title: 'Suppliers' },
    { path: '/suppliers/:id', element: <SupplierDashboardPage />, title: 'Supplier' },
    { path: '/suppliers/:id/details', element: <SupplierDetailsPage />, title: 'Supplier details' },
    { path: '/suppliers/:id/insights', element: <SupplierInsightsPage />, title: 'Supplier insights' },
  ],
  navItem: { label: 'Suppliers', icon: 'users', to: '/suppliers', order: 30 },
};
