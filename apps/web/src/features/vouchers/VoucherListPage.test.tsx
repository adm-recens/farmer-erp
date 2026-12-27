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
      grandTotal: '12624.00',
      imageId: null,
      createdAt: '2024-04-26T00:00:00Z',
      extractionConfidence: 0.91,
    })),
    meta: { page: 1, limit: 20, total: count, totalPages: 1 },
  };
}

function setupFetch(searchEnabled = true, bulkFailures = false, bulkCapError = false, draftCount = 1) {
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
    if (url.includes('/v1/settings')) {
      return json({ data: { timezone: 'Asia/Kolkata', currency: 'INR', roundingTolerancePaise: 100, searchEnabled } });
    }
    if (url.includes('/v1/vouchers/v1/confirm')) {
      return json({ data: { id: 'v1', status: 'confirmed' } });
    }
    if (url.match(/\/v1\/vouchers\/v1$/) && init?.method === 'DELETE') {
      return json({ data: { id: 'v1', deleted: true } });
    }
    if (url.includes('/v1/vouchers/agents')) {
      return json({ data: [{ id: 'a1', name: 'A', address: '', phone: '' }] });
    }
    if (url.includes('/v1/vouchers/suppliers')) {
      return json({ data: [{ id: 's1', name: 'TK', phone: '' }] });
    }
    if (url.includes('/v1/vouchers?')) {
      if (url.includes('q=NOPE')) {
        return json({ data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } });
      }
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
  it('renders voucher cards, filters by status, and applies the agent lookup', async () => {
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
    await user.selectOptions(await screen.findByLabelText('Agent'), 'a1');

    await waitFor(() => {
      expect(calls.some((url) => url.includes('agentId=a1'))).toBe(true);
    });
  });

  it('requires two characters, searches the server, and guides when nothing matches', async () => {
    const { calls } = setupFetch();
    renderList();
    await screen.findByText('214');
    const search = screen.getByLabelText('Search vouchers');

    fireEvent.change(search, { target: { value: 'T' } });
    expect(await screen.findByText('Type at least 2 characters to search.')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(calls.some((call) => call.includes('q='))).toBe(false);
    expect(screen.getByTestId('location')).not.toHaveTextContent('q=');

    fireEvent.change(search, { target: { value: 'TK' } });
    await waitFor(() => expect(calls.some((call) => call.includes('q=TK'))).toBe(true));
    expect(screen.getByTestId('location')).toHaveTextContent('q=TK');

    fireEvent.change(search, { target: { value: 'NOPE' } });
    expect(await screen.findByText('No vouchers match your search')).toBeInTheDocument();
    expect(
      screen.getByText(/Try a supplier name, voucher number, or date \(DD\/MM\/YYYY\)/i),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => expect(screen.getByTestId('location')).not.toHaveTextContent('q='));
    expect(await screen.findByText('214')).toBeInTheDocument();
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

  it('hides search and strips q from the URL when search is disabled', async () => {
    const { calls } = setupFetch(false);
    renderList('/vouchers?q=214');

    expect(await screen.findByText('214')).toBeInTheDocument();
    expect(screen.queryByLabelText('Search vouchers')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).not.toHaveTextContent('q='));
    expect(calls.some((call) => call.includes('q=214'))).toBe(false);
  });

  it('approves all filtered drafts from the Drafts toolbar', async () => {
    const { bulkBodies } = setupFetch(true, false, false, 2);
    renderList('/vouchers?status=draft&supplierId=s1');
    expect(await screen.findByText('214')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /approve all 2/i }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Approve all' }));

    await waitFor(() => expect(bulkBodies).toHaveLength(1));
    expect(bulkBodies[0]).toMatchObject({ action: 'approve', supplierId: 's1' });
    expect(await screen.findByText(/Approved 2 of 2 drafts/i)).toBeInTheDocument();
  });

  it('rejects all drafts only after the destructive confirmation', async () => {
    const { bulkBodies } = setupFetch(true, false, false, 2);
    renderList('/vouchers?status=draft');
    expect(await screen.findByText('214')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /reject all 2/i }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(/soft-deleted/i);
    await user.click(within(dialog).getByRole('button', { name: 'Reject all' }));

    await waitFor(() => expect(bulkBodies).toHaveLength(1));
    expect(bulkBodies[0]).toMatchObject({ action: 'reject' });
    expect(await screen.findByText(/Rejected 2 of 2 drafts/i)).toBeInTheDocument();
  });

  it('reports bulk failures with voucher numbers', async () => {
    setupFetch(true, true, false, 2);
    renderList('/vouchers?status=draft');
    expect(await screen.findByText('214')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /approve all 2/i }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve all' }));

    expect(await screen.findByText(/214 \(UNPROCESSABLE_VOUCHER\)/i)).toBeInTheDocument();
  });

  it('shows the server message when the bulk filter is too broad', async () => {
    setupFetch(true, false, true, 2);
    renderList('/vouchers?status=draft');
    expect(await screen.findByText('214')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /approve all 2/i }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve all' }));
    expect(await screen.findByText(/Too many drafts match \(201\)/i)).toBeInTheDocument();
  });
});
