import { useState, type ReactNode } from 'react';
import { Banner, Button, Field } from '@farmer/ui';
import { userMessage } from '../api/errors.js';
import { useAuth } from '../hooks/useAuth.js';
export function AuthGate({ children }: { children: ReactNode }) {
  const { me, login } = useAuth();
  const [pin, setPin] = useState('');
  if (me.isLoading) return <div role="status" aria-live="polite">Loading…</div>;
  if (me.isError) return <Banner tone="error">Could not check sign-in. {userMessage(me.error)}</Banner>;
  const data = me.data;
  if (!data || !data.pinRequired || data.authenticated) return <>{children}</>;
  return (
    <main style={{ padding: 24, maxWidth: 420, margin: '0 auto' }}>
      <h1>Enter PIN</h1>
      <form onSubmit={(e) => { e.preventDefault(); login.mutate(pin); }}>
        <Field label="PIN" htmlFor="pin" error={login.isError ? 'Incorrect PIN' : undefined}>
          <input
            id="pin"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            style={{
              minHeight: '44px',
              padding: 'var(--space-2) var(--space-3)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
              background: 'var(--color-surface)',
              color: 'var(--color-text)',
              fontSize: '1rem',
              fontFamily: 'inherit',
              fontVariantNumeric: 'tabular-nums',
            }}
          />
        </Field>
        <Button type="submit" loading={login.isPending} disabled={!pin}>Sign in</Button>
      </form>
    </main>
  );
}
