import { apiRequest, apiRequestWithMeta, idempotencyKey } from '../../api/client.js';
import type {
  VoucherCreateInput,
  VoucherUpdateInput,
  VoucherDetail,
  VoucherListItem,
  VoucherSummary,
  AgentOption,
  SupplierOption,
  CoreSettings,
} from '../../api/types.js';

export const listVouchers = (qs: string) =>
  apiRequestWithMeta<VoucherListItem[]>(`/v1/vouchers${qs}`);
export const getVoucher = (id: string) => apiRequest<VoucherDetail>(`/v1/vouchers/${id}`);
export const getSummary = (qs: string) => apiRequest<VoucherSummary>(`/v1/vouchers/summary${qs}`);
export const createVoucher = (input: VoucherCreateInput) =>
  apiRequest<VoucherDetail>('/v1/vouchers', {
    method: 'POST',
    body: input,
    headers: { 'Idempotency-Key': idempotencyKey() },
  });
export const updateVoucher = (id: string, input: VoucherUpdateInput) =>
  apiRequest<VoucherDetail>(`/v1/vouchers/${id}`, { method: 'PATCH', body: input });
export const confirmVoucher = (id: string) =>
  apiRequest<VoucherDetail>(`/v1/vouchers/${id}/confirm`, {
    method: 'POST',
    body: {},
    headers: { 'Idempotency-Key': idempotencyKey() },
  });
export const deleteVoucher = (id: string) =>
  apiRequest<{ id: string; deleted: true }>(`/v1/vouchers/${id}`, { method: 'DELETE' });
export const getAgents = () => apiRequest<AgentOption[]>('/v1/vouchers/agents');
export const getSuppliers = () => apiRequest<SupplierOption[]>('/v1/vouchers/suppliers');
export const getSettings = () => apiRequest<CoreSettings>('/v1/settings');
export const updateSettings = (patch: Partial<CoreSettings>) =>
  apiRequest<CoreSettings>('/v1/settings', { method: 'PATCH', body: patch });

export async function uploadImage(
  file: File | Blob,
  filename = 'receipt.jpg',
): Promise<{ image: { id: string; url: string } }> {
  const fd = new FormData();
  fd.append('image', file, filename);
  const res = await fetch('/api/v1/images', { method: 'POST', body: fd });
  const body = await res.json();
  if (!res.ok || body?.error) throw new Error(body?.error?.message ?? 'Upload failed');
  return body.data;
}

export async function scanImage(
  file: File | Blob,
  filename = 'receipt.jpg',
  key: string = idempotencyKey(),
  signal?: AbortSignal,
): Promise<VoucherDetail> {
  const fd = new FormData();
  fd.append('image', file, filename);
  const res = await fetch('/api/v1/vouchers/scan', {
    method: 'POST',
    body: fd,
    headers: { 'Idempotency-Key': key },
    signal,
  });
  const body = await res.json();
  if (!res.ok || body?.error) {
    const e = body?.error ?? {};
    const err = new Error(e.message ?? 'Scan failed') as Error & { code?: string; details?: unknown };
    err.code = e.code;
    err.details = e.details;
    throw err;
  }
  return body.data;
}
