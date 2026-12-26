import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthGate } from './AuthGate.js';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AuthGate', () => {
  it('shows PIN entry, submits the PIN, then reveals protected children', async () => {
    let authenticated = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/me')) {
        return json({ data: { authenticated, pinRequired: true } });
      }
      if (url.endsWith('/v1/auth/pin') && init?.method === 'POST') {
        authenticated = true;
        return json({ data: { authenticated: true, pinRequired: true } });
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
          <AuthGate>
            <div>Protected content</div>
          </AuthGate>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Enter PIN')).toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('PIN'), '1234');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      const pinCall = fetchMock.mock.calls.find((call) =>
        String(call[0]).endsWith('/v1/auth/pin'),
      );
      expect(pinCall).toBeTruthy();
      expect(pinCall?.[1]?.body).toBe(JSON.stringify({ pin: '1234' }));
    });

    expect(await screen.findByText('Protected content')).toBeInTheDocument();
  });
});
