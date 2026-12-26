import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoucherListPage } from './VoucherListPage.js';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function LocationSpy() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

function listBody() {
  return {
    data: [
      {
        id: 'v1',
        voucherNo: '214',
        voucherDate: '2024-04-26',
        status: 'draft',
        source: 'manual',
        agentName: 'A',
        supplierName: 'TK',
        totalQty: '8.00',
        grossTotal: '14580.00',
        grandTotal: '12624.00',
        imageId: null,
        createdAt: '2024-04-26T00:00:00Z',
      },
    ],
    meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
  };
}

function setupFetch() {
  const calls: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('/v1/vouchers/agents')) {
      return json({ data: [{ id: 'a1', name: 'A', address: '', phone: '' }] });
    }
    if (url.includes('/v1/vouchers/suppliers')) {
      return json({ data: [{ id: 's1', name: 'TK', phone: '' }] });
    }
    if (url.includes('/v1/vouchers?')) {
      return json(listBody());
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}

function renderList() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/vouchers']}>
        <Routes>
          <Route path="/vouchers" element={<VoucherListPage />} />
          <Route path="/vouchers/:id" element={<div>Detail</div>} />
          <Route path="/capture" element={<div>Capture</div>} />
        </Routes>
        <LocationSpy />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('VoucherListPage', () => {
  it('renders voucher cards, filters by status, and applies the agent lookup', async () => {
    const { calls } = setupFetch();
    renderList();

    expect(await screen.findByText('214')).toBeInTheDocument();
    expect(await screen.findByText(/12,624\.00/)).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Drafts' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('status=draft');
    });
    await waitFor(() => {
      expect(calls.some((url) => url.includes('status=draft'))).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    await user.selectOptions(await screen.findByLabelText('Agent'), 'a1');

    await waitFor(() => {
      expect(calls.some((url) => url.includes('agentId=a1'))).toBe(true);
    });
  });
});
