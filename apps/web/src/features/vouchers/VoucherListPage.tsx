import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Banner,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  ImagePreview,
  Money,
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
import { useMediaQuery } from '../../hooks/useMediaQuery.js';
import { ConfidenceBadge } from './ConfidencePanel.js';
import { SupplierPicker } from './SupplierPicker.js';
import {
  bulkAction,
  confirmVoucher,
  deleteVoucher,
  getSuppliers,
  listVouchers,
} from './api.js';

const STATUS_TABS = [
  { label: 'All', value: 'all' },
  { label: 'Drafts', value: 'draft' },
  { label: 'Confirmed', value: 'confirmed' },
] as const;

const mutedStyle = { color: 'var(--color-muted)', fontSize: 'var(--font-size-sm)' };

const chipButtonStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 'var(--space-1)',
  minHeight: '32px',
  padding: '0 var(--space-2)',
  borderRadius: 'var(--radius-pill)',
  border: '1px solid var(--color-border)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  fontSize: 'var(--font-size-xs)',
  fontWeight: 'var(--font-weight-semibold)' as const,
  cursor: 'pointer',
  fontFamily: 'inherit',
};


function groupByDate(items: VoucherListItem[]): { date: string; items: VoucherListItem[] }[] {
  const groups = new Map<string, VoucherListItem[]>();
  for (const item of items) {
    const rows = groups.get(item.voucherDate) ?? [];
    rows.push(item);
    groups.set(item.voucherDate, rows);
  }
  return [...groups.entries()].map(([date, rows]) => ({ date, items: rows }));
}

function LedgerRow({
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
  const showThumb = voucher.status === 'draft' && Boolean(voucher.imageId);
  const thumbBase = voucher.imageId ? `/api/v1/images/${voucher.imageId}` : '';

  return (
    <div
      role="listitem"
      className="ledger-row"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-1)',
        padding: 'var(--space-3) 0',
        borderBottom: '1px solid var(--color-border)',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: showThumb ? 'auto minmax(0, 1fr) auto' : 'minmax(0, 1fr) auto',
          alignItems: 'start',
          gap: 'var(--space-3)',
        }}
      >
        {showThumb ? (
          <ImagePreview
            src={`${thumbBase}/thumb?w=160`}
            previewSrc={`${thumbBase}/thumb?w=480`}
            fullSrc={`${thumbBase}/content`}
            alt={`Voucher ${voucher.voucherNo} receipt`}
            width={44}
            height={56}
            lazy
          />
        ) : null}
        <Link
          to={'/vouchers/' + voucher.id}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            minWidth: 0,
            textDecoration: 'none',
            color: 'inherit',
          }}
        >
          <span
            data-testid="voucher-supplier"
            style={{
              fontSize: 'var(--font-size-lg)',
              fontWeight: 'var(--font-weight-semibold)',
              lineHeight: 'var(--line-height-tight)',
              overflowWrap: 'anywhere',
            }}
          >
            {voucher.supplierName}
          </span>
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-1)',
              flexWrap: 'wrap',
              color: 'var(--color-muted)',
              fontSize: 'var(--font-size-sm)',
              minWidth: 0,
            }}
          >
            <span className="tnum">{voucher.voucherNo}</span>
            <span aria-hidden="true">·</span>
            <span data-testid="voucher-agent">Agent: {voucher.agentName}</span>
          </span>
        </Link>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: '2px',
            textAlign: 'right',
          }}
        >
          <Money value={formatInr(voucher.grandTotal)} strong />
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 'var(--space-1)',
              flexWrap: 'wrap',
            }}
          >
            <ConfidenceBadge value={voucher.extractionConfidence} />
            <StatusChip status={voucher.status} />
          </span>
        </div>
      </div>

      {voucher.status === 'draft' ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            flexWrap: 'wrap',
            marginTop: 'var(--space-1)',
          }}
        >
          <Link
            to={'/vouchers/' + voucher.id + '/edit'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxSizing: 'border-box',
              minHeight: '44px',
              padding: '0 var(--space-3)',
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
            style={{ minHeight: '44px', padding: '0 var(--space-3)' }}
            onClick={() => onApprove(voucher)}
            loading={pendingAction === 'approve'}
            disabled={pendingAction !== null}
            aria-label={`Approve voucher ${voucher.voucherNo}`}
          >
            Approve
          </Button>
          <Button
            variant="danger"
            style={{ minHeight: '44px', padding: '0 var(--space-3)' }}
            onClick={() => onReject(voucher)}
            loading={pendingAction === 'reject'}
            disabled={pendingAction !== null}
            aria-label={`Reject voucher ${voucher.voucherNo}`}
          >
            Reject
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function VoucherListPage(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const isWide = useMediaQuery('(min-width: 44rem)');

  const status = params.get('status') ?? 'all';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const supplierId = params.get('supplierId') ?? '';

  const queryClient = useQueryClient();
  const toast = useToast();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<VoucherListItem | null>(null);
  const [bulkTarget, setBulkTarget] = useState<'approve' | 'reject' | null>(null);
  const [bulkFailures, setBulkFailures] = useState<BulkActionResult['failed']>([]);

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
    mutationFn: (next: 'approve' | 'reject') =>
      bulkAction({
        action: next,
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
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

  const suppliers = useQuery({ queryKey: ['suppliers'], queryFn: getSuppliers });

  const baseQuery = new URLSearchParams();
  if (status !== 'all') baseQuery.set('status', status);
  if (from) baseQuery.set('from', from);
  if (to) baseQuery.set('to', to);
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
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const key of ['from', 'to', 'supplierId']) next.delete(key);
      return next;
    });
  }

  const hasFilters = Boolean(from || to || supplierId);

  const filterChips: { key: string; label: string }[] = [];
  if (from) filterChips.push({ key: 'from', label: `From ${formatDisplayDate(from)}` });
  if (to) filterChips.push({ key: 'to', label: `To ${formatDisplayDate(to)}` });
  if (supplierId) {
    const name = suppliers.data?.find((supplier) => supplier.id === supplierId)?.name ?? 'Supplier';
    filterChips.push({ key: 'supplierId', label: name });
  }

  const filterPanel = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <div className="filter-grid">
        <Field label="Supplier">
          <SupplierPicker
            suppliers={suppliers.data ?? []}
            value={supplierId}
            onChange={(id) => setParam('supplierId', id)}
          />
        </Field>
        <Field label="From">
          <input
            type="date"
            aria-label="From date"
            value={from}
            onChange={(event) => setParam('from', event.target.value)}
            className="input"
          />
        </Field>
        <Field label="To">
          <input
            type="date"
            aria-label="To date"
            value={to}
            onChange={(event) => setParam('to', event.target.value)}
            className="input"
          />
        </Field>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
        <Button variant="secondary" onClick={clearFilters}>
          Clear filters
        </Button>
        <Button onClick={() => setFiltersOpen(false)}>Done</Button>
      </div>
    </div>
  );

  let body;
  if (vouchers.isLoading) {
    body = <Skeleton lines={6} />;
  } else if (vouchers.isError) {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <Banner tone="error">{userMessage(vouchers.error)}</Banner>
        <div>
          <Button variant="secondary" onClick={() => vouchers.refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  } else if (items.length === 0) {
    body = hasFilters ? (
      <EmptyState
        title="No vouchers match these filters"
        action={
          <Button variant="secondary" onClick={clearFilters}>
            Clear filters
          </Button>
        }
      />
    ) : (
      <EmptyState
        title="No vouchers"
        action={<Link to="/capture" className="text-link">Scan receipts</Link>}
      />
    );
  } else {
    const groups = groupByDate(items);
    body = (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {groups.map((group) => (
          <section key={group.date} aria-label={`Vouchers on ${formatDisplayDate(group.date)}`}>
            <div className="date-head">
              <span className="eyebrow">{formatDisplayDate(group.date)}</span>
              <span className="meta">
                {group.items.length} voucher{group.items.length === 1 ? '' : 's'}
              </span>
            </div>
            <div role="list">
              {group.items.map((voucher) => (
                <LedgerRow
                  key={voucher.id}
                  voucher={voucher}
                  pendingAction={pendingActionFor(voucher.id)}
                  onApprove={(target) =>
                    action.mutate({ id: target.id, action: 'approve', voucherNo: target.voucherNo })
                  }
                  onReject={(target) => setRejectTarget(target)}
                />
              ))}
            </div>
          </section>
        ))}
        {vouchers.hasNextPage ? (
          <Button
            variant="secondary"
            style={{ marginTop: 'var(--space-3)' }}
            onClick={() => vouchers.fetchNextPage()}
            loading={vouchers.isFetchingNextPage}
          >
            Load more
          </Button>
        ) : null}
      </div>
    );
  }

  const statusLabel = status === 'draft' ? 'drafts' : status === 'confirmed' ? 'confirmed' : 'vouchers';
  const subtitle = vouchers.isLoading
    ? 'Loading…'
    : hasFilters
      ? `${total} matching`
      : `${total} ${statusLabel} · Newest first`;

  return (
    <section
      className="page list-measure"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-3)',
        }}
      >
        <span className="subtitle">{subtitle}</span>
        <Button variant="secondary" onClick={() => setFiltersOpen((open) => !open)}>
          Filters
        </Button>
      </div>

      <div style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
        <SegmentedControl
          ariaLabel="Status"
          options={STATUS_TABS.map((tab) => ({ value: tab.value, label: tab.label }))}
          value={status}
          onChange={(value) => setParam('status', value === 'all' ? '' : value)}
        />
      </div>

      {isWide && filtersOpen ? (
        <div className="card" style={{ padding: 'var(--space-3)' }}>
          {filterPanel}
        </div>
      ) : null}

      <Sheet open={!isWide && filtersOpen} title="Filters" onClose={() => setFiltersOpen(false)}>
        {filterPanel}
      </Sheet>

      {filterChips.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
          {filterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setParam(chip.key, '')}
              style={chipButtonStyle}
              aria-label={`Remove ${chip.label} filter`}
            >
              {chip.label}
              <span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" onClick={clearFilters} style={{ ...chipButtonStyle, borderColor: 'transparent', background: 'transparent', textDecoration: 'underline' }}>
            Clear all
          </button>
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
            padding: 'var(--space-2) 0',
            borderTop: '1px solid var(--color-border)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <span style={mutedStyle}>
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
        confirmVariant={bulkTarget === 'approve' ? 'primary' : 'danger'}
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
