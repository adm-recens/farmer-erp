import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from './DashboardPage.js';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('DashboardPage', () => {
  it('renders summary KPIs, deductions breakdown, and draft notice', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/summary')) {
        return json({
          data: {
            voucherCount: 2,
            totalQty: '8.00',
            grossTotal: '14580.00',
            deductionsTotal: '1956.60',
            grandTotal: '12624.00',
            computedGrandTotal: '12623.40',
            roundingDeltaTotal: '0.60',
            deductionsByLabel: [{ label: 'UnLoading', total: '58.40' }],
            daily: [],
            monthly: [],
          },
        });
      }
      if (url.includes('/v1/vouchers?status=draft&limit=1')) {
        return json({ data: [], meta: { total: 1 } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('2')).toBeInTheDocument();
    expect(await screen.findByText(/14,580\.00/)).toBeInTheDocument();
    expect(await screen.findByText('UnLoading')).toBeInTheDocument();
    expect(await screen.findByText(/1 draft/)).toBeInTheDocument();
  });
});
