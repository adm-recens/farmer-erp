import type { VoucherConfidence } from '../../api/types.js';

function tone(value: number): { color: string; background: string } {
  if (value >= 0.8) return { color: 'var(--color-chip-text)', background: 'var(--color-chip-bg)' };
  if (value >= 0.6) return { color: 'var(--color-warning)', background: 'var(--color-warning-bg)' };
  return { color: 'var(--color-danger)', background: 'var(--color-danger-bg)' };
}

export function ConfidenceBadge({ value }: { value: number | null | undefined }): JSX.Element | null {
  if (value === null || value === undefined) return null;
  const percent = Math.round(value * 100);
  const colors = tone(value);
  return (
    <span
      data-testid="confidence-badge"
      title={`AI extraction confidence ${percent}%`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 10px',
        borderRadius: 'var(--radius-pill)',
        fontSize: 'var(--font-size-xs)',
        fontWeight: 'var(--font-weight-semibold)',
        color: colors.color,
        background: colors.background,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {percent}% AI
    </span>
  );
}

export function fieldLabel(field: string): string {
  const simple: Record<string, string> = {
    voucherNo: 'Voucher number',
    voucherDate: 'Voucher date',
    supplierName: 'Supplier name',
    'agent.name': 'Agent name',
    'agent.address': 'Agent address',
    'agent.phone': 'Agent phone',
    'printed.totalQty': 'Printed total qty',
    'printed.grossTotal': 'Printed gross total',
    'printed.grandTotal': 'Printed grand total',
  };
  if (simple[field]) return simple[field]!;
  const item = /^items\.(\d+)\.(qty|price|amount)$/.exec(field);
  if (item) {
    const label = item[2] === 'qty' ? 'qty' : item[2] === 'price' ? 'price' : 'amount';
    return `Item ${Number(item[1]) + 1} ${label}`;
  }
  const deduction = /^deductions\.(\d+)\.(label|ratePercent|amount)$/.exec(field);
  if (deduction) {
    const label = deduction[2] === 'ratePercent' ? 'rate' : deduction[2]!;
    return `Deduction ${Number(deduction[1]) + 1} ${label}`;
  }
  return field;
}

export function ConfidencePanel({
  confidence,
  source,
}: {
  confidence: VoucherConfidence | null | undefined;
  source: 'ai' | 'manual';
}): JSX.Element {
  if (!confidence) {
    return (
      <div
        role="status"
        style={{
          padding: 'var(--space-3)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius)',
          background: 'var(--color-surface)',
          color: 'var(--color-muted)',
          fontSize: 'var(--font-size-sm)',
        }}
      >
        {source === 'manual'
          ? 'Entered manually — no AI confidence.'
          : 'No AI confidence available for this voucher.'}
      </div>
    );
  }

  const percent = Math.round(confidence.overall * 100);
  const colors = tone(confidence.overall);
  const low = Object.entries(confidence.fields)
    .filter(([, score]) => score < 0.7)
    .sort((a, b) => a[1] - b[1])
    .slice(0, 8);

  return (
    <section
      aria-label="AI extraction confidence"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-2)',
        padding: 'var(--space-3)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius)',
        background: 'var(--color-surface)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
        <span style={{ fontWeight: 'var(--font-weight-semibold)' }}>AI extraction confidence</span>
        <span
          style={{
            padding: '2px 10px',
            borderRadius: 'var(--radius-pill)',
            fontSize: 'var(--font-size-sm)',
            fontWeight: 'var(--font-weight-semibold)',
            color: colors.color,
            background: colors.background,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {percent}%
        </span>
      </div>
      {low.length > 0 ? (
        <>
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-muted)' }}>
            Fields to double-check:
          </span>
          <ul style={{ margin: 0, paddingLeft: 'var(--space-4)', color: 'var(--color-text)', fontSize: 'var(--font-size-sm)' }}>
            {low.map(([field, score]) => (
              <li key={field}>
                {fieldLabel(field)} · {Math.round(score * 100)}%
              </li>
            ))}
          </ul>
        </>
      ) : (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-muted)' }}>
          All extracted fields scored above 70%.
        </span>
      )}
      <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-muted)' }}>
        Captured at extraction; later edits do not change it.
      </span>
    </section>
  );
}
