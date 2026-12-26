import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Banner, Button, EmptyState, Skeleton } from '@farmer/ui';
import { apiRequest, apiRequestWithMeta } from '../../api/client.js';
import { userMessage } from '../../api/errors.js';
import type { VoucherListItem, VoucherSummary } from '../../api/types.js';
import { formatDisplayDate, formatInr, monthRangeIso, todayIso } from '../../lib/format.js';

type RangeMode = 'all' | 'today' | 'month' | 'custom';
type DateField = 'entry' | 'voucher';

const cardStyle = {
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 'var(--space-1)',
  padding: 'var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
};

const sectionTitleStyle = { margin: '0 0 var(--space-2)', fontSize: '1rem' } as const;

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div style={cardStyle}>
      <span style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>{label}</span>
      <span className="tnum" style={{ fontSize: '1.25rem', fontWeight: 700 }}>
        {value}
      </span>
    </div>
  );
}

function rangeLabel(range: RangeMode, from: string, to: string): string {
  const span = `${formatDisplayDate(from)} – ${formatDisplayDate(to)}`;
  if (range === 'all') return 'All time';
  if (range === 'today') return `Today · ${formatDisplayDate(from)}`;
  if (range === 'month') return `This month · ${span}`;
  return `Custom · ${span}`;
}

function RangeControls({
  range,
  onAll,
  onToday,
  onMonth,
  onCustom,
  customFrom,
  customTo,
  onCustomFrom,
  onCustomTo,
}: {
  range: RangeMode;
  onAll: () => void;
  onToday: () => void;
  onMonth: () => void;
  onCustom: () => void;
  customFrom: string;
  customTo: string;
  onCustomFrom: (value: string) => void;
  onCustomTo: (value: string) => void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <div role="group" aria-label="Summary range" style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        <Button
          variant={range === 'today' ? 'primary' : 'secondary'}
          aria-pressed={range === 'today'}
          onClick={onToday}
        >
          Today
        </Button>
        <Button
          variant={range === 'month' ? 'primary' : 'secondary'}
          aria-pressed={range === 'month'}
          onClick={onMonth}
        >
          This month
        </Button>
        <Button
          variant={range === 'custom' ? 'primary' : 'secondary'}
          aria-pressed={range === 'custom'}
          onClick={onCustom}
        >
          Custom
        </Button>
        <Button
          variant={range === 'all' ? 'primary' : 'secondary'}
          aria-pressed={range === 'all'}
          onClick={onAll}
        >
          All time
        </Button>
      </div>
      {range === 'custom' ? (
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="date"
            aria-label="From date"
            value={customFrom}
            onChange={(event) => onCustomFrom(event.target.value)}
            style={{ minHeight: '44px', padding: 'var(--space-2) var(--space-3)' }}
          />
          <input
            type="date"
            aria-label="To date"
            value={customTo}
            onChange={(event) => onCustomTo(event.target.value)}
            style={{ minHeight: '44px', padding: 'var(--space-2) var(--space-3)' }}
          />
          <Button variant="secondary" onClick={onCustom}>
            Apply
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const initial = monthRangeIso();
  const today = todayIso();
  const [range, setRange] = useState<RangeMode>('today');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [customFrom, setCustomFrom] = useState(initial.from);
  const [customTo, setCustomTo] = useState(initial.to);
  const [dateField, setDateField] = useState<DateField>('entry');

  const summaryParams = new URLSearchParams();
  if (from) summaryParams.set('from', from);
  if (to) summaryParams.set('to', to);
  summaryParams.set('dateField', dateField);
  const summaryQuery = summaryParams.toString();
  const summary = useQuery({
    queryKey: ['summary', from, to, dateField],
    queryFn: () =>
      apiRequest<VoucherSummary>(`/v1/vouchers/summary${summaryQuery ? `?${summaryQuery}` : ''}`),
  });
  const drafts = useQuery({
    queryKey: ['draft-count'],
    queryFn: () => apiRequestWithMeta<VoucherListItem[]>('/v1/vouchers?status=draft&limit=1'),
  });

  const draftCount = Number(drafts.data?.meta?.total ?? 0);

  const selectAll = () => {
    setRange('all');
    setFrom('');
    setTo('');
  };
  const selectToday = () => {
    const day = todayIso();
    setRange('today');
    setFrom(day);
    setTo(day);
  };
  const selectMonth = () => {
    const bounds = monthRangeIso();
    setRange('month');
    setFrom(bounds.from);
    setTo(bounds.to);
  };
  const selectCustom = () => {
    setRange('custom');
    setFrom(customFrom);
    setTo(customTo);
  };
  const updateCustomFrom = (value: string) => {
    setRange('custom');
    setCustomFrom(value);
    setFrom(value);
  };
  const updateCustomTo = (value: string) => {
    setRange('custom');
    setCustomTo(value);
    setTo(value);
  };

  let body;
  if (summary.isLoading) {
    body = <Skeleton lines={4} />;
  } else if (summary.isError) {
    body = (
      <div style={cardStyle}>
        <Banner tone="error">{userMessage(summary.error)}</Banner>
        <div>
          <Button variant="secondary" onClick={() => summary.refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  } else if (!summary.data) {
    body = null;
  } else {
    const data = summary.data;
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <section>
          <h2 style={sectionTitleStyle}>Summary</h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: 'var(--space-2)',
            }}
          >
            <KpiCard label="Vouchers" value={String(data.voucherCount)} />
            <KpiCard label="Total qty" value={data.totalQty} />
            <KpiCard label="Gross" value={formatInr(data.grossTotal)} />
            <KpiCard label="Deductions" value={formatInr(data.deductionsTotal)} />
            <KpiCard label="Grand total" value={formatInr(data.grandTotal)} />
          </div>
        </section>

        {data.voucherCount === 0 ? (
          <EmptyState
            title={
              range === 'today'
                ? 'No vouchers today'
                : range === 'month'
                  ? 'No vouchers this month'
                  : range === 'all'
                    ? 'No vouchers yet'
                    : 'No vouchers in this range'
            }
            action={<Link to="/capture">Scan voucher</Link>}
          />
        ) : (
          <>
            <section>
              <h2 style={sectionTitleStyle}>Deductions</h2>
              {data.deductionsByLabel.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--color-muted)' }}>No deductions</p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 'var(--space-4)' }}>
                  {data.deductionsByLabel.map((deduction, index) => (
                    <li key={`${deduction.label}-${index}`}>
                      <span>{deduction.label || 'Unlabeled'}</span>:{' '}
                      <span className="tnum">{formatInr(deduction.total)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {data.daily.length > 0 ? (
              <section>
                <h2 style={sectionTitleStyle}>Daily</h2>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left' }}>Date</th>
                      <th style={{ textAlign: 'right' }}>Count</th>
                      <th style={{ textAlign: 'right' }}>Gross</th>
                      <th style={{ textAlign: 'right' }}>Grand</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.daily.map((row) => (
                      <tr key={row.date}>
                        <td>{formatDisplayDate(row.date)}</td>
                        <td className="tnum" style={{ textAlign: 'right' }}>{row.count}</td>
                        <td className="tnum" style={{ textAlign: 'right' }}>{formatInr(row.grossTotal)}</td>
                        <td className="tnum" style={{ textAlign: 'right' }}>{formatInr(row.grandTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : null}

            {data.monthly.length > 0 ? (
              <section>
                <h2 style={sectionTitleStyle}>Monthly</h2>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left' }}>Month</th>
                      <th style={{ textAlign: 'right' }}>Count</th>
                      <th style={{ textAlign: 'right' }}>Gross</th>
                      <th style={{ textAlign: 'right' }}>Grand</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.monthly.map((row) => (
                      <tr key={row.month}>
                        <td>{row.month}</td>
                        <td className="tnum" style={{ textAlign: 'right' }}>{row.count}</td>
                        <td className="tnum" style={{ textAlign: 'right' }}>{formatInr(row.grossTotal)}</td>
                        <td className="tnum" style={{ textAlign: 'right' }}>{formatInr(row.grandTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ) : null}
          </>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-2)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>Showing</span>
          <strong style={{ fontSize: '0.9375rem' }}>{rangeLabel(range, from, to)}</strong>
        </div>
        <Button onClick={() => navigate('/capture')}>Scan voucher</Button>
      </div>

      <RangeControls
        range={range}
        onAll={selectAll}
        onToday={selectToday}
        onMonth={selectMonth}
        onCustom={selectCustom}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFrom={updateCustomFrom}
        onCustomTo={updateCustomTo}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
        <label htmlFor="summary-date-field" style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>
          Date basis
        </label>
        <select
          id="summary-date-field"
          aria-label="Summary date basis"
          value={dateField}
          onChange={(event) => setDateField(event.target.value as DateField)}
          style={{ minHeight: '36px', padding: '0 var(--space-2)', borderRadius: 'var(--radius)' }}
        >
          <option value="entry">Recorded date</option>
          <option value="voucher">Voucher date</option>
        </select>
      </div>
      {draftCount > 0 ? (
        <Banner tone="warning">
          <Link to="/vouchers?status=draft">{draftCount} draft(s)</Link>
        </Banner>
      ) : null}
      {body}
    </div>
  );
}
