import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@farmer/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage } from './SettingsPage.js';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

interface Call {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

function setupFetch(): Call[] {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });
    if (url.includes('/v1/auth/me')) {
      return json({ data: { authenticated: true, pinRequired: false } });
    }
    if (url.includes('/v1/modules')) {
      return json({ data: { modules: [{ id: 'vouchers', name: 'Vouchers', version: '1.0.0' }] } });
    }
    if (url.includes('/v1/settings') && method === 'PATCH') {
      return json({ data: { timezone: 'Asia/Kolkata', currency: 'INR', roundingTolerancePaise: 250, searchEnabled: false, voucherMaxUploadItems: Number(body?.voucherMaxUploadItems ?? 25) } });
    }
    if (url.includes('/v1/settings')) {
      return json({ data: { timezone: 'Asia/Kolkata', currency: 'INR', roundingTolerancePaise: 100, searchEnabled: true, voucherMaxUploadItems: 25 } });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

function renderSettings() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/settings']}>
          <SettingsPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SettingsPage', () => {
  it('loads settings and modules, then patches the rounding tolerance', async () => {
    const calls = setupFetch();
    renderSettings();

    expect(await screen.findByText('Vouchers')).toBeInTheDocument();

    const toleranceInput = await screen.findByLabelText(/rounding tolerance/i);
    expect(toleranceInput).toHaveValue('100');

    const user = userEvent.setup();
    const searchSwitch = screen.getByRole('switch', { name: /enable search/i });
    expect(searchSwitch).toHaveAttribute('aria-checked', 'true');
    await user.click(searchSwitch);
    expect(searchSwitch).toHaveAttribute('aria-checked', 'false');
    await user.clear(toleranceInput);
    await user.type(toleranceInput, '250');
    await user.click(screen.getByRole('button', { name: /save settings/i }));

    await waitFor(() => {
      const patch = calls.find(
        (call) => call.method === 'PATCH' && call.url.includes('/api/v1/settings'),
      );
      expect(patch).toBeTruthy();
      expect(patch?.body).toMatchObject({ roundingTolerancePaise: 250, searchEnabled: false });
    });
  });

  it('saves the voucher upload cap from the Vouchers section', async () => {
    const calls = setupFetch();
    renderSettings();
    expect(await screen.findByText('Vouchers')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Vouchers' }));
    const maxInput = await screen.findByLabelText(/max receipts per upload/i);
    expect(maxInput).toHaveValue('25');
    await user.clear(maxInput);
    await user.type(maxInput, '100');
    await user.click(screen.getByRole('button', { name: /save vouchers/i }));

    await waitFor(() => {
      const patch = calls.find(
        (call) => call.method === 'PATCH' && call.body?.voucherMaxUploadItems === 100,
      );
      expect(patch).toBeTruthy();
    });
  });

  it('shows modules and system information', async () => {
    setupFetch();
    renderSettings();
    expect(await screen.findByText('Vouchers')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Modules' }));
    expect(await screen.findAllByText('Vouchers')).not.toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'System' }));
    expect(await screen.findByText(/v1\.0\.3\.0/)).toBeInTheDocument();
    expect(await screen.findByText(/LAN trust/i)).toBeInTheDocument();
  });

  it('keeps unsaved edits in the other section after a save', async () => {
    setupFetch();
    renderSettings();
    expect(await screen.findByText('Vouchers')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Vouchers' }));
    const maxInput = await screen.findByLabelText(/max receipts per upload/i);
    await user.clear(maxInput);
    await user.type(maxInput, '90');

    await user.click(screen.getByRole('button', { name: 'General' }));
    const tolerance = await screen.findByLabelText(/rounding tolerance/i);
    await user.clear(tolerance);
    await user.type(tolerance, '150');
    await user.click(screen.getByRole('button', { name: /save settings/i }));
    await waitFor(() => expect(screen.getByText(/General settings saved/i)).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Vouchers' }));
    expect(await screen.findByLabelText(/max receipts per upload/i)).toHaveValue('90');
  });

  it('shows the About feature history', async () => {
    setupFetch();
    renderSettings();
    expect(await screen.findByText('Vouchers')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'About' }));
    expect(await screen.findByText('Feature history')).toBeInTheDocument();
    expect(await screen.findByText(/v1\.0\.3\.0 · Visual duplicate detection/)).toBeInTheDocument();
    expect(await screen.findByText(/v1\.0\.2\.10 · Dashboard pagination/)).toBeInTheDocument();
    expect(await screen.findByText(/v1\.0\.1\.2 · ERP settings/)).toBeInTheDocument();
    expect(await screen.findByText(/Retroactive entries are recorded/)).toBeInTheDocument();
  });
});
