import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Banner, Button, EmptyState, ListRow, Money, SegmentedControl, Skeleton } from '@farmer/ui';
import { apiRequest, apiRequestWithMeta } from '../../api/client.js';
import { userMessage } from '../../api/errors.js';
import type { VoucherListItem, VoucherSummary } from '../../api/types.js';
import { formatDisplayDate, formatInr, monthRangeIso, todayIso } from '../../lib/format.js';
import { isSearchActive, MIN_SEARCH_LENGTH } from '../../lib/search.js';
import { useMediaQuery } from '../../hooks/useMediaQuery.js';
import { getSettings } from '../vouchers/api.js';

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

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [pageSizeText, setPageSizeText] = useState(String(DEFAULT_PAGE_SIZE));
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({
    key: 'voucherDate',
    dir: 'desc',
  });

  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const searchEnabled = settings.data?.searchEnabled ?? true;
  const summary = useQuery({
    queryKey: ['summary', from, to],
    queryFn: () =>
      apiRequest<VoucherSummary>(
        `/v1/vouchers/summary${from && to ? `?from=${from}&to=${to}` : ''}`,
      ),
  });
  const searchActive = searchEnabled && isSearchActive(search);
  const activeQ = searchActive ? search.trim() : '';
  const filteredSummary = useQuery({
    queryKey: ['summary', from, to, 'q', activeQ],
    queryFn: () => {
      const params = new URLSearchParams();
      if (from && to) { params.set('from', from); params.set('to', to); }
      if (activeQ) params.set('q', activeQ);
      return apiRequest<VoucherSummary>(`/v1/vouchers/summary?${params.toString()}`);
    },
    enabled: searchActive,
  });
  const drafts = useQuery({
    queryKey: ['draft-count'],
    queryFn: () => apiRequestWithMeta<VoucherListItem[]>('/v1/vouchers?status=draft&limit=1'),
  });
  const listParams = new URLSearchParams({
    status: 'confirmed',
    limit: String(pageSize),
    page: String(page),
  });
  if (from && to) {
    listParams.set('from', from);
    listParams.set('to', to);
  }
  if (activeQ) listParams.set('q', activeQ);
  const vouchers = useQuery({
    queryKey: ['dashboard-vouchers', from, to, page, pageSize, activeQ],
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

  useEffect(() => {
    if (!searchEnabled) setSearch('');
  }, [searchEnabled]);

  useEffect(() => {
    setPage(1);
  }, [from, to, pageSize, activeQ]);

  const totalCount = Number(vouchers.data?.meta?.total ?? 0);
  const totalPages = Math.max(1, Number(vouchers.data?.meta?.totalPages ?? 1));
  useEffect(() => {
    if (!vouchers.data) return;
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages, vouchers.data]);

  function applyPageSize(): void {
    const next = Number(pageSizeText);
    if (!Number.isInteger(next) || next < 1 || next > MAX_PAGE_SIZE) {
      setPageSizeText(String(pageSize));
      return;
    }
    setPageSize(next);
    setPageSizeText(String(next));
  }

  const rows = vouchers.data?.data ?? [];
  const trimmedSearch = (searchEnabled ? search : '').trim();
  const summaryIsFiltered = searchActive && Boolean(filteredSummary.data);
  const sorted = [...rows].sort((a, b) => {
    const key = sort.key;
    const cmp = NUMERIC_KEYS.includes(key)
      ? Number(a[key]) - Number(b[key])
      : String(a[key]).localeCompare(String(b[key]));
    return sort.dir === 'asc' ? cmp : -cmp;
  });

  const shownSummary = searchActive ? filteredSummary.data : summary.data;
  const summaryLoading = summary.isLoading || (searchActive && filteredSummary.isLoading);
  const summaryError = summary.error ?? filteredSummary.error;

  let body;
  if (summaryLoading) {
    body = <Skeleton lines={4} />;
  } else if (summaryError) {
    body = (
      <div style={cardStyle}>
        <Banner tone="error">{userMessage(summaryError)}</Banner>
        <div>
          <Button variant="secondary" onClick={() => { void summary.refetch(); void filteredSummary.refetch(); }}>
            Retry
          </Button>
        </div>
      </div>
    );
  } else if (!summary.data || !shownSummary) {
    body = null;
  } else {
    const data = summary.data;
    const shown = shownSummary;
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <section aria-label="Summary">
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-2)',
              margin: '0 0 var(--space-2)',
            }}
          >
            <h2 style={{ ...sectionTitleStyle, margin: 0 }}>Summary</h2>
            {summaryIsFiltered ? (
              <p
                role="status"
                style={{ margin: 0, fontSize: 'var(--font-size-xs)', color: 'var(--color-muted)' }}
              >
                Filtered to {shown.voucherCount} of {data.voucherCount} voucher
                {data.voucherCount === 1 ? '' : 's'}.{' '}
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-link"
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    font: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  Show all
                </button>
              </p>
            ) : null}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isMobile
                ? 'repeat(2, minmax(0, 1fr))'
                : 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: 'var(--space-2)',
            }}
          >
            <SummaryCell label="Vouchers" value={String(shown.voucherCount)} />
            <SummaryCell label="Total qty" value={shown.totalQty} />
            <SummaryCell label="Gross" value={formatInr(shown.grossTotal)} />
            <SummaryCell label="Deductions" value={formatInr(shown.deductionsTotal)} />
            <SummaryCell label="Grand total" value={formatInr(shown.grandTotal)} />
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
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-2)',
                  flex: 1,
                  minWidth: 0,
                  width: isMobile ? '100%' : undefined,
                }}
              >
                {searchEnabled ? (
                  <input
                    type="search"
                    aria-label="Search vouchers"
                    placeholder="Search supplier, voucher no, date"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    style={{ ...searchStyle, flex: 1, minWidth: 0 }}
                  />
                ) : null}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                  <label htmlFor="dashboard-rows-per-page" style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-muted)' }}>
                    Rows
                  </label>
                  <input
                    id="dashboard-rows-per-page"
                    aria-label="Rows per page"
                    type="number"
                    min={1}
                    max={MAX_PAGE_SIZE}
                    value={pageSizeText}
                    onChange={(event) => setPageSizeText(event.target.value)}
                    onBlur={applyPageSize}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') { event.preventDefault(); applyPageSize(); }
                    }}
                    style={{ width: '56px', minHeight: '40px', padding: 'var(--space-1)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', background: 'var(--color-surface)', color: 'var(--color-text)', fontFamily: 'inherit', textAlign: 'right' }}
                  />
                  <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-muted)' }}>per page</span>
                </div>
              </div>
            </div>
            {trimmedSearch.length > 0 && !searchActive ? (
              <p
                role="status"
                style={{
                  margin: '0 0 var(--space-2)',
                  fontSize: 'var(--font-size-xs)',
                  color: 'var(--color-muted)',
                }}
              >
                Type at least {MIN_SEARCH_LENGTH} characters to search.
              </p>
            ) : null}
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
              searchActive ? (
                <EmptyState
                  title="No vouchers match your search"
                  action={
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 'var(--space-2)',
                      }}
                    >
                      <p style={{ margin: 0, fontSize: 'var(--font-size-sm)' }}>
                        Try a supplier name, voucher number, or date (DD/MM/YYYY).
                      </p>
                      <Button variant="secondary" onClick={() => setSearch('')}>
                        Clear search
                      </Button>
                    </div>
                  }
                />
              ) : (
                <p style={{ margin: 0, color: 'var(--color-muted)' }}>No vouchers found.</p>
              )
            ) : isMobile ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {sorted.map((row) => (
                    <ListRow key={row.id} to={'/vouchers/' + row.id} ariaLabel={`Open voucher ${row.voucherNo}`}>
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
              <div
                style={{
                  overflowX: 'auto',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--color-surface)',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <table
                  aria-label="Confirmed vouchers"
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: '0.8125rem',
                  }}
                >
                  <thead>
                    <tr style={{ background: 'var(--color-surface-subtle)' }}>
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
                            padding: '10px 8px',
                            borderBottom: '1px solid var(--color-border)',
                            color: 'var(--color-muted)',
                            fontSize: '0.6875rem',
                            fontWeight: 'var(--font-weight-semibold)',
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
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
                              letterSpacing: 'inherit',
                              textTransform: 'inherit',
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
                      <tr key={row.id} className="data-row" style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ ...cellStyle, padding: '10px 8px', color: 'var(--color-muted)' }}>{formatDisplayDate(row.voucherDate)}</td>
                        <td style={{ ...cellStyle, padding: '10px 8px' }}>
                          <Link
                            to={'/vouchers/' + row.id}
                            className="text-link"
                            style={{ color: 'var(--color-primary)', fontWeight: 'var(--font-weight-semibold)', textDecoration: 'none' }}
                          >
                            {row.voucherNo}
                          </Link>
                        </td>
                        <td style={{ ...cellStyle, padding: '10px 8px', fontWeight: 'var(--font-weight-medium)' }}>{row.supplierName}</td>
                        <td className="tnum" style={{ ...cellStyle, padding: '10px 8px', textAlign: 'right' }}>{row.totalQty}</td>
                        <td className="tnum" style={{ ...cellStyle, padding: '10px 8px', textAlign: 'right' }}>{formatInr(row.grossTotal)}</td>
                        <td className="tnum" style={{ ...cellStyle, padding: '10px 8px', textAlign: 'right', color: 'var(--color-muted)' }}>{formatInr(row.deductionsTotal)}</td>
                        <td className="tnum" style={{ ...cellStyle, padding: '10px 8px', textAlign: 'right', fontWeight: 700 }}>{formatInr(row.grandTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)', flexWrap: 'wrap', marginTop: 'var(--space-3)', paddingTop: 'var(--space-3)', borderTop: '1px solid var(--color-border)' }}>
              <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-muted)' }}>
                {totalCount} voucher{totalCount === 1 ? '' : 's'} · Page {page} of {totalPages}
              </span>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <Button variant="secondary" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>
                  Previous
                </Button>
                <Button variant="secondary" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages}>
                  Next
                </Button>
              </div>
            </div>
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
