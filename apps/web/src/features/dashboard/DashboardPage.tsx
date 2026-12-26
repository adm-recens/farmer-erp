import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Banner, Button, EmptyState, ListRow, Money, SegmentedControl, Skeleton } from '@farmer/ui';
import { apiRequest, apiRequestWithMeta } from '../../api/client.js';
import { userMessage } from '../../api/errors.js';
import type { VoucherListItem, VoucherSummary } from '../../api/types.js';
import { formatDisplayDate, formatInr, monthRangeIso, todayIso } from '../../lib/format.js';
import { useMediaQuery } from '../../hooks/useMediaQuery.js';

type RangeMode = 'all' | 'today' | 'month' | 'custom';
type SortKey =
  | 'voucherDate'
  | 'voucherNo'
  | 'supplierName'
  | 'totalQty'
  | 'grossTotal'
  | 'deductionsTotal'
  | 'grandTotal';
type SortDir = 'asc' | 'desc';

const NUMERIC_KEYS: SortKey[] = ['totalQty', 'grossTotal', 'deductionsTotal', 'grandTotal'];
const COLUMNS: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: 'voucherDate', label: 'Voucher date' },
  { key: 'voucherNo', label: 'Voucher number' },
  { key: 'supplierName', label: 'Supplier name' },
  { key: 'totalQty', label: 'Total quantity', numeric: true },
  { key: 'grossTotal', label: 'Gross', numeric: true },
  { key: 'deductionsTotal', label: 'Deduction', numeric: true },
  { key: 'grandTotal', label: 'Grand total', numeric: true },
];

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
const cellStyle = { padding: 'var(--space-2)', whiteSpace: 'nowrap' as const };
const searchStyle = {
  minHeight: '40px',
  padding: 'var(--space-1) var(--space-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  fontSize: '0.875rem',
};

function SummaryCell({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
        minWidth: 0,
        paddingTop: 'var(--space-2)',
        borderTop: '1px solid var(--color-border)',
      }}
    >
      <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-muted)' }}>{label}</span>
      <span
        className="tnum"
        style={{
          minWidth: 0,
          fontSize: 'clamp(0.9rem, 3.6vw, 1.25rem)',
          fontWeight: 'var(--font-weight-bold)',
          lineHeight: 'var(--line-height-tight)',
          overflowWrap: 'anywhere',
          wordBreak: 'break-word',
        }}
      >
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
  const options = [
    { value: 'today', label: 'Today' },
    { value: 'month', label: 'This month' },
    { value: 'custom', label: 'Custom' },
    { value: 'all', label: 'All time' },
  ];

  function onChange(value: string) {
    if (value === 'today') onToday();
    else if (value === 'month') onMonth();
    else if (value === 'custom') onCustom();
    else onAll();
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <SegmentedControl ariaLabel="Summary range" options={options} value={range} onChange={onChange} />
      {range === 'custom' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 'var(--space-2)', alignItems: 'center' }}>
          <input
            type="date"
            aria-label="From date"
            value={customFrom}
            onChange={(event) => onCustomFrom(event.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', minHeight: '44px', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', background: 'var(--color-surface)' }}
          />
          <input
            type="date"
            aria-label="To date"
            value={customTo}
            onChange={(event) => onCustomTo(event.target.value)}
            style={{ width: '100%', boxSizing: 'border-box', minHeight: '44px', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', background: 'var(--color-surface)' }}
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
  const isMobile = useMediaQuery('(max-width: 720px)');
  const initial = monthRangeIso();
  const today = todayIso();
  const [range, setRange] = useState<RangeMode>('today');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [customFrom, setCustomFrom] = useState(initial.from);
  const [customTo, setCustomTo] = useState(initial.to);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({
    key: 'voucherDate',
    dir: 'desc',
  });

  const summary = useQuery({
    queryKey: ['summary', from, to],
    queryFn: () =>
      apiRequest<VoucherSummary>(
        `/v1/vouchers/summary${from && to ? `?from=${from}&to=${to}` : ''}`,
      ),
  });
  const drafts = useQuery({
    queryKey: ['draft-count'],
    queryFn: () => apiRequestWithMeta<VoucherListItem[]>('/v1/vouchers?status=draft&limit=1'),
  });
  const listParams = new URLSearchParams({ status: 'confirmed', limit: '100' });
  if (from && to) {
    listParams.set('from', from);
    listParams.set('to', to);
  }
  const vouchers = useQuery({
    queryKey: ['dashboard-vouchers', from, to],
    queryFn: () => apiRequestWithMeta<VoucherListItem[]>(`/v1/vouchers?${listParams.toString()}`),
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
  const toggleSort = (key: SortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' },
    );

  const rows = vouchers.data?.data ?? [];
  const needle = search.trim().toLowerCase();
  const filtered = rows.filter((row) =>
    needle
      ? [row.voucherNo, row.voucherDate, row.supplierName].some((value) =>
          value.toLowerCase().includes(needle),
        )
      : true,
  );
  const sorted = [...filtered].sort((a, b) => {
    const key = sort.key;
    const cmp = NUMERIC_KEYS.includes(key)
      ? Number(a[key]) - Number(b[key])
      : String(a[key]).localeCompare(String(b[key]));
    return sort.dir === 'asc' ? cmp : -cmp;
  });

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
              gridTemplateColumns: isMobile
                ? 'repeat(2, minmax(0, 1fr))'
                : 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: 'var(--space-2)',
            }}
          >
            <SummaryCell label="Vouchers" value={String(data.voucherCount)} />
            <SummaryCell label="Total qty" value={data.totalQty} />
            <SummaryCell label="Gross" value={formatInr(data.grossTotal)} />
            <SummaryCell label="Deductions" value={formatInr(data.deductionsTotal)} />
            <SummaryCell label="Grand total" value={formatInr(data.grandTotal)} />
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
            action={<Link to="/capture" className="text-link">Scan receipts</Link>}
          />
        ) : (
          <section>
            <div
              style={{
                display: 'flex',
                flexDirection: isMobile ? 'column' : 'row',
                alignItems: isMobile ? 'stretch' : 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-2)',
                marginBottom: 'var(--space-2)',
              }}
            >
              <h2 style={{ ...sectionTitleStyle, margin: 0 }}>Vouchers</h2>
              <input
                type="search"
                aria-label="Search vouchers"
                placeholder="Search voucher no, supplier"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                style={{ ...searchStyle, width: isMobile ? '100%' : undefined }}
              />
            </div>
            {vouchers.isLoading ? (
              <Skeleton lines={6} />
            ) : vouchers.isError ? (
              <div style={cardStyle}>
                <Banner tone="error">{userMessage(vouchers.error)}</Banner>
                <div>
                  <Button variant="secondary" onClick={() => vouchers.refetch()}>
                    Retry
                  </Button>
                </div>
              </div>
            ) : sorted.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--color-muted)' }}>No vouchers match your search.</p>
            ) : isMobile ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {sorted.map((row) => (
                    <ListRow key={row.id}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                          <strong style={{ fontSize: 'var(--font-size-lg)' }}>{row.supplierName}</strong>
                          <span style={{ color: 'var(--color-muted)', fontSize: 'var(--font-size-xs)' }}>
                            {row.voucherNo} · {formatDisplayDate(row.voucherDate)}
                          </span>
                          <span style={{ color: 'var(--color-muted)', fontSize: 'var(--font-size-xs)' }}>
                            Qty {row.totalQty} · Ded {formatInr(row.deductionsTotal)}
                          </span>
                        </div>
                        <Money value={formatInr(row.grandTotal)} strong />
                      </div>
                    </ListRow>
                  ))}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    minWidth: '720px',
                    borderCollapse: 'collapse',
                    fontSize: '0.8125rem',
                  }}
                >
                  <thead>
                    <tr>
                      {COLUMNS.map((column) => (
                        <th
                          key={column.key}
                          aria-sort={
                            sort.key === column.key
                              ? sort.dir === 'asc'
                                ? 'ascending'
                                : 'descending'
                              : 'none'
                          }
                          style={{
                            textAlign: column.numeric ? 'right' : 'left',
                            padding: 'var(--space-2)',
                            borderBottom: '2px solid var(--color-border)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(column.key)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'inherit',
                              font: 'inherit',
                              fontWeight: 700,
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            {column.label}
                            {sort.key === column.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((row) => (
                      <tr key={row.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={cellStyle}>{formatDisplayDate(row.voucherDate)}</td>
                        <td style={{ ...cellStyle, fontWeight: 600 }}>{row.voucherNo}</td>
                        <td style={cellStyle}>{row.supplierName}</td>
                        <td className="tnum" style={{ ...cellStyle, textAlign: 'right' }}>{row.totalQty}</td>
                        <td className="tnum" style={{ ...cellStyle, textAlign: 'right' }}>{formatInr(row.grossTotal)}</td>
                        <td className="tnum" style={{ ...cellStyle, textAlign: 'right' }}>{formatInr(row.deductionsTotal)}</td>
                        <td className="tnum" style={{ ...cellStyle, textAlign: 'right', fontWeight: 700 }}>{formatInr(row.grandTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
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
        <Button onClick={() => navigate('/capture')}>Scan receipts</Button>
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
      {draftCount > 0 ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
            paddingTop: 'var(--space-2)',
            borderTop: '1px solid var(--color-border)',
          }}
        >
          <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-semibold)' }}>
            {draftCount} draft{draftCount === 1 ? '' : 's'} waiting
          </span>
          <Link to="/vouchers?status=draft" className="text-link">
            Review drafts
          </Link>
        </div>
      ) : null}
      {body}
    </div>
  );
}
