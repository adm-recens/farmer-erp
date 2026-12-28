import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Banner, EmptyState, Money, SearchInput, SegmentedControl, Skeleton, StatusChip } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import type { SupplierOverviewDto } from '../../api/types.js';
import { formatDisplayDate, formatInr } from '../../lib/format.js';
import { getSupplierOverview, listSupplierProfiles } from './api.js';

type Segment = 'all' | 'active' | 'none';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase();
  return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
}

function initial(name: string): string {
  const first = name.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(first) ? first : '#';
}

function groupByInitial(suppliers: SupplierOverviewDto[]): [string, SupplierOverviewDto[]][] {
  const groups = new Map<string, SupplierOverviewDto[]>();
  for (const supplier of suppliers) {
    const key = initial(supplier.name);
    const rows = groups.get(key) ?? [];
    rows.push(supplier);
    groups.set(key, rows);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export function SuppliersListPage(): JSX.Element {
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState<Segment>('all');
  const overview = useQuery({ queryKey: ['supplier-overview'], queryFn: getSupplierOverview });
  const profiles = useQuery({ queryKey: ['supplier-profiles'], queryFn: listSupplierProfiles });

  const profileBySupplier = useMemo(
    () => new Map((profiles.data ?? []).map((profile) => [profile.supplierId, profile])),
    [profiles.data],
  );

  const suppliers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (overview.data ?? []).filter((supplier) => {
      if (segment === 'active' && supplier.confirmedCount === 0) return false;
      if (segment === 'none' && supplier.confirmedCount > 0) return false;
      if (!needle) return true;
      const profile = profileBySupplier.get(supplier.id);
      return `${supplier.name} ${profile?.phone ?? supplier.phone}`.toLowerCase().includes(needle);
    });
  }, [overview.data, profileBySupplier, search, segment]);

  const groups = useMemo(() => groupByInitial(suppliers), [suppliers]);

  let body;
  if (overview.isLoading) {
    body = <Skeleton lines={6} />;
  } else if (overview.isError) {
    body = <Banner tone="error">{userMessage(overview.error)}</Banner>;
  } else if (suppliers.length === 0) {
    const title = search
      ? 'No suppliers match your search'
      : segment === 'active'
        ? 'No active suppliers'
        : segment === 'none'
          ? 'No suppliers without receipts'
          : 'No suppliers yet';
    body = (
      <EmptyState
        title={title}
        action={search
          ? <button type="button" className="text-link" onClick={() => setSearch('')}>Clear search</button>
          : <Link to="/capture" className="text-link">Scan receipts</Link>}
      />
    );
  } else {
    body = (
      <div>
        {groups.map(([letter, rows]) => (
          <section key={letter} aria-label={`Suppliers starting with ${letter}`}>
            <div className="date-head">
              <span className="eyebrow">{letter}</span>
              <span className="meta">{rows.length} supplier{rows.length === 1 ? '' : 's'}</span>
            </div>
            {rows.map((supplier) => {
              const profile = profileBySupplier.get(supplier.id);
              const phone = profile?.phone || supplier.phone;
              const active = supplier.confirmedCount > 0;
              return (
                <Link
                  key={supplier.id}
                  to={`/suppliers/${supplier.id}`}
                  className="ledger-row"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                    gap: 'var(--space-3)',
                    alignItems: 'start',
                    padding: 'var(--space-3) 0',
                    borderBottom: '1px solid var(--color-border)',
                    color: 'inherit',
                    textDecoration: 'none',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '40px',
                      height: '40px',
                      borderRadius: '999px',
                      background: 'var(--color-chip-bg)',
                      color: 'var(--color-chip-text)',
                      fontSize: 'var(--font-size-sm)',
                      fontWeight: 'var(--font-weight-semibold)',
                      letterSpacing: '0.02em',
                    }}
                  >
                    {initials(supplier.name)}
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                    <span style={{ fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-semibold)', overflowWrap: 'anywhere' }}>
                      {supplier.name}
                    </span>
                    <span className="meta">
                      {phone || 'No phone on file'} · {supplier.confirmedCount} confirmed
                      {supplier.draftCount > 0 ? ` · ${supplier.draftCount} draft${supplier.draftCount === 1 ? '' : 's'}` : ''}
                    </span>
                    <span className="meta">
                      {supplier.lastVoucherDate ? `Last receipt ${formatDisplayDate(supplier.lastVoucherDate)}` : 'No confirmed receipts yet'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px', textAlign: 'right' }}>
                    <Money value={formatInr(supplier.grandTotal)} strong />
                    <span className="meta">net income</span>
                    <StatusChip status={active ? 'confirmed' : 'draft'} label={active ? 'Active' : 'No receipts'} />
                  </div>
                </Link>
              );
            })}
          </section>
        ))}
      </div>
    );
  }

  return (
    <section className="page list-measure">
      <div className="intro">
        <span className="subtitle">
          {overview.isLoading ? 'Loading suppliers…' : `${suppliers.length} supplier${suppliers.length === 1 ? '' : 's'}`}
        </span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
        <div style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
          <SegmentedControl
            ariaLabel="Supplier status"
            options={[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'none', label: 'No receipts' },
            ]}
            value={segment}
            onChange={(value) => setSegment(value as Segment)}
          />
        </div>
        <SearchInput
          value={search}
          onChange={setSearch}
          ariaLabel="Search suppliers"
          placeholder="Search supplier or phone"
        />
      </div>
      {body}
    </section>
  );
}
