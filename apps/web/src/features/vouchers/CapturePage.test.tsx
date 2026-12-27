import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CapturePage } from './CapturePage.js';

vi.mock('./image.js', () => ({
  prepareImage: vi.fn(async () => ({
    blob: new Blob(['prepared'], { type: 'image/jpeg' }),
    previewUrl: 'blob:preview',
  })),
}));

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

function renderCapture() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = (
    <Routes>
      <Route path="/capture" element={<CapturePage />} />
      <Route path="/vouchers/:id/edit" element={<LocationSpy />} />
      <Route path="/vouchers/:id" element={<LocationSpy />} />
      <Route path="/vouchers" element={<LocationSpy />} />
    </Routes>
  );
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/capture']}>{router}</MemoryRouter>
    </QueryClientProvider>,
  );
}

function makeFile(name = 'receipt.jpg', lastModified = 1): File {
  return new File(['image'], name, { type: 'image/jpeg', lastModified });
}

async function selectPhoto(file = makeFile()) {
  const user = userEvent.setup();
  await user.upload(screen.getByLabelText('Take photo'), file);
  const extract = await screen.findByRole('button', { name: /extract receipt/i });
  await waitFor(() => expect(extract).toBeEnabled());
  return { user, extract };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CapturePage', () => {
  it('navigates to the edit page after a successful single scan', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        return json({ data: { id: 'v1', status: 'draft', voucherNo: '214' } }, 201);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, extract } = await selectPhoto();
    await user.click(extract);

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/\/vouchers\/v1\/edit\?created=1/),
    );
  });

  it('shows a manual fallback when a single scan fails and can open it', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        return json(
          { error: { code: 'AI_UNAVAILABLE', message: 'AI failed', details: { imageId: 'img1' } } },
          502,
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, extract } = await selectPhoto();
    await user.click(extract);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/AI temporarily unavailable/i);
    await user.click(screen.getByRole('button', { name: /enter manually with this photo/i }));
    expect(await screen.findByRole('button', { name: /save draft/i })).toBeInTheDocument();
  });

  it('defaults to manual entry when AI is disabled', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        return json({ error: { code: 'AI_DISABLED', message: 'disabled' } }, 503);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, extract } = await selectPhoto();
    await user.click(extract);

    expect(await screen.findByRole('button', { name: /save draft/i })).toBeInTheDocument();
  });

  it('shows extracting progress while a scan is running', async () => {
    let resolveScan: (r: Response) => void = () => {};
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveScan = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, extract } = await selectPhoto();
    await user.click(extract);

    expect(await screen.findByText(/extracting with AI/i)).toBeInTheDocument();
    resolveScan(json({ data: { id: 'v1', status: 'draft', voucherNo: '214' } }, 201));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/\/vouchers\/v1\/edit\?created=1/),
    );
  });

  it('processes multiple receipts and links drafts for review', async () => {
    let call = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        call += 1;
        return json({ data: { id: `v${call}`, status: 'draft', voucherNo: String(100 + call) } }, 201);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Choose receipts'), [
      makeFile('a.jpg', 1),
      makeFile('b.jpg', 2),
      makeFile('c.jpg', 3),
    ]);
    await user.click(await screen.findByRole('button', { name: /extract 3 receipts/i }));

    expect(await screen.findByText('3 receipts processed')).toBeInTheDocument();
    expect(screen.getByText(/3 drafts ready/)).toBeInTheDocument();
    expect(screen.getByText('Draft ready · Voucher 101')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /review 3 drafts/i }));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/vouchers?status=draft'),
    );
  });

  it('honors the configured upload cap', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/settings')) {
        return json({ data: { timezone: 'Asia/Kolkata', currency: 'INR', roundingTolerancePaise: 100, searchEnabled: true, voucherMaxUploadItems: 3 } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Choose receipts'), [
      makeFile('a.jpg', 1),
      makeFile('b.jpg', 2),
      makeFile('c.jpg', 3),
      makeFile('d.jpg', 4),
    ]);
    expect(await screen.findByText(/Receipts \(3 of 3\)/)).toBeInTheDocument();
    expect(screen.getByText(/1 over the 3 limit/)).toBeInTheDocument();
  });

  it('keeps the first 25 files and reports the overflow', async () => {
    renderCapture();
    const user = userEvent.setup();
    const files = Array.from({ length: 26 }, (_, i) => makeFile(`r-${i}.jpg`, i + 1));
    await user.upload(screen.getByLabelText('Choose receipts'), files);
    expect(await screen.findByText(/Receipts \(25 of 25\)/)).toBeInTheDocument();
    expect(screen.getByText(/1 over the 25 limit/)).toBeInTheDocument();
  });

  it('skips duplicate selections', async () => {
    renderCapture();
    const user = userEvent.setup();
    const file = makeFile('same.jpg', 5);
    await user.upload(screen.getByLabelText('Choose receipts'), [file, file]);
    expect(await screen.findByText(/1 already selected/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('marks a duplicate response as already added with a link', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        return json(
          {
            error: {
              code: 'DUPLICATE_IMAGE',
              message: 'duplicate',
              details: { existingVoucherId: 'existing-1' },
            },
          },
          409,
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, extract } = await selectPhoto();
    await user.click(extract);

    const link = await screen.findByRole('link', { name: /open voucher/i });
    expect(link).toHaveAttribute('href', '/vouchers/existing-1');
    expect(screen.getAllByText(/already added/i).length).toBeGreaterThan(0);
  });

  it('asks before a possible duplicate and rescans with an override', async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.includes('/v1/vouchers/scan')) {
        if (url.includes('allowPossibleDuplicate=1')) {
          return json({ data: { id: 'v2', status: 'draft', voucherNo: '240' } }, 201);
        }
        return json(
          {
            error: {
              code: 'POSSIBLE_DUPLICATE_IMAGE',
              message: 'looks similar',
              details: {
                existingVoucherId: 'existing-2',
                existingVoucherNo: '214',
                existingVoucherDate: '2024-04-26',
                existingSupplierName: 'TK',
                distance: 9,
              },
            },
          },
          409,
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, extract } = await selectPhoto();
    await user.click(extract);

    expect(await screen.findByText(/possible duplicate · voucher 214/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open voucher/i })).toHaveAttribute('href', '/vouchers/existing-2');
    await user.click(screen.getByRole('button', { name: /scan anyway/i }));

    await waitFor(() => expect(urls.some((url) => url.includes('allowPossibleDuplicate=1'))).toBe(true));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/\/vouchers\/v2\/edit\?created=1/),
    );
  });

  it('links the existing voucher when manual upload is a duplicate photo', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        return json({ error: { code: 'AI_DISABLED', message: 'disabled' } }, 503);
      }
      if (url.includes('/v1/images')) {
        return json(
          {
            error: {
              code: 'DUPLICATE_IMAGE',
              message: 'duplicate',
              details: {
                existingVoucherId: 'existing-9',
                existingVoucherNo: '214',
                existingVoucherDate: '2024-11-26',
                existingSupplierName: 'TK',
                match: 'image',
              },
            },
          },
          409,
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, extract } = await selectPhoto();
    await user.click(extract);
    await screen.findByRole('button', { name: /save draft/i });

    await user.type(screen.getByLabelText('Supplier Name'), 'TK');
    await user.type(screen.getByLabelText('Voucher No'), '240');
    await user.type(screen.getByLabelText('Voucher Date'), '2024-11-26');
    await user.type(screen.getByLabelText('Agent Name'), 'AHMED');
    await user.type(screen.getByLabelText('Quantity'), '1');
    await user.type(screen.getByLabelText('Price'), '100');
    await user.type(screen.getByLabelText('Grand total'), '100');
    await user.click(screen.getByRole('button', { name: /save draft/i }));

    expect(await screen.findByText(/is already on an existing voucher/i)).toBeInTheDocument();
    expect(screen.getByText(/26\/11\/2024/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open voucher/i })).toHaveAttribute('href', '/vouchers/existing-9');
  });

  it('retries a failed receipt with the same idempotency key', async () => {
    const keys: string[] = [];
    let call = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        call += 1;
        const headers = (init?.headers ?? {}) as Record<string, string>;
        if (headers['Idempotency-Key']) keys.push(headers['Idempotency-Key']);
        if (call === 1) {
          return json({ error: { code: 'AI_UNAVAILABLE', message: 'busy' } }, 502);
        }
        return json({ data: { id: 'v1', status: 'draft', voucherNo: '214' } }, 201);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, extract } = await selectPhoto();
    await user.click(extract);

    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: /^retry$/i }));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/\/vouchers\/v1\/edit\?created=1/),
    );
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('disables extraction when offline', async () => {
    const spy = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    renderCapture();
    expect(await screen.findByText(/No connection — actions disabled/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Take photo'), makeFile());
    expect(await screen.findByRole('button', { name: /extract receipt/i })).toBeDisabled();
    spy.mockRestore();
  });

  it('removes all failed and duplicate issues, leaving only processed drafts', async () => {
    let call = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        call += 1;
        if (call === 1) return json({ data: { id: 'v1', status: 'draft', voucherNo: '214' } }, 201);
        if (call === 2) {
          return json({ error: { code: 'DUPLICATE_IMAGE', message: 'duplicate', details: { existingVoucherId: 'existing-1' } } }, 409);
        }
        return json({ error: { code: 'NOT_A_VOUCHER', message: 'not a voucher' } }, 422);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Choose receipts'), [
      makeFile('ok.jpg', 1),
      makeFile('dup.jpg', 2),
      makeFile('bad.jpg', 3),
    ]);
    await user.click(await screen.findByRole('button', { name: /extract 3 receipts/i }));
    expect(await screen.findByText('3 receipts processed')).toBeInTheDocument();
    expect(screen.getByText(/1 draft ready/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /remove all issues \(2\)/i }));
    expect(await screen.findByText(/Removed 2 issue items/i)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText(/1 draft ready/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /review 1 draft/i })).toBeInTheDocument();
  });
});
