import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

function renderDashboard() {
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
}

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

const settingsBody = (searchEnabled: boolean) => ({ data: { timezone: 'Asia/Kolkata', currency: 'INR', roundingTolerancePaise: 100, searchEnabled } });

const listRow = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  voucherNo: '999',
  voucherDate: '2024-04-26',
  status: 'confirmed' as const,
  source: 'manual' as const,
  agentName: 'A',
  supplierName: 'TK',
  totalQty: '2.00',
  grossTotal: '1000.00',
  deductionsTotal: '100.00',
  grandTotal: '900.00',
  imageId: null,
  createdAt: '2024-04-26T00:00:00Z',
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('DashboardPage', () => {
  it('renders summary KPIs, a voucher table, and the draft notice', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/settings')) return json(settingsBody(true));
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
      if (url.includes('/v1/vouchers?status=draft&limit=1')) return json({ data: [], meta: { total: 1 } });
      if (url.includes('/v1/vouchers?status=confirmed&limit=100')) {
        return json({ data: [listRow], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDashboard();

    expect(await screen.findByText('2')).toBeInTheDocument();
    expect(await screen.findByText(/14,580\.00/)).toBeInTheDocument();
    expect(await screen.findByText(/1 draft/)).toBeInTheDocument();
    expect(await screen.findByText('999')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Voucher number/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Deduction/ })).toBeInTheDocument();
    expect(screen.getByText(/1,000\.00/)).toBeInTheDocument();
  });

  it('updates the summary when Today/This month/Custom/All time are clicked', async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes('/v1/settings')) return json(settingsBody(true));
      if (url.includes('/v1/vouchers/summary')) return json(zeroSummary);
      if (url.includes('/v1/vouchers?status=draft&limit=1')) return json({ data: [], meta: { total: 0 } });
      if (url.includes('/v1/vouchers?status=confirmed&limit=100')) {
        return json({ data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDashboard();
    const today = new Date().toISOString().slice(0, 10);
    await waitFor(() =>
      expect(urls.some((u) => u.includes(`summary?from=${today}&to=${today}`))).toBe(true),
    );
    expect(screen.getByRole('button', { name: 'Scan receipts' })).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: /^(Today|This month|Custom|All time)$/ }),
    ).toHaveLength(4);
    expect(await screen.findByText(/No vouchers today/i)).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'This month' }));
    const month = monthRangeIso();
    await waitFor(() =>
      expect(urls.some((u) => u.includes(`summary?from=${month.from}&to=${month.to}`))).toBe(true),
    );
    expect(await screen.findByText(/No vouchers this month/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Custom' }));
    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2024-04-01' } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2024-04-30' } });
    await waitFor(() =>
      expect(urls.some((u) => u.includes('summary?from=2024-04-01&to=2024-04-30'))).toBe(true),
    );
    expect(await screen.findByText(/No vouchers in this range/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All time' }));
    expect(await screen.findByText(/No vouchers yet/i)).toBeInTheDocument();
  });

  it('sorts and searches the high-level voucher table', async () => {
    const secondRow = {
      ...listRow,
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      voucherNo: '181',
      voucherDate: '2024-06-15',
      supplierName: 'ZZ',
      totalQty: '5.00',
      grossTotal: '200.00',
      deductionsTotal: '20.00',
      grandTotal: '180.00',
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/settings')) return json(settingsBody(true));
      if (url.includes('/v1/vouchers/summary')) {
        return json({ ...zeroSummary, data: { ...zeroSummary.data, voucherCount: 2 } });
      }
      if (url.includes('/v1/vouchers?status=draft&limit=1')) return json({ data: [], meta: { total: 0 } });
      if (url.includes('/v1/vouchers?status=confirmed&limit=100')) {
        return json({ data: [listRow, secondRow], meta: { page: 1, limit: 100, total: 2, totalPages: 1 } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDashboard();
    expect(await screen.findByText('999')).toBeInTheDocument();
    expect(screen.getByText('181')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search vouchers'), { target: { value: 'ZZ' } });
    await waitFor(() => expect(screen.queryByText('999')).not.toBeInTheDocument());
    expect(screen.getByText('181')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search vouchers'), { target: { value: '' } });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Voucher number/ }));
    expect(screen.getByRole('columnheader', { name: /Voucher number/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await user.click(screen.getByRole('button', { name: /Voucher number/ }));
    expect(screen.getByRole('columnheader', { name: /Voucher number/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });

  it('updates summary KPIs for the search and guides when nothing matches', async () => {
    const secondRow = {
      ...listRow,
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      voucherNo: '181',
      voucherDate: '2024-06-15',
      supplierName: 'ZZ',
      totalQty: '5.00',
      grossTotal: '200.00',
      deductionsTotal: '20.00',
      grandTotal: '180.00',
    };
    const searchableSummary = {
      ...zeroSummary,
      data: {
        ...zeroSummary.data,
        voucherCount: 2,
        totalQty: '7.00',
        grossTotal: '1200.00',
        deductionsTotal: '120.00',
        grandTotal: '1080.00',
      },
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/settings')) return json(settingsBody(true));
      if (url.includes('/v1/vouchers/summary')) return json(searchableSummary);
      if (url.includes('/v1/vouchers?status=draft&limit=1')) return json({ data: [], meta: { total: 0 } });
      if (url.includes('/v1/vouchers?status=confirmed&limit=100')) {
        return json({ data: [listRow, secondRow], meta: { page: 1, limit: 100, total: 2, totalPages: 1 } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDashboard();
    expect(await screen.findByText('999')).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(within(summary).getByText('Vouchers').parentElement).toHaveTextContent('2');
    expect(within(summary).getByText('Grand total').parentElement).toHaveTextContent('₹1,080.00');

    fireEvent.change(screen.getByLabelText('Search vouchers'), { target: { value: 'T' } });
    expect(screen.getByText('Type at least 2 characters to search.')).toBeInTheDocument();
    expect(screen.getByText('999')).toBeInTheDocument();
    expect(within(summary).getByText('Vouchers').parentElement).toHaveTextContent('2');

    fireEvent.change(screen.getByLabelText('Search vouchers'), { target: { value: 'ZZ' } });
    await waitFor(() => expect(screen.queryByText('999')).not.toBeInTheDocument());
    expect(screen.getByText('181')).toBeInTheDocument();
    expect(within(summary).getByText('Vouchers').parentElement).toHaveTextContent('1');
    expect(within(summary).getByText('Total qty').parentElement).toHaveTextContent('5.00');
    expect(within(summary).getByText('Gross').parentElement).toHaveTextContent('₹200.00');
    expect(within(summary).getByText('Deductions').parentElement).toHaveTextContent('₹20.00');
    expect(within(summary).getByText('Grand total').parentElement).toHaveTextContent('₹180.00');
    expect(within(summary).getByRole('status')).toHaveTextContent('Filtered to 1 of 2');

    fireEvent.change(screen.getByLabelText('Search vouchers'), { target: { value: '' } });
    await waitFor(() => expect(screen.getByText('999')).toBeInTheDocument());
    expect(within(summary).getByText('Vouchers').parentElement).toHaveTextContent('2');

    fireEvent.change(screen.getByLabelText('Search vouchers'), { target: { value: '15/06/2024' } });
    await waitFor(() => expect(screen.queryByText('999')).not.toBeInTheDocument());
    expect(screen.getByText('181')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search vouchers'), { target: { value: 'no-such-voucher' } });
    expect(await screen.findByText('No vouchers match your search')).toBeInTheDocument();
    expect(
      screen.getByText(/Try a supplier name, voucher number, or date \(DD\/MM\/YYYY\)/i),
    ).toBeInTheDocument();
    expect(within(summary).getByText('Vouchers').parentElement).toHaveTextContent('0');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => expect(screen.getByText('999')).toBeInTheDocument());
    expect(within(summary).getByText('Vouchers').parentElement).toHaveTextContent('2');
  });

  it('hides the search box and leaves results unfiltered when search is disabled', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/settings')) return json(settingsBody(false));
      if (url.includes('/v1/vouchers/summary')) return json({ ...zeroSummary, data: { ...zeroSummary.data, voucherCount: 1 } });
      if (url.includes('/v1/vouchers?status=draft&limit=1')) return json({ data: [], meta: { total: 0 } });
      if (url.includes('/v1/vouchers?status=confirmed&limit=100')) {
        return json({ data: [listRow], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderDashboard();
    expect(await screen.findByText('999')).toBeInTheDocument();
    expect(screen.queryByLabelText('Search vouchers')).not.toBeInTheDocument();
    expect(screen.queryByText(/Type at least 2 characters to search/i)).not.toBeInTheDocument();
  });
});
