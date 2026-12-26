import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { monthRangeIso } from '../../lib/format.js';
import { DashboardPage } from './DashboardPage.js';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  cleanup();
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

  it('updates the summary for Today/This month/Custom and shows a Scan voucher action', async () => {
    const urls: string[] = [];
    const zeroSummary = {
      data: {
        voucherCount: 0,
        totalQty: '0',
        grossTotal: '0',
        deductionsTotal: '0',
        grandTotal: '0',
        computedGrandTotal: '0',
        roundingDeltaTotal: '0',
        deductionsByLabel: [],
        daily: [],
        monthly: [],
      },
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes('/v1/vouchers/summary')) return json(zeroSummary);
      if (url.includes('/v1/vouchers?status=draft&limit=1')) {
        return json({ data: [], meta: { total: 0 } });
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

    const today = new Date().toISOString().slice(0, 10);
    // default is Today
    await waitFor(() =>
      expect(urls.some((u) => u.includes(`summary?from=${today}&to=${today}`))).toBe(true),
    );
    expect(screen.getByRole('button', { name: 'Scan voucher' })).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: /^(Today|This month|Custom|All time)$/ }),
    ).toHaveLength(4);
    expect(urls.some((u) => u.includes('dateField=entry'))).toBe(true);
    expect(screen.getByText(/Today ·/)).toBeInTheDocument();
    expect(await screen.findByText(/No vouchers today/i)).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'This month' }));
    const month = monthRangeIso();
    await waitFor(() =>
      expect(urls.some((u) => u.includes(`summary?from=${month.from}&to=${month.to}`))).toBe(true),
    );
    expect(screen.getByText(/This month ·/)).toBeInTheDocument();
    expect(await screen.findByText(/No vouchers this month/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Custom' }));
    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2024-04-01' } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2024-04-30' } });
    await waitFor(() =>
      expect(
        urls.some((u) => u.includes('summary?from=2024-04-01&to=2024-04-30')),
      ).toBe(true),
    );
    expect(screen.getByText(/Custom · 01\/04\/2024 – 30\/04\/2024/)).toBeInTheDocument();
    expect(await screen.findByText(/No vouchers in this range/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All time' }));
    expect(screen.getByText('All time', { selector: 'strong' })).toBeInTheDocument();
    expect(await screen.findByText(/No vouchers yet/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Summary date basis'), {
      target: { value: 'voucher' },
    });
    await waitFor(() => expect(urls.some((u) => u.includes('dateField=voucher'))).toBe(true));
  });
});
