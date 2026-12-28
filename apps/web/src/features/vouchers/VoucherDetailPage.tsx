import { useState } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { withinTolerance } from '@farmer/shared';
import {
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  Money,
  Skeleton,
  StatusChip,
  useToast,
} from '@farmer/ui';
import { ApiError } from '../../api/client.js';
import { userMessage } from '../../api/errors.js';
import { formatDisplayDate, formatInr } from '../../lib/format.js';
import { useModuleEnabled } from '../../hooks/useModuleEnabled.js';
import { ConfidencePanel } from './ConfidencePanel.js';
import { SourceReceipt } from './SourceReceipt.js';
import { VoucherWarnings } from './VoucherWarnings.js';
import { deleteVoucher, getSettings, getVoucher } from './api.js';

const columnStyle = {
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 'var(--space-3)',
  minWidth: 0,
};

const tableStyle = {
  width: '100%',
  borderCollapse: 'collapse' as const,
  fontSize: 'var(--font-size-md)',
};

const segmentLabelStyle = {
  fontSize: 'var(--font-size-xs)',
  letterSpacing: '0.04em',
  textTransform: 'uppercase' as const,
  color: 'var(--color-muted)',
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

function LedgerBlock({
  title,
  first = false,
  children,
}: {
  title: string;
  first?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-2)',
        paddingTop: first ? 0 : 'var(--space-3)',
        borderTop: first ? 'none' : '1px solid var(--color-border)',
      }}
    >
      <h2 className="eyebrow" style={{ margin: 0 }}>
        {title}
      </h2>
      {children}
    </section>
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
  const suppliersEnabled = useModuleEnabled('suppliers');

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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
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
  const hasReceipt = Boolean(voucher.image);

  const ledger = (
    <div
      className="card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
        padding: 'var(--space-4)',
      }}
    >
      <LedgerBlock title="Items" first>
        <table style={tableStyle}>
          <thead>
            <tr style={segmentLabelStyle}>
              <th style={{ textAlign: 'right', paddingBottom: 'var(--space-1)' }}>Qty</th>
              <th style={{ textAlign: 'right', paddingBottom: 'var(--space-1)' }}>Price</th>
              <th style={{ textAlign: 'right', paddingBottom: 'var(--space-1)' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {voucher.items.map((item) => (
              <tr key={item.position} className="ledger-row" style={{ borderTop: '1px solid var(--color-border)' }}>
                <td className="tnum" style={{ textAlign: 'right', padding: 'var(--space-2) 0' }}>{item.qty}</td>
                <td className="tnum" style={{ textAlign: 'right', padding: 'var(--space-2) 0' }}>{formatInr(item.price)}</td>
                <td className="tnum" style={{ textAlign: 'right', padding: 'var(--space-2) 0', fontWeight: 'var(--font-weight-semibold)' }}>
                  {formatInr(item.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </LedgerBlock>

      <LedgerBlock title="Deductions">
        {voucher.deductions.length === 0 ? (
          <p className="meta" style={{ margin: 0 }}>No deductions</p>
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
                <span className="tnum" style={{ fontWeight: 'var(--font-weight-semibold)', color: 'var(--color-danger)' }}>
                  −{formatInr(deduction.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </LedgerBlock>

      <LedgerBlock title="Totals">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 8rem), 1fr))',
            gap: 'var(--space-3)',
          }}
        >
          {[
            { label: 'Gross', value: formatInr(voucher.grossTotal) },
            { label: 'Deductions', value: formatInr(voucher.deductionsTotal) },
            { label: 'Computed', value: formatInr(voucher.computedGrandTotal) },
            { label: 'Delta', value: formatInr(voucher.roundingDelta), highlight: deltaBeyondTolerance },
          ].map((cell) => (
            <div key={cell.label} style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
              <span className="eyebrow">{cell.label}</span>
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
        <div className="hero-total">
          <span className="eyebrow" style={{ color: 'inherit' }}>Grand total</span>
          <span className="tnum total">{formatInr(voucher.grandTotal)}</span>
        </div>
      </LedgerBlock>
    </div>
  );

  const mainColumn = (
    <div style={columnStyle}>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 'var(--space-4)',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', minWidth: 0 }}>
            <span className="eyebrow">Supplier</span>
            {suppliersEnabled ? (
              <Link
                to={`/suppliers/${voucher.supplier.id}`}
                title="Open supplier"
                style={{ color: 'inherit', textDecoration: 'none' }}
              >
                <strong data-testid="detail-supplier" className="display">
                  {voucher.supplier.name}
                </strong>
              </Link>
            ) : (
              <strong data-testid="detail-supplier" className="display">
                {voucher.supplier.name}
              </strong>
            )}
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
            <span className="total">
              <Money value={formatInr(voucher.grandTotal)} strong />
            </span>
            <StatusChip status={voucher.status} />
          </div>
        </div>

        <div
          className="meta"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            flexWrap: 'wrap',
          }}
        >
          <span className="tnum" data-testid="detail-voucher-no">{voucher.voucherNo}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDisplayDate(voucher.voucherDate)}</span>
          <span aria-hidden="true">·</span>
          <span>{voucher.source}</span>
          <span aria-hidden="true">·</span>
          <span data-testid="detail-agent">Agent: {voucher.agent.name}</span>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <Link
            to={'/vouchers/' + id + '/edit'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxSizing: 'border-box',
              minHeight: '44px',
              padding: '0 var(--space-4)',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--color-primary-bg)',
              background: 'var(--color-primary-bg)',
              color: 'var(--color-primary-contrast)',
              fontSize: 'var(--font-size-md)',
              fontWeight: 'var(--font-weight-semibold)',
              textDecoration: 'none',
            }}
          >
            Edit
          </Link>
          <Button
            variant="secondary"
            style={{ color: 'var(--color-danger)', borderColor: 'color-mix(in srgb, var(--color-danger) 35%, var(--color-border))' }}
            onClick={() => setConfirmOpen(true)}
          >
            Delete
          </Button>
        </div>
      </header>

      <ConfidencePanel confidence={voucher.confidence ?? null} source={voucher.source} />

      <VoucherWarnings warnings={voucher.warnings} />

      {ledger}

      {voucher.notes ? (
        <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{voucher.notes}</p>
      ) : null}

      <footer
        className="meta"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-1)',
          paddingTop: 'var(--space-2)',
          borderTop: '1px solid var(--color-border)',
        }}
      >
        <span>Created {formatTimestamp(voucher.createdAt, timeZone)}</span>
        <span>Updated {formatTimestamp(voucher.updatedAt, timeZone)}</span>
        {voucher.confirmedAt ? <span>Confirmed {formatTimestamp(voucher.confirmedAt, timeZone)}</span> : null}
      </footer>
    </div>
  );

  const receipt = voucher.image ? (
    <SourceReceipt
      url={voucher.image.url}
      alt={`Voucher ${voucher.voucherNo}`}
      voucherNo={voucher.voucherNo}
      width={voucher.image.width}
      height={voucher.image.height}
      uploadedAt={voucher.createdAt}
    />
  ) : null;

  return (
    <section
      className="page reveal"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
    >
      {hasReceipt ? (
        <div className="workspace">
          <aside className="receipt-rail" aria-label="Source receipt">
            {receipt}
          </aside>
          {mainColumn}
        </div>
      ) : (
        mainColumn
      )}

      {remove.isError ? <Banner tone="error">{userMessage(remove.error)}</Banner> : null}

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
