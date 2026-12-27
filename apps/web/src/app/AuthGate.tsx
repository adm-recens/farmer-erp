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
    <main
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--space-4)',
        boxSizing: 'border-box',
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 'min(100%, 24rem)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-4)',
          padding: 'var(--space-5)',
        }}
      >
        <div>
          <h1 className="display" style={{ margin: 0 }}>Enter PIN</h1>
          <p style={{ margin: 'var(--space-1) 0 0', color: 'var(--color-muted)', fontSize: '0.875rem' }}>
            Sign in to continue.
          </p>
        </div>
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
          onSubmit={(e) => {
            e.preventDefault();
            login.mutate(pin);
          }}
        >
          <Field label="PIN" htmlFor="pin" error={login.isError ? 'Incorrect PIN' : undefined}>
            <input
              id="pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="input"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            />
          </Field>
          <Button type="submit" loading={login.isPending} disabled={!pin} style={{ width: '100%' }}>
            Sign in
          </Button>
        </form>
      </div>
    </main>
  );
}
