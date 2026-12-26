import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banner, Button, Field, NumericInput, Skeleton, useToast } from '@farmer/ui';
import { apiRequest } from '../../api/client.js';
import { userMessage } from '../../api/errors.js';
import { useAuth } from '../../hooks/useAuth.js';
import { getSettings, updateSettings } from '../vouchers/api.js';

interface ModuleInfo {
  id: string;
  name: string;
}

const cardStyle = {
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 'var(--space-3)',
  padding: 'var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
};

const formStyle = {
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 'var(--space-3)',
};

const inputStyle = {
  width: '100%',
  minHeight: '44px',
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  fontSize: '1rem',
  fontFamily: 'inherit',
  boxSizing: 'border-box' as const,
};

const listStyle = {
  margin: 0,
  paddingLeft: 'var(--space-4)',
  color: 'var(--color-muted)',
};

export function SettingsPage(): JSX.Element {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { me, logout } = useAuth();

  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const modules = useQuery({
    queryKey: ['modules'],
    queryFn: () => apiRequest<{ modules: ModuleInfo[] }>('/v1/modules'),
  });

  const [timezone, setTimezone] = useState('');
  const [currency, setCurrency] = useState('');
  const [tolerance, setTolerance] = useState('');

  useEffect(() => {
    if (!settings.data) return;
    setTimezone(settings.data.timezone);
    setCurrency(settings.data.currency);
    setTolerance(String(settings.data.roundingTolerancePaise));
  }, [settings.data]);

  const save = useMutation({
    mutationFn: () =>
      updateSettings({
        timezone,
        currency,
        roundingTolerancePaise: Number(tolerance),
      }),
    onSuccess: () => {
      toast.show('Settings saved');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
  });

  if (settings.isLoading) {
    return (
      <div role="status" aria-live="polite">
        <Skeleton lines={3} />
      </div>
    );
  }

  if (settings.isError || !settings.data) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <Banner tone="error">Could not load settings. {userMessage(settings.error)}</Banner>
        <Button variant="secondary" onClick={() => settings.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <section style={cardStyle} aria-label="Preferences">
        <h2 style={{ margin: 0, fontSize: '1rem' }}>Preferences</h2>
        <form
          style={formStyle}
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <Field label="Timezone" htmlFor="settings-timezone">
            <input
              id="settings-timezone"
              type="text"
              style={inputStyle}
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
            />
          </Field>
          <Field label="Currency" htmlFor="settings-currency">
            <input
              id="settings-currency"
              type="text"
              style={inputStyle}
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
            />
          </Field>
          <Field label="Rounding tolerance (paise)" htmlFor="settings-tolerance">
            <NumericInput
              id="settings-tolerance"
              value={tolerance}
              onChange={setTolerance}
            />
          </Field>
          <div>
            <Button type="submit" loading={save.isPending}>
              Save settings
            </Button>
          </div>
          {save.isError ? <Banner tone="error">{userMessage(save.error)}</Banner> : null}
        </form>
      </section>

      <section style={cardStyle} aria-labelledby="modules-heading">
        <h2 id="modules-heading" style={{ fontSize: '1rem', margin: 0 }}>
          Enabled modules
        </h2>
        {modules.isLoading ? (
          <div role="status" aria-live="polite">
            Loading modules…
          </div>
        ) : modules.isError ? (
          <Banner tone="error">Could not load modules. {userMessage(modules.error)}</Banner>
        ) : (
          <ul style={listStyle}>
            {(modules.data?.modules ?? []).map((module) => (
              <li key={module.id}>{module.name}</li>
            ))}
          </ul>
        )}
      </section>

      {me.data?.pinRequired ? (
        <div style={cardStyle}>
          <Button variant="secondary" loading={logout.isPending} onClick={() => logout.mutate()}>
            Log out
          </Button>
        </div>
      ) : null}
    </div>
  );
}
