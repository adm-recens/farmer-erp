import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ToastProvider } from '@farmer/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoucherDetailPage } from './VoucherDetailPage.js';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function LocationSpy() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname}</div>;
}

function detailBody() {
  return {
    data: {
      id: 'v1',
      voucherNo: '214',
      voucherDate: '2024-04-26',
      status: 'draft',
      source: 'manual',
      agent: { id: 'a1', name: 'A', address: '', phone: '' },
      supplier: { id: 's1', name: 'TK', phone: '' },
      items: [
        { position: 1, qty: '4.00', price: '1750.00', amount: '7000.00' },
        { position: 2, qty: '4.00', price: '500.00', amount: '2000.00' },
      ],
      deductions: [{ position: 1, label: 'UnLoading', ratePercent: '1.00', amount: '956.60' }],
      totalQty: '8.00',
      grossTotal: '9000.00',
      deductionsTotal: '956.60',
      grandTotal: '12624.00',
      computedGrandTotal: '8043.40',
      roundingDelta: '124.00',
      notes: '',
      image: {
        id: 'img1',
        mime: 'image/jpeg',
        sizeBytes: 1234,
        width: 100,
        height: 200,
        sha256: 'abc',
        url: '/api/v1/images/img1/content',
      },
      warnings: [{ code: 'ROUNDING_DELTA', message: 'Rounding delta exceeds tolerance' }],
      confidence: null,
      createdAt: '2024-04-26T00:00:00Z',
      updatedAt: '2024-04-26T00:00:00Z',
      confirmedAt: null,
    },
  };
}

function renderDetail() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/vouchers/v1']}>
          <Routes>
            <Route path="/vouchers/:id" element={<VoucherDetailPage />} />
            <Route path="/vouchers" element={<div>List</div>} />
          </Routes>
          <LocationSpy />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('VoucherDetailPage', () => {
  it('renders the voucher, opens the delete dialog, and navigates after deletion', async () => {
    const calls: { url: string; method?: string }[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, method: init?.method });
      if (url.includes('/v1/modules')) {
        return json({ data: { modules: [{ id: 'vouchers' }] } });
      }
      if (url.includes('/v1/settings')) {
        return json({ data: { timezone: 'Asia/Kolkata', currency: 'INR', roundingTolerancePaise: 100 } });
      }
      if (url.includes('/v1/vouchers/v1') && init?.method === 'DELETE') {
        return json({ data: { id: 'v1', deleted: true } });
      }
      if (url.includes('/v1/vouchers/v1')) {
        return json(detailBody());
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDetail();

    expect(await screen.findByText('214')).toBeInTheDocument();
    expect(await screen.findByText(/7,000\.00/)).toBeInTheDocument();
    expect(screen.getAllByText(/12,624\.00/).length).toBeGreaterThan(0);
    expect(await screen.findByText(/rounding delta exceeds tolerance/i)).toBeInTheDocument();
    expect(screen.getByTestId('detail-supplier')).toHaveTextContent('TK');
    expect(screen.getByTestId('detail-agent')).toHaveTextContent('Agent: A');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/vouchers$/);
    });
    expect(
      calls.some((call) => call.url.includes('/api/v1/vouchers/v1') && call.method === 'DELETE'),
    ).toBe(true);
  });

  it('shows AI extraction confidence and low-scoring fields', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/modules')) {
        return json({ data: { modules: [{ id: 'vouchers' }] } });
      }
      if (url.includes('/v1/settings')) {
        return json({ data: { timezone: 'Asia/Kolkata', currency: 'INR', roundingTolerancePaise: 100 } });
      }
      if (url.includes('/v1/vouchers/v1')) {
        const body = detailBody();
        body.data.source = 'ai';
        body.data.confidence = { overall: 0.58, fields: { voucherNo: 0.5, 'printed.grandTotal': 0.9 } } as never;
        return json(body);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDetail();
    expect(await screen.findByText('AI extraction confidence')).toBeInTheDocument();
    expect(screen.getByText('58%')).toBeInTheDocument();
    expect(screen.getByText(/Voucher number · 50%/)).toBeInTheDocument();
    expect(screen.getByText(/Captured at extraction/i)).toBeInTheDocument();
  });

  it('links the supplier when the suppliers module is enabled', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/modules')) return json({ data: { modules: [{ id: 'vouchers' }, { id: 'suppliers' }] } });
      if (url.includes('/v1/settings')) return json({ data: { timezone: 'Asia/Kolkata', currency: 'INR', roundingTolerancePaise: 100 } });
      if (url.includes('/v1/vouchers/v1')) return json(detailBody());
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDetail();
    expect(await screen.findByTestId('detail-supplier')).toHaveTextContent('TK');
    expect(screen.getByRole('link', { name: 'TK' })).toHaveAttribute('href', '/suppliers/s1');
  });

  it('does not render an empty confidence card for manual vouchers', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/modules')) {
        return json({ data: { modules: [{ id: 'vouchers' }] } });
      }
      if (url.includes('/v1/settings')) {
        return json({ data: { timezone: 'Asia/Kolkata', currency: 'INR', roundingTolerancePaise: 100 } });
      }
      if (url.includes('/v1/vouchers/v1')) return json(detailBody());
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDetail();
    expect(await screen.findByText('214')).toBeInTheDocument();
    expect(screen.queryByText(/Entered manually/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/AI confidence unavailable/i)).not.toBeInTheDocument();
  });
});
