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
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/capture']}>
        <Routes>
          <Route path="/capture" element={<CapturePage />} />
          <Route path="/vouchers/:id/edit" element={<LocationSpy />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function selectPhoto() {
  const user = userEvent.setup();
  const file = new File(['image'], 'receipt.jpg', { type: 'image/jpeg' });
  await user.upload(screen.getByLabelText('Take photo'), file);
  const uploadButton = screen.getByRole('button', { name: /upload & extract/i });
  await waitFor(() => expect(uploadButton).toBeEnabled());
  return { user, uploadButton };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('CapturePage', () => {
  it('navigates to the edit page after a successful scan', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        return json({ data: { id: 'v1', status: 'draft' } }, 201);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, uploadButton } = await selectPhoto();
    await user.click(uploadButton);

    expect(await screen.findByTestId('location')).toHaveTextContent(
      /\/vouchers\/v1\/edit\?created=1/,
    );
  });

  it('shows a manual fallback when the scan fails', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1/vouchers/scan')) {
        return json(
          {
            error: {
              code: 'AI_UNAVAILABLE',
              message: 'AI failed',
              details: { imageId: 'img1' },
            },
          },
          502,
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, uploadButton } = await selectPhoto();
    await user.click(uploadButton);

    const card = await screen.findByRole('alert');
    expect(card).toHaveTextContent(/AI temporarily unavailable/i);
    expect(
      screen.getByRole('button', { name: /enter manually with this photo/i }),
    ).toBeInTheDocument();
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
    const { user, uploadButton } = await selectPhoto();
    await user.click(uploadButton);

    expect(await screen.findByRole('button', { name: /save draft/i })).toBeInTheDocument();
  });

  it('shows a progress note while the scan is running', async () => {
    let resolveScan: (r: Response) => void = () => {};
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveScan = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderCapture();
    const { user, uploadButton } = await selectPhoto();
    await user.click(uploadButton);

    expect(await screen.findByText(/extracting with AI/i)).toBeInTheDocument();
    resolveScan(json({ data: { id: 'v1', status: 'draft' } }, 201));
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(
        /\/vouchers\/v1\/edit\?created=1/,
      ),
    );
  });
});
