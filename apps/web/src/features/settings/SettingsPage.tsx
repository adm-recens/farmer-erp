import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { APP_VERSION } from '@farmer/shared';
import {
  Banner,
  Button,
  NumericInput,
  PageHeader,
  Section,
  SettingRow,
  Skeleton,
  StatusChip,
  Switch,
  useToast,
} from '@farmer/ui';
import { apiRequest } from '../../api/client.js';
import { userMessage } from '../../api/errors.js';
import { useAuth } from '../../hooks/useAuth.js';
import { useMediaQuery } from '../../hooks/useMediaQuery.js';
import { getSettings, updateSettings } from '../vouchers/api.js';
import { FEATURE_NOTES, statusLabel } from './featureNotes.js';

interface ModuleInfo {
  id: string;
  name: string;
  version?: string;
}

const SECTIONS = [
  { value: 'general', label: 'General' },
  { value: 'vouchers', label: 'Vouchers' },
  { value: 'modules', label: 'Modules' },
  { value: 'system', label: 'System' },
  { value: 'about', label: 'About' },
] as const;

type SectionId = (typeof SECTIONS)[number]['value'];

const formStyle = {
  display: 'flex',
  flexDirection: 'column' as const,
};

const inputStyle = {
  width: '100%',
  boxSizing: 'border-box' as const,
  minHeight: '44px',
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  fontSize: 'var(--font-size-md)',
  fontFamily: 'inherit',
};

const saveRowStyle = {
  display: 'flex',
  justifyContent: 'flex-end',
  paddingTop: 'var(--space-3)',
};

const readOnlyStyle = {
  fontSize: 'var(--font-size-md)',
  color: 'var(--color-text)',
  fontVariantNumeric: 'tabular-nums',
};

function isSection(value: string | null): value is SectionId {
  return SECTIONS.some((section) => section.value === value);
}

export function SettingsPage(): JSX.Element {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { me, logout } = useAuth();
  const [params, setParams] = useSearchParams();
  const narrow = useMediaQuery('(max-width: 720px)');
  const requested = params.get('section');
  const section: SectionId = isSection(requested) ? requested : 'general';

  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const modules = useQuery({
    queryKey: ['modules'],
    queryFn: () => apiRequest<{ modules: ModuleInfo[] }>('/v1/modules'),
  });

  const [timezone, setTimezone] = useState('');
  const [currency, setCurrency] = useState('');
  const [tolerance, setTolerance] = useState('');
  const [searchEnabled, setSearchEnabled] = useState(true);
  const [maxUploads, setMaxUploads] = useState('25');
  const hydrated = useRef(false);

  useEffect(() => {
    if (!settings.data || hydrated.current) return;
    hydrated.current = true;
    setTimezone(settings.data.timezone);
    setCurrency(settings.data.currency);
    setTolerance(String(settings.data.roundingTolerancePaise));
    setSearchEnabled(settings.data.searchEnabled);
    setMaxUploads(String(settings.data.voucherMaxUploadItems));
  }, [settings.data]);

  const selectSection = (value: string) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('section', value);
      return next;
    }, { replace: true });
  };

  const saveGeneral = useMutation({
    mutationFn: () =>
      updateSettings({
        timezone,
        currency,
        roundingTolerancePaise: Number(tolerance),
        searchEnabled,
      }),
    onSuccess: () => {
      toast.show('General settings saved');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
  });

  const saveVouchers = useMutation({
    mutationFn: () => updateSettings({ voucherMaxUploadItems: Number(maxUploads) }),
    onSuccess: () => {
      toast.show('Voucher settings saved');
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

  const moduleCount = modules.data?.modules.length ?? 0;
  const voucherModule = modules.data?.modules.find((module) => module.id === 'vouchers');

  let panel;
  if (section === 'general') {
    panel = (
      <Section title="General" ariaLabel="General settings">
        <form
          style={formStyle}
          onSubmit={(event) => {
            event.preventDefault();
            saveGeneral.mutate();
          }}
        >
          <SettingRow
            label="Timezone"
            description="Display and date formatting timezone."
            htmlFor="settings-timezone"
            stacked={narrow}
            control={
              <input
                id="settings-timezone"
                type="text"
                style={{ ...inputStyle, width: narrow ? '100%' : '220px' }}
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
              />
            }
          />
          <SettingRow
            label="Currency"
            description="Three-letter currency code used across totals."
            htmlFor="settings-currency"
            stacked={narrow}
            control={
              <input
                id="settings-currency"
                type="text"
                style={{ ...inputStyle, width: narrow ? '100%' : '220px' }}
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              />
            }
          />
          <SettingRow
            label="Rounding tolerance (paise)"
            description="Allowed difference between printed and computed totals."
            htmlFor="settings-tolerance"
            stacked={narrow}
            control={
              <div style={{ width: narrow ? '100%' : '220px' }}>
                <NumericInput
                  id="settings-tolerance"
                  value={tolerance}
                  onChange={setTolerance}
                />
              </div>
            }
          />
          <Switch
            id="settings-search"
            label="Enable search"
            description="Show free-text search on Dashboard and Vouchers."
            checked={searchEnabled}
            onChange={setSearchEnabled}
          />
          <div style={saveRowStyle}>
            <Button type="submit" loading={saveGeneral.isPending}>
              Save settings
            </Button>
          </div>
          {saveGeneral.isError ? (
            <Banner tone="error">{userMessage(saveGeneral.error)}</Banner>
          ) : null}
        </form>
      </Section>
    );
  } else if (section === 'vouchers') {
    panel = (
      <Section title="Vouchers" ariaLabel="Voucher settings">
        <form
          style={formStyle}
          onSubmit={(event) => {
            event.preventDefault();
            saveVouchers.mutate();
          }}
        >
          <SettingRow
            label="Module"
            description={voucherModule ? `${voucherModule.id} · v${voucherModule.version ?? '1.0.0'}` : 'Voucher module'}
            control={<StatusChip status={voucherModule ? 'confirmed' : 'unknown'} label={voucherModule ? 'Enabled' : 'Not loaded'} />}
          />
          <SettingRow
            label="Max receipts per upload"
            description="1–100 receipts per capture batch. The server still scans one photo per request."
            htmlFor="settings-max-uploads"
            stacked={narrow}
            control={
              <div style={{ width: narrow ? '100%' : '220px' }}>
                <NumericInput
                  id="settings-max-uploads"
                  value={maxUploads}
                  onChange={setMaxUploads}
                />
              </div>
            }
          />
          <div style={saveRowStyle}>
            <Button type="submit" loading={saveVouchers.isPending}>
              Save vouchers
            </Button>
          </div>
          {saveVouchers.isError ? (
            <Banner tone="error">{userMessage(saveVouchers.error)}</Banner>
          ) : null}
        </form>
      </Section>
    );
  } else if (section === 'modules') {
    panel = (
      <Section title="Modules" ariaLabel="Modules">
        {modules.isLoading ? (
          <div role="status" aria-live="polite">Loading modules…</div>
        ) : modules.isError ? (
          <Banner tone="error">Could not load modules. {userMessage(modules.error)}</Banner>
        ) : (modules.data?.modules ?? []).length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-muted)' }}>No modules enabled.</p>
        ) : (
          <div>
            {(modules.data?.modules ?? []).map((module) => (
              <SettingRow
                key={module.id}
                label={module.name}
                description={`${module.id} · v${module.version ?? '1.0.0'}`}
                control={<StatusChip status="confirmed" label="Enabled" />}
              />
            ))}
          </div>
        )}
      </Section>
    );
  } else if (section === 'about') {
    panel = (
      <Section title="About" ariaLabel="About">
        <SettingRow
          label="Application"
          description="Farmer voucher digitization and ERP workspace."
          control={<span style={readOnlyStyle}>Farmer App</span>}
        />
        <SettingRow
          label="Current version"
          description="Version recorded in VERSION and the app footer."
          control={<span style={readOnlyStyle}>v{APP_VERSION}</span>}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', paddingTop: 'var(--space-3)' }}>
          <h3 style={{ margin: 0, fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-semibold)' }}>
            Feature history
          </h3>
          {FEATURE_NOTES.map((note) => (
            <article
              key={note.version}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-1)',
                paddingTop: 'var(--space-3)',
                borderTop: '1px solid var(--color-border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                <strong style={{ fontSize: 'var(--font-size-md)' }}>
                  v{note.version} · {note.title}
                </strong>
                <StatusChip
                  status={note.status === 'current' ? 'confirmed' : 'unknown'}
                  label={statusLabel(note.status)}
                />
              </div>
              <ul style={{ margin: 0, paddingLeft: 'var(--space-4)', color: 'var(--color-muted)', fontSize: 'var(--font-size-sm)' }}>
                {note.notes.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </article>
          ))}
          <p style={{ margin: 'var(--space-2) 0 0', color: 'var(--color-muted)', fontSize: 'var(--font-size-xs)' }}>
            Retroactive entries are recorded in CHANGELOG.md without changing VERSION or creating a tag.
          </p>
        </div>
      </Section>
    );
  } else {
    panel = (
      <Section title="System" ariaLabel="System">
        <SettingRow
          label="Application version"
          description="Running web application version."
          control={<span style={readOnlyStyle}>v{APP_VERSION}</span>}
        />
        <SettingRow
          label="Authentication"
          description="How this installation protects the API."
          control={
            <span style={readOnlyStyle}>
              {me.isLoading ? 'Loading…' : me.data?.pinRequired ? 'PIN required' : 'LAN trust'}
            </span>
          }
        />
        <SettingRow
          label="Enabled modules"
          description="Active modules exposed by the server."
          control={<span style={readOnlyStyle}>{modules.isError ? 'Unavailable' : modules.isLoading ? '…' : moduleCount}</span>}
        />
        {me.data?.pinRequired ? (
          <div style={{ ...saveRowStyle, justifyContent: 'flex-start' }}>
            <Button
              variant="secondary"
              loading={logout.isPending}
              onClick={() => logout.mutate()}
            >
              Log out
            </Button>
          </div>
        ) : null}
      </Section>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <PageHeader
        title="Application Settings"
        subtitle="Manage workspace preferences, voucher capture limits, modules and system information."
      />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: narrow ? '1fr' : '168px minmax(0, 1fr)',
          gap: 'var(--space-4)',
          alignItems: 'start',
        }}
      >
        <nav aria-label="Settings sections">
          {narrow ? (
            <div
              aria-label="Settings sections"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 4,
                padding: 4,
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)',
                background: 'var(--color-surface-subtle)',
              }}
            >
              {SECTIONS.map((item) => {
                const active = item.value === section;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => selectSection(item.value)}
                    style={{
                      minHeight: '44px',
                      padding: '0 6px',
                      borderRadius: 'var(--radius-pill)',
                      border: '1px solid transparent',
                      background: active ? 'var(--color-primary)' : 'transparent',
                      color: active ? 'var(--color-primary-contrast)' : 'var(--color-muted)',
                      fontSize: 'var(--font-size-sm)',
                      fontWeight: 'var(--font-weight-semibold)',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
                padding: 4,
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius)',
                background: 'var(--color-surface)',
              }}
            >
              {SECTIONS.map((item) => {
                const active = item.value === section;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => selectSection(item.value)}
                    style={{
                      minHeight: '44px',
                      padding: '0 var(--space-3)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid transparent',
                      background: active ? 'var(--color-chip-bg)' : 'transparent',
                      color: active ? 'var(--color-chip-text)' : 'var(--color-text)',
                      fontWeight: active ? 'var(--font-weight-semibold)' : 'var(--font-weight-medium)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      fontSize: 'var(--font-size-md)',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}
        </nav>
        <div>{panel}</div>
      </div>
    </div>
  );
}
