import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@farmer/ui';
import { SupplierDetailsPage } from './SupplierDetailsPage.js';

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const insights = {
  supplier: { id: 's1', name: 'TK', phone: '' },
  range: { from: null, to: null, includeDrafts: false },
  kpis: { voucherCount: 2, confirmedCount: 2, draftCount: 1, totalQty: '16.00', grossTotal: '29160.00', deductionsTotal: '3913.20', grandTotal: '25248.00', avgGrandTotal: '12624.00', firstVoucherDate: '2024-04-26', lastVoucherDate: '2024-04-27' },
  monthly: [], daily: [], deductionsByLabel: [],
  agents: [{ id: 'a1', name: 'AGENT ONE', count: 1, grandTotal: '12624.00' }],
  confidence: { average: null, lowCount: 0, total: 0 },
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('SupplierDetailsPage', () => {
  it('loads and saves the editable profile', async () => {
    const calls: { url: string; method: string; body?: unknown }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ url, method, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      if (url.includes('/v1/vouchers/suppliers/s1/insights')) return json({ data: insights });
      if (url.includes('/v1/suppliers/profiles/s1') && method === 'PATCH') {
        return json({ data: { supplierId: 's1', phone: '22222', address: 'Market', notes: '', tags: ['grain'], updatedAt: '2024-04-27T00:00:00Z' } });
      }
      if (url.includes('/v1/suppliers/profiles/s1')) {
        return json({ data: { supplierId: 's1', phone: '11111', address: '', notes: '', tags: [], updatedAt: null } });
      }
      throw new Error(`Unexpected request: ${url}`);
    }));

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/suppliers/s1/details']}>
            <Routes><Route path="/suppliers/:id/details" element={<SupplierDetailsPage />} /></Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('TK')).toBeInTheDocument();
    const phone = await screen.findByLabelText('Phone');
    expect(phone).toHaveValue('11111');
    const user = userEvent.setup();
    await user.clear(phone);
    await user.type(phone, '22222');
    await user.type(screen.getByLabelText('Address'), 'Market');
    await user.type(screen.getByLabelText('Tags'), 'grain');
    await user.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(() => {
      const patch = calls.find((call) => call.method === 'PATCH' && call.url.includes('/v1/suppliers/profiles/s1'));
      expect(patch?.body).toMatchObject({ phone: '22222', address: 'Market', tags: ['grain'] });
    });
    expect(await screen.findByText(/Supplier profile saved/i)).toBeInTheDocument();
  });
});
