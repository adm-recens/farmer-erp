import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SuppliersListPage } from './SuppliersListPage.js';

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <SuppliersListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('SuppliersListPage', () => {
  it('lists suppliers with profile phone, spend and a dashboard link', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/suppliers/overview')) {
        return json({ data: [
          { id: 's1', name: 'TK', phone: '', confirmedCount: 2, draftCount: 1, grandTotal: '25248.00', lastVoucherDate: '2024-04-27' },
          { id: 's2', name: 'Other Supplier', phone: '', confirmedCount: 1, draftCount: 0, grandTotal: '12624.00', lastVoucherDate: '2024-04-26' },
        ] });
      }
      if (url.includes('/v1/suppliers/profiles')) {
        return json({ data: [{ supplierId: 's1', phone: '98765 43210', address: '', notes: '', tags: [], updatedAt: null }] });
      }
      throw new Error(`Unexpected request: ${url}`);
    }));

    renderPage();
    expect(await screen.findByText('TK')).toBeInTheDocument();
    expect(screen.getByText(/98765 43210/)).toBeInTheDocument();
    expect(screen.getAllByText(/25,248\.00/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /TK/ })).toHaveAttribute('href', '/suppliers/s1');

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Search suppliers'), 'other');
    expect(screen.queryByText('TK')).not.toBeInTheDocument();
    expect(screen.getByText('Other Supplier')).toBeInTheDocument();
  });
});
