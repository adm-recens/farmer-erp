import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Banner, EmptyState, Money, Skeleton } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import { formatDisplayDate, formatInr } from '../../lib/format.js';
import { getSupplierOverview, listSupplierProfiles } from './api.js';

export function SuppliersListPage(): JSX.Element {
  const [search, setSearch] = useState('');
  const overview = useQuery({ queryKey: ['supplier-overview'], queryFn: getSupplierOverview });
  const profiles = useQuery({ queryKey: ['supplier-profiles'], queryFn: listSupplierProfiles });

  const profileBySupplier = useMemo(
    () => new Map((profiles.data ?? []).map((profile) => [profile.supplierId, profile])),
    [profiles.data],
  );

  const suppliers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (overview.data ?? []).filter((supplier) => {
      if (!needle) return true;
      const profile = profileBySupplier.get(supplier.id);
      return `${supplier.name} ${profile?.phone ?? supplier.phone}`.toLowerCase().includes(needle);
    });
  }, [overview.data, profileBySupplier, search]);

  let body;
  if (overview.isLoading) {
    body = <Skeleton lines={6} />;
  } else if (overview.isError) {
    body = <Banner tone="error">{userMessage(overview.error)}</Banner>;
  } else if (suppliers.length === 0) {
    body = (
      <EmptyState
        title={search ? 'No suppliers match your search' : 'No suppliers yet'}
        action={search
          ? <button type="button" className="text-link" onClick={() => setSearch('')}>Clear search</button>
          : <Link to="/capture" className="text-link">Scan receipts</Link>}
      />
    );
  } else {
    body = (
      <div>
        {suppliers.map((supplier) => {
          const profile = profileBySupplier.get(supplier.id);
          const phone = profile?.phone || supplier.phone;
          return (
            <Link
              key={supplier.id}
              to={`/suppliers/${supplier.id}`}
              className="ledger-row"
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto',
                gap: 'var(--space-3)',
                alignItems: 'start',
                padding: 'var(--space-3) 0',
                borderBottom: '1px solid var(--color-border)',
                color: 'inherit',
                textDecoration: 'none',
              }}
            >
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
                <span className="meta">total spend</span>
              </div>
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <section className="page list-measure">
      <div className="intro">
        <span className="subtitle">{overview.isLoading ? 'Loading suppliers…' : `${suppliers.length} supplier${suppliers.length === 1 ? '' : 's'}`}</span>
      </div>
      <input
        type="search"
        className="input"
        aria-label="Search suppliers"
        placeholder="Search supplier or phone"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {body}
    </section>
  );
}
