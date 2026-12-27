import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { withinTolerance } from '@farmer/shared';
import {
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  ImagePreview,
  Money,
  Section,
  Skeleton,
  StatusChip,
  useToast,
} from '@farmer/ui';
import { ApiError } from '../../api/client.js';
import { userMessage } from '../../api/errors.js';
import { formatDisplayDate, formatInr } from '../../lib/format.js';
import { ConfidencePanel } from './ConfidencePanel.js';
import { VoucherWarnings } from './VoucherWarnings.js';
import { deleteVoucher, getSettings, getVoucher } from './api.js';

const tableStyle = {
  width: '100%',
  borderCollapse: 'collapse' as const,
  fontSize: 'var(--font-size-md)',
};

const linkButtonStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  boxSizing: 'border-box' as const,
  minHeight: '44px',
  padding: 'var(--space-2) var(--space-5)',
  borderRadius: 'var(--radius)',
  border: '1px solid var(--color-border)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  fontSize: 'var(--font-size-md)',
  fontWeight: 'var(--font-weight-semibold)' as const,
  textDecoration: 'none',
};

function formatTimestamp(value: string | null, timeZone?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return date.toLocaleString('en-IN', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return date.toLocaleString('en-IN');
  }
}

export function VoucherDetailPage(): JSX.Element {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const detail = useQuery({
    queryKey: ['voucher', id],
    queryFn: () => getVoucher(id as string),
    enabled: Boolean(id),
  });

  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });

  const remove = useMutation({
    mutationFn: () => deleteVoucher(id as string),
    onSuccess: () => {
      toast.show('Voucher deleted');
      navigate('/vouchers');
    },
  });

  if (detail.isLoading) {
    return <Skeleton lines={8} />;
  }

  if (detail.isError) {
    if (detail.error instanceof ApiError && detail.error.code === 'NOT_FOUND') {
      return (
        <EmptyState
          title="Voucher not found"
          action={<Link to="/vouchers">Back to vouchers</Link>}
        />
      );
    }
    return (
      <Section ariaLabel="Voucher error">
        <Banner tone="error">{userMessage(detail.error)}</Banner>
        <div>
          <Button variant="secondary" onClick={() => detail.refetch()}>
            Retry
          </Button>
        </div>
      </Section>
    );
  }

  if (!detail.data) return <></>;

  const voucher = detail.data;
  const timeZone = settings.data?.timezone;
  const deltaBeyondTolerance = settings.data
    ? !withinTolerance(voucher.roundingDelta, '0', settings.data.roundingTolerancePaise)
    : false;

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <header
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-3)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-4)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', minWidth: 0 }}>
            <span
              style={{
                fontSize: 'var(--font-size-xs)',
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: 'var(--color-muted)',
              }}
            >
              Supplier
            </span>
            <strong
              data-testid="detail-supplier"
              style={{
                fontSize: 'var(--font-size-2xl)',
                fontWeight: 'var(--font-weight-bold)',
                lineHeight: 'var(--line-height-tight)',
                overflowWrap: 'anywhere',
              }}
            >
              {voucher.supplier.name}
            </strong>
            <span data-testid="detail-agent" style={{ color: 'var(--color-muted)', fontSize: 'var(--font-size-sm)' }}>
              Agent: {voucher.agent.name}
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 'var(--space-1)',
              textAlign: 'right',
            }}
          >
            <span style={{ fontSize: 'var(--font-size-xl)' }}>
              <Money value={formatInr(voucher.grandTotal)} strong />
            </span>
            <StatusChip status={voucher.status} />
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            flexWrap: 'wrap',
            color: 'var(--color-muted)',
            fontSize: 'var(--font-size-sm)',
          }}
        >
          <span data-testid="detail-voucher-no">{voucher.voucherNo}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDisplayDate(voucher.voucherDate)}</span>
          <span aria-hidden="true">·</span>
          <span>{voucher.source}</span>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <Link to={'/vouchers/' + id + '/edit'} style={linkButtonStyle}>
            Edit
          </Link>
          <Button
            variant="secondary"
            style={{ color: 'var(--color-danger)', borderColor: 'var(--color-danger)' }}
            onClick={() => setConfirmOpen(true)}
          >
            Delete
          </Button>
        </div>
      </header>

      <ConfidencePanel confidence={voucher.confidence ?? null} source={voucher.source} />

      <VoucherWarnings warnings={voucher.warnings} />

      <Section title="Items" ariaLabel="Items" flat>
        <table style={tableStyle}>
          <thead>
            <tr style={{ color: 'var(--color-muted)', fontSize: 'var(--font-size-xs)', textTransform: 'uppercase' }}>
              <th style={{ textAlign: 'right', paddingBottom: 'var(--space-1)' }}>Qty</th>
              <th style={{ textAlign: 'right', paddingBottom: 'var(--space-1)' }}>Price</th>
              <th style={{ textAlign: 'right', paddingBottom: 'var(--space-1)' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {voucher.items.map((item) => (
              <tr key={item.position} style={{ borderTop: '1px solid var(--color-border)' }}>
                <td className="tnum" style={{ textAlign: 'right', padding: 'var(--space-2) 0' }}>{item.qty}</td>
                <td className="tnum" style={{ textAlign: 'right', padding: 'var(--space-2) 0' }}>{formatInr(item.price)}</td>
                <td className="tnum" style={{ textAlign: 'right', padding: 'var(--space-2) 0', fontWeight: 'var(--font-weight-semibold)' }}>
                  {formatInr(item.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Deductions" ariaLabel="Deductions" flat>
        {voucher.deductions.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-muted)' }}>No deductions</p>
        ) : (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {voucher.deductions.map((deduction) => (
              <li
                key={deduction.position}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 'var(--space-2)',
                  paddingTop: 'var(--space-2)',
                  borderTop: '1px solid var(--color-border)',
                }}
              >
                <span>
                  {deduction.label || 'Unlabeled'}
                  {deduction.ratePercent && !deduction.label.includes('%') ? (
                    <span style={{ color: 'var(--color-muted)' }}> ({deduction.ratePercent}%)</span>
                  ) : null}
                </span>
                <span className="tnum" style={{ fontWeight: 'var(--font-weight-semibold)' }}>
                  −{formatInr(deduction.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Totals" ariaLabel="Totals" flat>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: 'var(--space-3)',
          }}
        >
          {[
            { label: 'Gross', value: formatInr(voucher.grossTotal) },
            { label: 'Deductions', value: formatInr(voucher.deductionsTotal) },
            { label: 'Computed', value: formatInr(voucher.computedGrandTotal) },
            { label: 'Grand total', value: formatInr(voucher.grandTotal) },
            { label: 'Delta', value: formatInr(voucher.roundingDelta), highlight: deltaBeyondTolerance },
          ].map((cell) => (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-muted)' }}>{cell.label}</span>
              <span
                className="tnum"
                style={{
                  fontSize: 'var(--font-size-md)',
                  fontWeight: 'var(--font-weight-semibold)',
                  overflowWrap: 'anywhere',
                  color: cell.highlight ? 'var(--color-danger)' : 'var(--color-text)',
                }}
              >
                {cell.value}
              </span>
            </div>
          ))}
        </div>
      </Section>

      {voucher.image ? (
        <Section title="Original receipt" ariaLabel="Original receipt" flat action={<span style={{ color: 'var(--color-muted)', fontSize: 'var(--font-size-xs)' }}>Hover or tap to enlarge</span>}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <ImagePreview src={voucher.image.url} alt={`Voucher ${voucher.voucherNo}`} />
            <p style={{ margin: 0, color: 'var(--color-muted)', fontSize: 'var(--font-size-sm)' }}>
              Compare extracted values against the printed receipt.
            </p>
          </div>
        </Section>
      ) : null}

      {voucher.notes ? (
        <Section title="Notes" ariaLabel="Notes" flat>
          <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{voucher.notes}</p>
        </Section>
      ) : null}

      {remove.isError ? <Banner tone="error">{userMessage(remove.error)}</Banner> : null}

      <footer
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-1)',
          color: 'var(--color-muted)',
          fontSize: 'var(--font-size-xs)',
          paddingTop: 'var(--space-2)',
          borderTop: '1px solid var(--color-border)',
        }}
      >
        <span>Created {formatTimestamp(voucher.createdAt, timeZone)}</span>
        <span>Updated {formatTimestamp(voucher.updatedAt, timeZone)}</span>
        {voucher.confirmedAt ? <span>Confirmed {formatTimestamp(voucher.confirmedAt, timeZone)}</span> : null}
      </footer>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete voucher"
        message={`Delete voucher ${voucher.voucherNo}? This cannot be undone.`}
        confirmLabel="Confirm"
        loading={remove.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => remove.mutate()}
      />
    </section>
  );
}
