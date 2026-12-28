import { apiRequest } from '../../api/client.js';
import type { SupplierInsightsDto, SupplierOverviewDto, SupplierProfileDto } from '../../api/types.js';

export const getSupplierOverview = () => apiRequest<SupplierOverviewDto[]>('/v1/vouchers/suppliers/overview');
export const getSupplierInsights = (id: string, qs = '') =>
  apiRequest<SupplierInsightsDto>(`/v1/vouchers/suppliers/${id}/insights${qs}`);
export const listSupplierProfiles = () => apiRequest<SupplierProfileDto[]>('/v1/suppliers/profiles');
export const getSupplierProfile = (id: string) =>
  apiRequest<SupplierProfileDto>(`/v1/suppliers/profiles/${id}`);
export const patchSupplierProfile = (
  id: string,
  patch: { phone?: string; address?: string; notes?: string; tags?: string[] },
) => apiRequest<SupplierProfileDto>(`/v1/suppliers/profiles/${id}`, { method: 'PATCH', body: patch });
