import type { ReactNode } from 'react';

export interface NavItem {
  label: string;
  to: string;
  icon: string;
  order?: number;
}

export interface FrontendRoute {
  path: string;
  element: ReactNode;
  title: string;
}

export interface DashboardWidget {
  id: string;
  title: string;
  element: ReactNode;
  order: number;
}

export interface FrontendModule {
  id: string;
  routes: FrontendRoute[];
  navItem?: NavItem;
  dashboardWidgets?: DashboardWidget[];
  settingsSection?: { id: string; title: string; element: ReactNode };
}
