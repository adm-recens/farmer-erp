import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Banner, Donut, EmptyState, Money, Skeleton, Sparkline } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import { formatDisplayDate, formatInr } from '../../lib/format.js';
import { listVouchers } from '../vouchers/api.js';
import { getSupplierInsights, getSupplierProfile } from './api.js';
import { monthLabel, voucherLabel } from './labels.js';
import { TimeSeriesChart } from './TimeSeriesChart.js';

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
    queryFn: () => listVouchers(`?supplierId=${id}&limit=8`),
    enabled: Boolean(id),
  });

  if (insights.isLoading) return <Skeleton lines={8} />;
  if (insights.isError) return <Banner tone="error">{userMessage(insights.error)}</Banner>;
  if (!insights.data) return <></>;

  const data = insights.data;
  const kpis = data.kpis;
  const phone = profile.data?.phone || data.supplier.phone;
  const incomePoints = data.monthly.map((month) => Number(month.grandTotal));
  const agents = data.agents.slice(0, 5).map((agent) => ({ label: agent.name, value: agent.count }));
  const recentVouchers = recent.data?.data ?? [];
  const incomePerVoucher = recentVouchers.slice(0, 8).map((voucher) => ({
    date: voucher.voucherDate,
    label: voucherLabel(voucher.voucherDate),
    value: Number(voucher.grandTotal),
  }));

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
          <section className="card" style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            <span className="eyebrow">Net income</span>
            <span className="total tnum" style={{ fontSize: 'clamp(2rem, 1.4rem + 2.4cqi, 3rem)', fontWeight: 'var(--font-weight-bold)' }}>
              {formatInr(kpis.grandTotal)}
            </span>
            <span className="meta">
              Avg per voucher {formatInr(kpis.avgGrandTotal)} · Gross {formatInr(kpis.grossTotal)} · Deductions {formatInr(kpis.deductionsTotal)}
            </span>
            <span className="meta">
              {kpis.confirmedCount} confirmed · {kpis.draftCount} draft{kpis.draftCount === 1 ? '' : 's'} · {kpis.totalQty} total qty
            </span>
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))', gap: 'var(--space-2)' }}>
            <Kpi label="Receipts" value={String(kpis.voucherCount)} hint={`${kpis.confirmedCount} confirmed`} />
            <Kpi label="Avg per voucher" value={formatInr(kpis.avgGrandTotal)} />
            <Kpi label="Total qty" value={kpis.totalQty} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))', gap: 'var(--space-3)' }}>
            <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <span className="eyebrow">Income per voucher</span>
              {recent.isError
                ? <Banner tone="error">{userMessage(recent.error)}</Banner>
                : incomePerVoucher.length > 0
                  ? <TimeSeriesChart mode="voucher" vouchers={incomePerVoucher} label="Income per recent voucher" color="var(--color-primary)" formatValue={(value) => formatInr(String(value))} interactive={false} />
                  : <p className="meta" style={{ margin: 0 }}>No recent receipts.</p>}
            </section>

            <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <div className="intro">
                <span className="eyebrow">Recent receipts</span>
                <Link to={`/vouchers?supplierId=${id}`} className="text-link">View all</Link>
              </div>
              {recent.isError
                ? <Banner tone="error">{userMessage(recent.error)}</Banner>
                : recentVouchers.slice(0, 5).map((voucher) => (
                <Link key={voucher.id} to={`/vouchers/${voucher.id}`} className="ledger-row" style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)', padding: 'var(--space-2) 0', borderBottom: '1px solid var(--color-border)', color: 'inherit', textDecoration: 'none' }}>
                  <span style={{ minWidth: 0 }}>
                    <span className="tnum" style={{ fontWeight: 'var(--font-weight-semibold)' }}>{voucher.voucherNo}</span>
                    <span className="meta"> · {formatDisplayDate(voucher.voucherDate)}</span>
                  </span>
                  <Money value={formatInr(voucher.grandTotal)} strong />
                </Link>
              ))}
            </section>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))', gap: 'var(--space-3)' }}>
            <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <span className="eyebrow">Monthly income</span>
              <Sparkline points={incomePoints} labels={data.monthly.map((month) => monthLabel(month.month))} label="Monthly income trend" formatValue={(value) => formatInr(String(value))} />
            </section>
            <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <span className="eyebrow">Agents</span>
              {agents.length > 0
                ? <Donut data={agents} label="Receipts by agent" />
                : <p className="meta" style={{ margin: 0 }}>No agents recorded.</p>}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
