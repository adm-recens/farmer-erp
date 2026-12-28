import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SupplierDashboardPage } from './SupplierDashboardPage.js';

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const insights = {
  supplier: { id: 's1', name: 'TK', phone: '' },
  range: { from: null, to: null, includeDrafts: false },
  kpis: { voucherCount: 2, confirmedCount: 2, draftCount: 1, totalQty: '16.00', grossTotal: '29160.00', deductionsTotal: '3913.20', grandTotal: '25248.00', avgGrandTotal: '12624.00', firstVoucherDate: '2024-04-26', lastVoucherDate: '2024-04-27' },
  monthly: [{ month: '2024-04', count: 2, grossTotal: '29160.00', grandTotal: '25248.00' }],
  daily: [],
  deductionsByLabel: [{ label: 'Less For Damages', total: '1458.00' }],
  agents: [{ id: 'a1', name: 'AGENT ONE', count: 1, grandTotal: '12624.00' }],
  confidence: { average: 0.55, lowCount: 1, total: 1 },
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('SupplierDashboardPage', () => {
  it('renders KPIs, charts and recent receipts', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/suppliers/s1/insights')) return json({ data: insights });
      if (url.includes('/v1/suppliers/profiles/s1')) return json({ data: { supplierId: 's1', phone: '98765', address: '', notes: '', tags: [], updatedAt: null } });
      if (url.includes('/v1/vouchers?supplierId=s1')) return json({ data: [{ id: 'v1', voucherNo: '214', voucherDate: '2024-04-26', status: 'confirmed', source: 'manual', agentName: 'A', supplierName: 'TK', totalQty: '8.00', grossTotal: '14580.00', deductionsTotal: '1956.60', grandTotal: '12624.00', imageId: null, createdAt: '2024-04-26T00:00:00Z', extractionConfidence: null }], meta: { page: 1, limit: 5, total: 1, totalPages: 1 } });
      throw new Error(`Unexpected request: ${url}`);
    }));

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/suppliers/s1']}>
          <Routes><Route path="/suppliers/:id" element={<SupplierDashboardPage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('TK')).toBeInTheDocument();
    expect(screen.getByText('Net income')).toBeInTheDocument();
    expect(screen.getAllByText(/25,248\.00/).length).toBeGreaterThan(0);
    expect(screen.getByRole('group', { name: 'Monthly income trend' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Income per recent voucher' })).toBeInTheDocument();
    expect(screen.getByText('214')).toBeInTheDocument();
  });
});
