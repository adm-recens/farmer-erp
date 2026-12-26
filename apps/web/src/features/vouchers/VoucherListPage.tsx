import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Banner, Button, EmptyState, Sheet, Skeleton } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import type { VoucherListItem } from '../../api/types.js';
import { formatDisplayDate, formatInr } from '../../lib/format.js';
import { getAgents, getSuppliers, listVouchers } from './api.js';

const STATUS_TABS = [
  { label: 'All', value: 'all' },
  { label: 'Drafts', value: 'draft' },
  { label: 'Confirmed', value: 'confirmed' },
] as const;

const cardStyle = {
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 'var(--space-1)',
  padding: 'var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
};

const inputStyle = {
  minHeight: '44px',
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  fontSize: '1rem',
  fontFamily: 'inherit',
};

const mutedStyle = { color: 'var(--color-muted)', fontSize: '0.875rem' };

function fieldLabelStyle() {
  return { display: 'flex', flexDirection: 'column' as const, gap: 'var(--space-1)', fontSize: '0.875rem', fontWeight: 600 };
}

function StatusBadge({ status }: { status: VoucherListItem['status'] }) {
  return (
    <span
      data-status={status}
      style={{
        alignSelf: 'flex-start',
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

function VoucherCard({ voucher }: { voucher: VoucherListItem }) {
  return (
    <Link
      to={'/vouchers/' + voucher.id}
      style={{ ...cardStyle, textDecoration: 'none', color: 'inherit' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
        <span style={{ fontWeight: 700 }}>{voucher.voucherNo}</span>
        <StatusBadge status={voucher.status} />
      </div>
      <span style={mutedStyle}>{formatDisplayDate(voucher.voucherDate)}</span>
      <span>
        {voucher.agentName} · {voucher.supplierName}
      </span>
      <span className="tnum" style={{ fontWeight: 700 }}>
        {formatInr(voucher.grandTotal)}
      </span>
    </Link>
  );
}

export function VoucherListPage(): JSX.Element {
  const [params, setParams] = useSearchParams();

  const status = params.get('status') ?? 'all';
  const q = params.get('q') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const agentId = params.get('agentId') ?? '';
  const supplierId = params.get('supplierId') ?? '';

  const [search, setSearch] = useState(q);
  const [sheetOpen, setSheetOpen] = useState(false);
  const syncedRef = useRef(q);

  function setParam(key: string, value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }

  useEffect(() => {
    const handle = setTimeout(() => {
      if (search === syncedRef.current) return;
      syncedRef.current = search;
      const trimmed = search.trim();
      setParams((current) => {
        const next = new URLSearchParams(current);
        if (trimmed) next.set('q', trimmed);
        else next.delete('q');
        return next;
      }, { replace: true });
    }, 300);
    return () => clearTimeout(handle);
  }, [search, setParams]);

  const agents = useQuery({ queryKey: ['agents'], queryFn: getAgents });
  const suppliers = useQuery({ queryKey: ['suppliers'], queryFn: getSuppliers });

  const baseQuery = new URLSearchParams();
  if (status !== 'all') baseQuery.set('status', status);
  if (q) baseQuery.set('q', q);
  if (from) baseQuery.set('from', from);
  if (to) baseQuery.set('to', to);
  if (agentId) baseQuery.set('agentId', agentId);
  if (supplierId) baseQuery.set('supplierId', supplierId);
  baseQuery.set('limit', '20');
  const paramsString = baseQuery.toString();

  const vouchers = useInfiniteQuery({
    queryKey: ['vouchers', paramsString],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const pageQuery = new URLSearchParams(baseQuery);
      pageQuery.set('page', String(pageParam));
      return listVouchers(`?${pageQuery.toString()}`);
    },
    getNextPageParam: (lastPage, _pages, lastPageParam) => {
      const totalPages = Number(lastPage.meta.totalPages ?? 1);
      return Number.isFinite(totalPages) && lastPageParam < totalPages ? lastPageParam + 1 : undefined;
    },
  });

  const items = vouchers.data?.pages.flatMap((page) => page.data) ?? [];

  function clearFilters() {
    setSearch('');
    syncedRef.current = '';
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const key of ['q', 'from', 'to', 'agentId', 'supplierId']) next.delete(key);
      return next;
    });
    setSheetOpen(false);
  }

  let body;
  if (vouchers.isLoading) {
    body = <Skeleton lines={6} />;
  } else if (vouchers.isError) {
    body = (
      <div style={cardStyle}>
        <Banner tone="error">{userMessage(vouchers.error)}</Banner>
        <div>
          <Button variant="secondary" onClick={() => vouchers.refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  } else if (items.length === 0) {
    body = (
      <EmptyState
        title="No vouchers"
        action={<Link to="/capture">Scan a voucher</Link>}
      />
    );
  } else {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {items.map((voucher) => (
          <VoucherCard key={voucher.id} voucher={voucher} />
        ))}
        {vouchers.hasNextPage ? (
          <Button
            variant="secondary"
            onClick={() => vouchers.fetchNextPage()}
            loading={vouchers.isFetchingNextPage}
          >
            Load more
          </Button>
        ) : null}
      </div>
    );
  }

  const hasFilters = Boolean(from || to || agentId || supplierId);

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <h1 style={{ margin: 0, fontSize: '1.25rem' }}>Vouchers</h1>

      <div role="group" aria-label="Status" style={{ display: 'flex', gap: 'var(--space-2)' }}>
        {STATUS_TABS.map((tab) => (
          <Button
            key={tab.value}
            variant={status === tab.value ? 'primary' : 'secondary'}
            onClick={() => setParam('status', tab.value === 'all' ? '' : tab.value)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      <input
        type="search"
        aria-label="Search vouchers"
        placeholder="Search voucher no, agent, supplier"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        style={inputStyle}
      />

      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <Button variant="secondary" onClick={() => setSheetOpen(true)}>
          Filters
        </Button>
        {hasFilters ? (
          <Button variant="secondary" onClick={clearFilters}>
            Clear filters
          </Button>
        ) : null}
      </div>

      <Sheet open={sheetOpen} title="Filters" onClose={() => setSheetOpen(false)}>
        <div style={fieldLabelStyle()}>
          <label htmlFor="filter-from">From</label>
          <input
            id="filter-from"
            type="date"
            aria-label="From date"
            value={from}
            onChange={(event) => setParam('from', event.target.value)}
            style={inputStyle}
          />
        </div>
        <div style={fieldLabelStyle()}>
          <label htmlFor="filter-to">To</label>
          <input
            id="filter-to"
            type="date"
            aria-label="To date"
            value={to}
            onChange={(event) => setParam('to', event.target.value)}
            style={inputStyle}
          />
        </div>
        <div style={fieldLabelStyle()}>
          <label htmlFor="filter-agent">Agent</label>
          <select
            id="filter-agent"
            aria-label="Agent"
            value={agentId}
            onChange={(event) => setParam('agentId', event.target.value)}
            style={inputStyle}
          >
            <option value="">All agents</option>
            {(agents.data ?? []).map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </select>
        </div>
        <div style={fieldLabelStyle()}>
          <label htmlFor="filter-supplier">Supplier</label>
          <select
            id="filter-supplier"
            aria-label="Supplier"
            value={supplierId}
            onChange={(event) => setParam('supplierId', event.target.value)}
            style={inputStyle}
          >
            <option value="">All suppliers</option>
            {(suppliers.data ?? []).map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Button variant="secondary" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      </Sheet>

      {body}
    </section>
  );
}
