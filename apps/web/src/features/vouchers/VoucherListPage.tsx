import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  ListRow,
  Money,
  PageHeader,
  Section,
  SegmentedControl,
  Sheet,
  Skeleton,
  StatusChip,
  useToast,
} from '@farmer/ui';
import { ApiError } from '../../api/client.js';
import { userMessage } from '../../api/errors.js';
import type { VoucherListItem } from '../../api/types.js';
import type { BulkActionResult } from './api.js';
import { formatDisplayDate, formatInr } from '../../lib/format.js';
import { isSearchActive, MIN_SEARCH_LENGTH } from '../../lib/search.js';
import { ConfidenceBadge } from './ConfidencePanel.js';
import { bulkAction, confirmVoucher, deleteVoucher, getAgents, getSettings, getSuppliers, listVouchers } from './api.js';

const STATUS_TABS = [
  { label: 'All', value: 'all' },
  { label: 'Drafts', value: 'draft' },
  { label: 'Confirmed', value: 'confirmed' },
] as const;

const inputStyle = {
  width: '100%',
  minHeight: '44px',
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface-subtle)',
  color: 'var(--color-text)',
  fontSize: 'var(--font-size-md)',
  fontFamily: 'inherit',
};

const mutedStyle = { color: 'var(--color-muted)', fontSize: 'var(--font-size-sm)' };

const metaStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  flexWrap: 'wrap',
  color: 'var(--color-muted)',
  fontSize: 'var(--font-size-sm)',
};

function fieldLabelStyle() {
  return {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 'var(--space-1)',
    fontSize: 'var(--font-size-sm)',
    fontWeight: 'var(--font-weight-semibold)' as const,
  };
}

function VoucherCard({
  voucher,
  pendingAction,
  onApprove,
  onReject,
}: {
  voucher: VoucherListItem;
  pendingAction: 'approve' | 'reject' | null;
  onApprove: (voucher: VoucherListItem) => void;
  onReject: (voucher: VoucherListItem) => void;
}) {
  return (
    <ListRow>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
        <Link
          to={'/vouchers/' + voucher.id}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-1)',
            flex: 1,
            minWidth: 0,
            textDecoration: 'none',
            color: 'inherit',
          }}
        >
          <span
            data-testid="voucher-supplier"
            style={{ fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-semibold)', lineHeight: 'var(--line-height-tight)' }}
          >
            {voucher.supplierName}
          </span>
          <span data-testid="voucher-agent" style={mutedStyle}>
            Agent: {voucher.agentName}
          </span>
          <span style={metaStyle}>
            <span>{voucher.voucherNo}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDisplayDate(voucher.voucherDate)}</span>
          </span>
        </Link>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: 'var(--space-1)',
            textAlign: 'right',
          }}
        >
          <Money value={formatInr(voucher.grandTotal)} strong />
          <ConfidenceBadge value={voucher.extractionConfidence} />
          <StatusChip status={voucher.status} />
        </div>
      </div>
      {voucher.status === 'draft' ? (
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginTop: 'var(--space-2)' }}>
          <Link
            to={'/vouchers/' + voucher.id + '/edit'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxSizing: 'border-box',
              minHeight: '44px',
              padding: 'var(--space-2) var(--space-3)',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--color-border)',
              background: 'transparent',
              color: 'var(--color-text)',
              fontSize: 'var(--font-size-md)',
              fontWeight: 'var(--font-weight-semibold)',
              textDecoration: 'none',
            }}
          >
            Review
          </Link>
          <Button
            onClick={() => onApprove(voucher)}
            loading={pendingAction === 'approve'}
            disabled={pendingAction !== null}
            aria-label={`Approve voucher ${voucher.voucherNo}`}
          >
            Approve
          </Button>
          <Button
            variant="danger"
            onClick={() => onReject(voucher)}
            loading={pendingAction === 'reject'}
            disabled={pendingAction !== null}
            aria-label={`Reject voucher ${voucher.voucherNo}`}
          >
            Reject
          </Button>
        </div>
      ) : null}
    </ListRow>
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

  const queryClient = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState(q);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<VoucherListItem | null>(null);
  const [bulkTarget, setBulkTarget] = useState<'approve' | 'reject' | null>(null);
  const [bulkFailures, setBulkFailures] = useState<BulkActionResult['failed']>([]);
  const syncedRef = useRef(q);
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const searchReady = settings.isSuccess || settings.isError;
  const searchEnabled = settings.data?.searchEnabled ?? true;
  const allowSearch = searchReady && searchEnabled;
  const trimmedSearch = (allowSearch ? search : '').trim();
  const searchActive = allowSearch && isSearchActive(search);
  const activeQ = allowSearch && isSearchActive(q) ? q.trim() : '';

  const action = useMutation({
    mutationFn: async (vars: { id: string; action: 'approve' | 'reject'; voucherNo: string }) => {
      if (vars.action === 'approve') await confirmVoucher(vars.id);
      else await deleteVoucher(vars.id);
      return vars;
    },
    onSuccess: (vars) => {
      toast.show(
        vars.action === 'approve'
          ? `Voucher ${vars.voucherNo} approved`
          : `Draft ${vars.voucherNo} rejected`,
      );
      setRejectTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      void queryClient.invalidateQueries({ queryKey: ['voucher', vars.id] });
      void queryClient.invalidateQueries({ queryKey: ['summary'] });
      void queryClient.invalidateQueries({ queryKey: ['draft-count'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-vouchers'] });
    },
    onError: () => setRejectTarget(null),
  });

  const bulk = useMutation({
    mutationFn: (action: 'approve' | 'reject') =>
      bulkAction({
        action,
        ...(activeQ ? { q: activeQ } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(agentId ? { agentId } : {}),
        ...(supplierId ? { supplierId } : {}),
      }),
    onSuccess: (result) => {
      toast.show(
        result.action === 'approve'
          ? `Approved ${result.succeeded} of ${result.matched} drafts`
          : `Rejected ${result.succeeded} of ${result.matched} drafts`,
      );
      setBulkFailures(result.failed);
      setBulkTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      void queryClient.invalidateQueries({ queryKey: ['voucher'] });
      void queryClient.invalidateQueries({ queryKey: ['summary'] });
      void queryClient.invalidateQueries({ queryKey: ['draft-count'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-vouchers'] });
    },
    onError: () => setBulkTarget(null),
  });

  const pendingActionFor = (id: string): 'approve' | 'reject' | null => {
    if (!action.isPending || action.variables?.id !== id) return null;
    return action.variables.action;
  };

  function setParam(key: string, value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }

  useEffect(() => {
    if (!searchReady || searchEnabled) return;
    setSearch('');
    syncedRef.current = '';
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('q');
      return next;
    }, { replace: true });
  }, [searchReady, searchEnabled, setParams]);

  useEffect(() => {
    if (!allowSearch) return;
    const handle = setTimeout(() => {
      const trimmed = search.trim();
      const nextQ = trimmed.length >= MIN_SEARCH_LENGTH ? trimmed : '';
      if (nextQ === syncedRef.current) return;
      syncedRef.current = nextQ;
      setParams((current) => {
        const next = new URLSearchParams(current);
        if (nextQ) next.set('q', nextQ);
        else next.delete('q');
        return next;
      }, { replace: true });
    }, 300);
    return () => clearTimeout(handle);
  }, [search, setParams, allowSearch]);

  const agents = useQuery({ queryKey: ['agents'], queryFn: getAgents });
  const suppliers = useQuery({ queryKey: ['suppliers'], queryFn: getSuppliers });

  const baseQuery = new URLSearchParams();
  if (status !== 'all') baseQuery.set('status', status);
  if (activeQ) baseQuery.set('q', activeQ);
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
  const total = Number(vouchers.data?.pages[0]?.meta.total ?? items.length);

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

  function clearSearch() {
    setSearch('');
    syncedRef.current = '';
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('q');
      return next;
    }, { replace: true });
  }

  let body;
  if (vouchers.isLoading) {
    body = <Skeleton lines={6} />;
  } else if (vouchers.isError) {
    body = (
      <Section ariaLabel="Voucher list error">
        <Banner tone="error">{userMessage(vouchers.error)}</Banner>
        <div>
          <Button variant="secondary" onClick={() => vouchers.refetch()}>
            Retry
          </Button>
        </div>
      </Section>
    );
  } else if (items.length === 0) {
    body = activeQ ? (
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
            <Button variant="secondary" onClick={clearSearch}>
              Clear search
            </Button>
          </div>
        }
      />
    ) : (
      <EmptyState
        title="No vouchers"
        action={<Link to="/capture" className="text-link">Scan receipts</Link>}
      />
    );
  } else {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {items.map((voucher) => (
          <VoucherCard
            key={voucher.id}
            voucher={voucher}
            pendingAction={pendingActionFor(voucher.id)}
            onApprove={(target) =>
              action.mutate({ id: target.id, action: 'approve', voucherNo: target.voucherNo })
            }
            onReject={(target) => setRejectTarget(target)}
          />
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

  const hasFilters = Boolean(activeQ || from || to || agentId || supplierId);
  const statusLabel = status === 'draft' ? 'drafts' : status === 'confirmed' ? 'confirmed' : 'vouchers';
  const countLabel = vouchers.isLoading ? 'Loading vouchers' : `${total} ${statusLabel}`;

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <PageHeader
        title={countLabel}
        subtitle={hasFilters ? 'Filtered results' : 'Newest first'}
        action={
          <Button variant="secondary" onClick={() => setSheetOpen(true)}>
            Filters
          </Button>
        }
      />

      <SegmentedControl
        ariaLabel="Status"
        options={STATUS_TABS.map((tab) => ({ value: tab.value, label: tab.label }))}
        value={status}
        onChange={(value) => setParam('status', value === 'all' ? '' : value)}
      />

      {allowSearch ? (
        <>
          <input
            type="search"
            aria-label="Search vouchers"
            placeholder="Search supplier, voucher no, date"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            style={inputStyle}
          />

          {trimmedSearch.length > 0 && !searchActive ? (
            <p
              role="status"
              style={{ margin: 0, color: 'var(--color-muted)', fontSize: 'var(--font-size-xs)' }}
            >
              Type at least {MIN_SEARCH_LENGTH} characters to search.
            </p>
          ) : null}
        </>
      ) : null}

      {hasFilters ? (
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <Button variant="secondary" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      ) : null}

      {status === 'draft' && total > 1 && !vouchers.isLoading ? (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
            padding: 'var(--space-3)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius)',
            background: 'var(--color-surface)',
          }}
        >
          <span style={{ color: 'var(--color-muted)', fontSize: 'var(--font-size-sm)' }}>
            {total} draft{total === 1 ? '' : 's'}{hasFilters ? ' matching filters' : ''}
          </span>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <Button
              onClick={() => setBulkTarget('approve')}
              loading={bulk.isPending && bulk.variables === 'approve'}
              disabled={bulk.isPending || action.isPending}
            >
              Approve all {total}
            </Button>
            <Button
              variant="danger"
              onClick={() => setBulkTarget('reject')}
              loading={bulk.isPending && bulk.variables === 'reject'}
              disabled={bulk.isPending || action.isPending}
            >
              Reject all {total}
            </Button>
          </div>
        </div>
      ) : null}

      {bulkFailures.length > 0 ? (
        <Banner tone="error">
          {bulkFailures.length} draft{bulkFailures.length === 1 ? '' : 's'} could not be processed:{' '}
          {bulkFailures.slice(0, 5).map((failure) => `${failure.voucherNo} (${failure.code})`).join(', ')}
          {bulkFailures.length > 5 ? '…' : ''}
        </Banner>
      ) : null}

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

      {action.isError ? <Banner tone="error">{userMessage(action.error)}</Banner> : null}
      {bulk.isError ? (
        <Banner tone="error">
          {bulk.error instanceof ApiError && bulk.error.code === 'VALIDATION_ERROR' ? bulk.error.message : userMessage(bulk.error)}
        </Banner>
      ) : null}

      {body}

      <ConfirmDialog
        open={bulkTarget !== null}
        title={bulkTarget === 'approve' ? 'Approve all drafts' : 'Reject all drafts'}
        message={
          bulkTarget === 'approve'
            ? `Approve all ${total} drafts${hasFilters ? ' matching the current filters' : ''}? They will become confirmed vouchers.`
            : `Reject all ${total} drafts${hasFilters ? ' matching the current filters' : ''}? They will be soft-deleted and removed from drafts.`
        }
        confirmLabel={bulkTarget === 'approve' ? 'Approve all' : 'Reject all'}
        loading={bulk.isPending}
        onCancel={() => setBulkTarget(null)}
        onConfirm={() => {
          if (bulkTarget) bulk.mutate(bulkTarget);
        }}
      />

      <ConfirmDialog
        open={rejectTarget !== null}
        title="Reject draft"
        message={`Reject draft ${rejectTarget?.voucherNo ?? ''}? It will be removed from drafts.`}
        confirmLabel="Reject draft"
        loading={action.isPending && action.variables?.action === 'reject'}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => {
          if (rejectTarget) {
            action.mutate({
              id: rejectTarget.id,
              action: 'reject',
              voucherNo: rejectTarget.voucherNo,
            });
          }
        }}
      />
    </section>
  );
}
