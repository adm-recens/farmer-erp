import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SupplierInsightsPage } from './SupplierInsightsPage.js';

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

describe('SupplierInsightsPage', () => {
  it('renders charts and refetches on range and draft changes', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes('/v1/vouchers/suppliers/s1/insights')) return json({ data: insights });
      if (url.includes('/v1/vouchers?supplierId=s1')) return json({ data: [{ id: 'v1', voucherNo: '214', voucherDate: '2024-04-26', status: 'confirmed', source: 'manual', agentName: 'A', supplierName: 'TK', totalQty: '8.00', grossTotal: '14580.00', deductionsTotal: '1956.60', grandTotal: '12624.00', imageId: null, createdAt: '2024-04-26T00:00:00Z', extractionConfidence: null }], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } });
      throw new Error(`Unexpected request: ${url}`);
    }));

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/suppliers/s1/insights']}>
          <Routes><Route path="/suppliers/:id/insights" element={<SupplierInsightsPage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('TK')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Monthly income' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Income per voucher' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Receipts per month' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Receipts by agent' })).toBeInTheDocument();
    expect(calls.some((url) => url.includes('from='))).toBe(true);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '3 months' }));
    await waitFor(() => expect(calls.some((url) => url.includes('from='))).toBe(true));

    await user.click(screen.getByRole('switch', { name: /include drafts/i }));
    await waitFor(() => expect(calls.some((url) => url.includes('includeDrafts=1'))).toBe(true));

    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2024-04-30' } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2024-04-01' } });
    expect(await screen.findByText(/From date must be on or before To date/i)).toBeInTheDocument();
    expect(screen.getByLabelText('From date')).toBeInTheDocument();
  });
});
