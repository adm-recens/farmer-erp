import type { FrontendModule } from '@farmer/ui';
import { VoucherListPage } from '../../../apps/web/src/features/vouchers/VoucherListPage';
import { VoucherDetailPage } from '../../../apps/web/src/features/vouchers/VoucherDetailPage';
import { VoucherEditPage } from '../../../apps/web/src/features/vouchers/VoucherEditPage';
import { DashboardPage } from '../../../apps/web/src/features/dashboard/DashboardPage';
export const vouchersFrontend: FrontendModule = {
  id: 'vouchers',
  routes: [
    { path: '/vouchers', element: <VoucherListPage />, title: 'Vouchers' },
    { path: '/vouchers/:id', element: <VoucherDetailPage />, title: 'Voucher' },
    { path: '/vouchers/:id/edit', element: <VoucherEditPage />, title: 'Edit voucher' },
  ],
  navItem: { label: 'Vouchers', icon: 'receipt', to: '/vouchers', order: 20 },
  dashboardWidgets: [{ id: 'voucher-summary', title: 'Voucher summary', element: <DashboardPage />, order: 10 }],
};
