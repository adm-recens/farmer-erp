import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { BarChart, Banner, Donut, EmptyState, Money, Skeleton, Sparkline } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import { formatDisplayDate, formatInr } from '../../lib/format.js';
import { listVouchers } from '../vouchers/api.js';
import { getSupplierInsights, getSupplierProfile } from './api.js';

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
      <span className="eyebrow">{label}</span>
      <span className="tnum" style={{ fontSize: 'var(--font-size-xl)', fontWeight: 'var(--font-weight-bold)', overflowWrap: 'anywhere' }}>{value}</span>
      {hint ? <span className="meta">{hint}</span> : null}
    </div>
  );
}

export function SupplierDashboardPage(): JSX.Element {
  const { id } = useParams();
  const insights = useQuery({
    queryKey: ['supplier-insights', id, 'all'],
    queryFn: () => getSupplierInsights(id as string),
    enabled: Boolean(id),
  });
  const profile = useQuery({
    queryKey: ['supplier-profile', id],
    queryFn: () => getSupplierProfile(id as string),
    enabled: Boolean(id),
  });
  const recent = useQuery({
    queryKey: ['supplier-recent', id],
    queryFn: () => listVouchers(`?supplierId=${id}&limit=5`),
    enabled: Boolean(id),
  });

  if (insights.isLoading) return <Skeleton lines={8} />;
  if (insights.isError) return <Banner tone="error">{userMessage(insights.error)}</Banner>;
  if (!insights.data) return <></>;

  const data = insights.data;
  const kpis = data.kpis;
  const phone = profile.data?.phone || data.supplier.phone;
  const spendPoints = data.monthly.map((month) => Number(month.grandTotal));
  const topDeductions = data.deductionsByLabel.slice(0, 5).map((item) => ({ label: item.label || 'Unlabeled', value: Number(item.total) }));
  const agents = data.agents.slice(0, 5).map((agent) => ({ label: agent.name, value: agent.count }));

  return (
    <section className="page">
      <div className="intro">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', minWidth: 0 }}>
          <Link to="/suppliers" className="text-link">← Suppliers</Link>
          <h1 className="display" style={{ margin: 0 }}>{data.supplier.name}</h1>
          <span className="meta">{phone || 'No phone on file'}</span>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <Link to={`/suppliers/${id}/details`} className="text-link">Details</Link>
          <Link to={`/suppliers/${id}/insights`} className="text-link">Insights</Link>
        </div>
      </div>

      {kpis.voucherCount === 0 ? (
        <EmptyState title="No confirmed receipts yet" action={<Link to="/capture" className="text-link">Scan receipts</Link>} />
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))', gap: 'var(--space-2)' }}>
            <Kpi label="Total spend" value={formatInr(kpis.grandTotal)} hint={`${kpis.confirmedCount} confirmed`} />
            <Kpi label="Receipts" value={String(kpis.voucherCount)} hint={`${kpis.draftCount} draft${kpis.draftCount === 1 ? '' : 's'}`} />
            <Kpi label="Avg receipt" value={formatInr(kpis.avgGrandTotal)} />
            <Kpi label="Total qty" value={kpis.totalQty} />
            <Kpi label="Deductions" value={formatInr(kpis.deductionsTotal)} />
          </div>

          <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            <span className="eyebrow">Monthly spend</span>
            <Sparkline points={spendPoints} label="Monthly spend trend" formatValue={(value) => formatInr(String(value))} />
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))', gap: 'var(--space-3)' }}>
            <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <span className="eyebrow">Top deductions</span>
              {topDeductions.length > 0
                ? <BarChart data={topDeductions} label="Top deductions" formatValue={(value) => formatInr(String(value))} />
                : <p className="meta" style={{ margin: 0 }}>No deductions recorded.</p>}
            </section>
            <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <span className="eyebrow">Agents</span>
              {agents.length > 0
                ? <Donut data={agents} label="Receipts by agent" />
                : <p className="meta" style={{ margin: 0 }}>No agents recorded.</p>}
            </section>
          </div>

          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            <div className="intro">
              <h2 className="eyebrow" style={{ margin: 0 }}>Recent receipts</h2>
              <Link to={`/vouchers?supplierId=${id}`} className="text-link">View all</Link>
            </div>
            {(recent.data?.data ?? []).map((voucher) => (
              <Link key={voucher.id} to={`/vouchers/${voucher.id}`} className="ledger-row" style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)', padding: 'var(--space-2) 0', borderBottom: '1px solid var(--color-border)', color: 'inherit', textDecoration: 'none' }}>
                <span style={{ minWidth: 0 }}>
                  <span className="tnum" style={{ fontWeight: 'var(--font-weight-semibold)' }}>{voucher.voucherNo}</span>
                  <span className="meta"> · {formatDisplayDate(voucher.voucherDate)} · {voucher.status}</span>
                </span>
                <Money value={formatInr(voucher.grandTotal)} strong />
              </Link>
            ))}
          </section>
        </>
      )}
    </section>
  );
}
