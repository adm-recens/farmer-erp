import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@farmer/ui';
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

function listBody(count = 1) {
  return {
    data: Array.from({ length: count }, (_, index) => ({
      id: index === 0 ? 'v1' : `v${index + 1}`,
      voucherNo: String(214 + index),
      voucherDate: '2024-04-26',
      status: 'draft',
      source: 'manual',
      agentName: 'A',
      supplierName: 'TK',
      totalQty: '8.00',
      grossTotal: '14580.00',
      deductionsTotal: '1956.00',
      grandTotal: '12624.00',
      imageId: 'img1',
      createdAt: '2024-04-26T00:00:00Z',
      extractionConfidence: 0.91,
    })),
    meta: { page: 1, limit: 20, total: count, totalPages: 1 },
  };
}

function setupFetch(options: {
  bulkFailures?: boolean;
  bulkCapError?: boolean;
  draftCount?: number;
  empty?: boolean;
} = {}) {
  const { bulkFailures = false, bulkCapError = false, draftCount = 1, empty = false } = options;
  const calls: string[] = [];
  const bulkBodies: { action: string; [key: string]: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url.includes('/v1/vouchers/bulk-actions')) {
      const body = JSON.parse(String(init?.body)) as { action: 'approve' | 'reject' };
      bulkBodies.push(body);
      if (bulkCapError) {
        return json({ error: { code: 'VALIDATION_ERROR', message: 'Too many drafts match (201); narrow the filters (max 200)', details: { matched: 201, max: 200 } } }, 400);
      }
      return json({
        data: {
          action: body.action,
          matched: draftCount,
          succeeded: bulkFailures ? 0 : draftCount,
          failed: bulkFailures
            ? [{ id: 'v1', voucherNo: '214', code: 'UNPROCESSABLE_VOUCHER', message: 'Cannot confirm voucher with no items' }]
            : [],
        },
      });
    }
    if (url.includes('/v1/vouchers/v1/confirm')) {
      return json({ data: { id: 'v1', status: 'confirmed' } });
    }
    if (url.match(/\/v1\/vouchers\/v1$/) && init?.method === 'DELETE') {
      return json({ data: { id: 'v1', deleted: true } });
    }
    if (url.includes('/v1/vouchers/suppliers')) {
      return json({
        data: [
          { id: 's1', name: 'TK', phone: '' },
          { id: 's2', name: 'Kisan Seeds', phone: '' },
        ],
      });
    }
    if (url.includes('/v1/vouchers?')) {
      if (empty) return json({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } });
      return json(listBody(draftCount));
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls, bulkBodies };
}

function renderList(initialPath = '/vouchers') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/vouchers" element={<VoucherListPage />} />
            <Route path="/vouchers/:id" element={<div>Detail</div>} />
            <Route path="/capture" element={<div>Capture</div>} />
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

describe('VoucherListPage', () => {
  it('renders voucher rows, filters by status, and applies supplier and date filters', async () => {
    const { calls } = setupFetch();
    renderList();

    expect(await screen.findByText('214')).toBeInTheDocument();
    expect(await screen.findByText(/12,624\.00/)).toBeInTheDocument();
    expect(screen.getByText('91% AI')).toBeInTheDocument();
    expect(screen.getByTestId('voucher-supplier')).toHaveTextContent('TK');
    expect(screen.getByTestId('voucher-agent')).toHaveTextContent('Agent: A');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Drafts' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('status=draft');
    });
    await waitFor(() => {
      expect(calls.some((url) => url.includes('status=draft'))).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const supplierInput = await screen.findByLabelText('Supplier search');
    await user.type(supplierInput, 'K');
    const option = await screen.findByRole('option', { name: 'Kisan Seeds' });
    await user.click(option);

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('supplierId=s2');
    });
    await waitFor(() => {
      expect(calls.some((url) => url.includes('supplierId=s2'))).toBe(true);
    });

    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2024-04-01' } });
    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('from=2024-04-01');
    });
    await waitFor(() => {
      expect(calls.some((url) => url.includes('from=2024-04-01'))).toBe(true);
    });
  });

  it('shows a draft receipt thumbnail and opens the full image', async () => {
    setupFetch();
    renderList();
    await screen.findByText('214');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /open image: voucher 214 receipt/i }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', '/api/v1/images/img1/content');
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
  });

  it('shows filter guidance when nothing matches and clears the filters', async () => {
    setupFetch({ empty: true });
    renderList('/vouchers?supplierId=s1');

    expect(await screen.findByText('No vouchers match these filters')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(screen.getByTestId('location')).not.toHaveTextContent('supplierId=');
    });
  });

  it('approves a draft from the list with one tap', async () => {
    const { calls } = setupFetch();
    renderList();
    await screen.findByText('214');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /approve voucher 214/i }));

    await waitFor(() => {
      expect(calls.some((call) => call.startsWith('POST') && call.includes('/v1/vouchers/v1/confirm'))).toBe(true);
    });
    expect(await screen.findByText(/Voucher 214 approved/i)).toBeInTheDocument();
  });

  it('requires confirmation before rejecting a draft', async () => {
    const { calls } = setupFetch();
    renderList();
    await screen.findByText('214');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /reject voucher 214/i }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: /cancel/i }));
    expect(calls.some((call) => call.startsWith('DELETE'))).toBe(false);

    await user.click(screen.getByRole('button', { name: /reject voucher 214/i }));
    const dialogAgain = await screen.findByRole('alertdialog');
    await user.click(within(dialogAgain).getByRole('button', { name: /reject draft/i }));

    await waitFor(() => {
      expect(calls.some((call) => call.startsWith('DELETE') && call.includes('/v1/vouchers/v1'))).toBe(true);
    });
    expect(await screen.findByText(/Draft 214 rejected/i)).toBeInTheDocument();
  });

  it('approves all filtered drafts from the Drafts toolbar', async () => {
    const { bulkBodies } = setupFetch({ draftCount: 2 });
    renderList('/vouchers?status=draft&supplierId=s1');
    expect(await screen.findByText('214')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /approve all 2/i }));
    const dialog = await screen.findByRole('alertdialog');
    const approveButton = within(dialog).getByRole('button', { name: 'Approve all' });
    expect(approveButton.getAttribute('style')).toContain('--color-primary-bg');
    await user.click(approveButton);

    await waitFor(() => expect(bulkBodies).toHaveLength(1));
    expect(bulkBodies[0]).toMatchObject({ action: 'approve', supplierId: 's1' });
    expect(await screen.findByText(/Approved 2 of 2 drafts/i)).toBeInTheDocument();
  });

  it('rejects all drafts only after the destructive confirmation', async () => {
    const { bulkBodies } = setupFetch({ draftCount: 2 });
    renderList('/vouchers?status=draft');
    expect(await screen.findByText('214')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /reject all 2/i }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(/soft-deleted/i);
    const rejectButton = within(dialog).getByRole('button', { name: 'Reject all' });
    expect(rejectButton.getAttribute('style')).toContain('--color-danger-button');
    await user.click(rejectButton);

    await waitFor(() => expect(bulkBodies).toHaveLength(1));
    expect(bulkBodies[0]).toMatchObject({ action: 'reject' });
    expect(await screen.findByText(/Rejected 2 of 2 drafts/i)).toBeInTheDocument();
  });

  it('reports bulk failures with voucher numbers', async () => {
    setupFetch({ bulkFailures: true, draftCount: 2 });
    renderList('/vouchers?status=draft');
    expect(await screen.findByText('214')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /approve all 2/i }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve all' }));

    expect(await screen.findByText(/214 \(UNPROCESSABLE_VOUCHER\)/i)).toBeInTheDocument();
  });

  it('shows the server message when the bulk filter is too broad', async () => {
    setupFetch({ bulkCapError: true, draftCount: 2 });
    renderList('/vouchers?status=draft');
    expect(await screen.findByText('214')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /approve all 2/i }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve all' }));
    expect(await screen.findByText(/Too many drafts match \(201\)/i)).toBeInTheDocument();
  });
});
