import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { withinTolerance } from '@farmer/shared';
import { Banner, Button, ConfirmDialog, EmptyState, ImagePreview, Skeleton, useToast } from '@farmer/ui';
import { ApiError } from '../../api/client.js';
import { userMessage } from '../../api/errors.js';
import { formatDisplayDate, formatInr } from '../../lib/format.js';
import { VoucherWarnings } from './VoucherWarnings.js';
import { deleteVoucher, getSettings, getVoucher } from './api.js';

const cardStyle = {
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 'var(--space-2)',
  padding: 'var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
};

const sectionTitleStyle = { margin: '0 0 var(--space-2)', fontSize: '1rem' } as const;

const tableStyle = { width: '100%', borderCollapse: 'collapse' as const, fontSize: '0.875rem' };

const linkButtonStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '44px',
  padding: 'var(--space-2) var(--space-4)',
  borderRadius: 'var(--radius)',
  border: '1px solid var(--color-border)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  fontSize: '1rem',
  fontWeight: 600,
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

function StatusBadge({ status }: { status: 'draft' | 'confirmed' }) {
  return (
    <span
      data-status={status}
      style={{
        padding: '0 var(--space-2)',
        borderRadius: '999px',
        border: '1px solid var(--color-border)',
        fontSize: '0.75rem',
        fontWeight: 600,
        textTransform: 'capitalize',
        color: status === 'confirmed' ? 'var(--color-primary)' : 'var(--color-muted)',
      }}
    >
      {status}
    </span>
  );
}

function TotalRow({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
      <span style={{ color: 'var(--color-muted)' }}>{label}</span>
      <span
        className="tnum"
        style={{
          minWidth: 0,
          textAlign: 'right',
          overflowWrap: 'anywhere',
          wordBreak: 'break-word',
          fontWeight: highlight ? 700 : 500,
          color: highlight ? 'var(--color-danger)' : undefined,
        }}
      >
        {value}
      </span>
    </div>
  );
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
      <div style={cardStyle}>
        <Banner tone="error">{userMessage(detail.error)}</Banner>
        <div>
          <Button variant="secondary" onClick={() => detail.refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (!detail.data) return <></>;

  const voucher = detail.data;
  const timeZone = settings.data?.timezone;
  const deltaBeyondTolerance = settings.data
    ? !withinTolerance(voucher.roundingDelta, '0', settings.data.roundingTolerancePaise)
    : false;

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
          <h1 style={{ margin: 0, fontSize: '1.25rem' }}>{voucher.voucherNo}</h1>
          <StatusBadge status={voucher.status} />
        </div>
        <span style={{ color: 'var(--color-muted)' }}>
          {formatDisplayDate(voucher.voucherDate)} · {voucher.source}
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', marginTop: 'var(--space-1)' }}>
          <span
            style={{
              fontSize: '0.75rem',
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: 'var(--color-muted)',
            }}
          >
            Supplier
          </span>
          <strong data-testid="detail-supplier" style={{ fontSize: '1rem' }}>
            {voucher.supplier.name}
          </strong>
          <span data-testid="detail-agent" style={{ color: 'var(--color-muted)', fontSize: '0.875rem' }}>
            Agent: {voucher.agent.name}
          </span>
        </div>
      </header>

      <VoucherWarnings warnings={voucher.warnings} />

      <section style={cardStyle}>
        <h2 style={sectionTitleStyle}>Items</h2>
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={{ textAlign: 'right' }}>Qty</th>
              <th style={{ textAlign: 'right' }}>Price</th>
              <th style={{ textAlign: 'right' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {voucher.items.map((item) => (
              <tr key={item.position}>
                <td className="tnum" style={{ textAlign: 'right' }}>{item.qty}</td>
                <td className="tnum" style={{ textAlign: 'right' }}>{formatInr(item.price)}</td>
                <td className="tnum" style={{ textAlign: 'right' }}>{formatInr(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section style={cardStyle}>
        <h2 style={sectionTitleStyle}>Deductions</h2>
        {voucher.deductions.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-muted)' }}>No deductions</p>
        ) : (
          <ul style={{ margin: 0, paddingInlineStart: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            {voucher.deductions.map((deduction) => (
              <li key={deduction.position} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                <span>
                  {deduction.label || 'Unlabeled'}
                  {deduction.ratePercent ? ` (${deduction.ratePercent}%)` : ''}
                </span>
                <span className="tnum">{formatInr(deduction.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section style={cardStyle}>
        <h2 style={sectionTitleStyle}>Totals</h2>
        <TotalRow label="Gross" value={formatInr(voucher.grossTotal)} />
        <TotalRow label="Deductions" value={formatInr(voucher.deductionsTotal)} />
        <TotalRow label="Computed" value={formatInr(voucher.computedGrandTotal)} />
        <TotalRow label="Grand total" value={formatInr(voucher.grandTotal)} />
        <TotalRow label="Delta" value={formatInr(voucher.roundingDelta)} highlight={deltaBeyondTolerance} />
      </section>

      {voucher.image ? (
        <section style={{ ...cardStyle, flexDirection: 'row', alignItems: 'center', gap: 'var(--space-3)' }}>
          <ImagePreview src={voucher.image.url} alt={`Voucher ${voucher.voucherNo}`} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <h2 style={{ ...sectionTitleStyle, margin: 0 }}>Original receipt</h2>
            <p style={{ margin: 0, color: 'var(--color-muted)', fontSize: '0.8125rem' }}>
              Hover or tap to enlarge.
            </p>
          </div>
        </section>
      ) : null}

      {voucher.notes ? (
        <section style={cardStyle}>
          <h2 style={sectionTitleStyle}>Notes</h2>
          <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{voucher.notes}</p>
        </section>
      ) : null}

      {remove.isError ? <Banner tone="error">{userMessage(remove.error)}</Banner> : null}

      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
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

      <section style={cardStyle}>
        <h2 style={sectionTitleStyle}>Timestamps</h2>
        <TotalRow label="Created" value={formatTimestamp(voucher.createdAt, timeZone)} />
        <TotalRow label="Updated" value={formatTimestamp(voucher.updatedAt, timeZone)} />
        {voucher.confirmedAt ? (
          <TotalRow label="Confirmed" value={formatTimestamp(voucher.confirmedAt, timeZone)} />
        ) : null}
      </section>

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
