import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { BarChart, Banner, Donut, EmptyState, SegmentedControl, Skeleton, Switch } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import { formatInr } from '../../lib/format.js';
import { listVouchers } from '../vouchers/api.js';
import { getSupplierInsights } from './api.js';
import { dayLabel, monthLabel, voucherLabel } from './labels.js';
import { TimeSeriesChart } from './TimeSeriesChart.js';

type RangeMode = '3m' | '6m' | '12m' | 'all';

function iso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function rangeFor(mode: RangeMode): { from: string; to: string } {
  if (mode === 'all') return { from: '', to: '' };
  const months = mode === '3m' ? 3 : mode === '6m' ? 6 : 12;
  const to = new Date();
  const from = new Date();
  from.setMonth(from.getMonth() - months);
  return { from: iso(from), to: iso(to) };
}

export function SupplierInsightsPage(): JSX.Element {
  const { id } = useParams();
  const [mode, setMode] = useState<RangeMode>('12m');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [includeDrafts, setIncludeDrafts] = useState(false);

  const range = useMemo(() => {
    const base = rangeFor(mode);
    return { from: customFrom || base.from, to: customTo || base.to };
  }, [mode, customFrom, customTo]);
  const invalidRange = Boolean(range.from && range.to && range.from > range.to);

  const query = useQuery({
    queryKey: ['supplier-insights', id, range.from, range.to, includeDrafts],
    queryFn: () => {
      const params = new URLSearchParams();
      if (range.from) params.set('from', range.from);
      if (range.to) params.set('to', range.to);
      if (includeDrafts) params.set('includeDrafts', '1');
      const qs = params.toString();
      return getSupplierInsights(id as string, qs ? `?${qs}` : '');
    },
    enabled: Boolean(id) && !invalidRange,
  });

  const vouchersQuery = useQuery({
    queryKey: ['supplier-vouchers', id, range.from, range.to, includeDrafts],
    queryFn: () => {
      const params = new URLSearchParams();
      params.set('supplierId', id as string);
      params.set('status', includeDrafts ? 'all' : 'confirmed');
      if (range.from) params.set('from', range.from);
      if (range.to) params.set('to', range.to);
      params.set('limit', '100');
      return listVouchers(`?${params.toString()}`);
    },
    enabled: Boolean(id) && !invalidRange,
  });

  const data = query.data;
  let body;
  if (invalidRange) {
    body = <Banner tone="error">From date must be on or before To date.</Banner>;
  } else if (query.isLoading) {
    body = <Skeleton lines={8} />;
  } else if (query.isError) {
    body = <Banner tone="error">{userMessage(query.error)}</Banner>;
  } else if (!data) {
    body = null;
  } else if (data.kpis.voucherCount === 0) {
    body = <EmptyState title="No receipts in this range" action={<Link to="/capture" className="text-link">Scan receipts</Link>} />;
  } else {
    const kpis = data.kpis;
    const monthlyPoints = data.monthly.map((month) => ({
      date: `${month.month}-01`,
      label: monthLabel(month.month),
      value: Number(month.grandTotal),
    }));
    const dailyPoints = data.daily.map((day) => ({
      date: day.date,
      label: dayLabel(day.date),
      value: Number(day.grandTotal),
    }));
    const voucherPoints = [...(vouchersQuery.data?.data ?? [])].reverse().map((voucher) => ({
      date: voucher.voucherDate,
      label: voucherLabel(voucher.voucherDate),
      value: Number(voucher.grandTotal),
    }));
    const counts = data.monthly.map((month) => ({ label: monthLabel(month.month), value: month.count }));
    const deductions = data.deductionsByLabel.slice(0, 6).map((item) => ({ label: item.label || 'Unlabeled', value: Number(item.total) }));
    const agents = data.agents.slice(0, 6).map((agent) => ({ label: agent.name, value: agent.count }));

    body = (
      <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))', gap: 'var(--space-2)' }}>
          {[
            { label: 'Net income', value: formatInr(kpis.grandTotal) },
            { label: 'Receipts', value: String(kpis.voucherCount) },
            { label: 'Avg per voucher', value: formatInr(kpis.avgGrandTotal) },
            { label: 'Deductions', value: formatInr(kpis.deductionsTotal) },
            { label: 'Total qty', value: kpis.totalQty },
          ].map((kpi) => (
            <div key={kpi.label} className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
              <span className="eyebrow">{kpi.label}</span>
              <span className="tnum" style={{ fontSize: 'var(--font-size-xl)', fontWeight: 'var(--font-weight-bold)', overflowWrap: 'anywhere' }}>{kpi.value}</span>
            </div>
          ))}
        </div>
        <span className="meta">Confirmed {kpis.confirmedCount} · Drafts {kpis.draftCount}</span>

        <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <span className="eyebrow">Monthly income</span>
          <TimeSeriesChart
            mode="monthly"
            monthly={monthlyPoints}
            daily={dailyPoints}
            label="Monthly income"
            color="var(--color-primary)"
            formatValue={(value) => formatInr(String(value))}
          />
        </section>

        <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <span className="eyebrow">Income per voucher</span>
          {vouchersQuery.isError
            ? <Banner tone="error">{userMessage(vouchersQuery.error)}</Banner>
            : vouchersQuery.isLoading
              ? <Skeleton lines={3} />
              : voucherPoints.length > 0
                ? <TimeSeriesChart
                    mode="voucher"
                    vouchers={voucherPoints}
                    label="Income per voucher"
                    color="var(--color-primary)"
                    formatValue={(value) => formatInr(String(value))}
                  />
                : <p className="meta" style={{ margin: 0 }}>No vouchers in this range.</p>}
        </section>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))', gap: 'var(--space-3)' }}>
          <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            <span className="eyebrow">Receipt frequency</span>
            <BarChart data={counts} label="Receipts per month" color="var(--color-primary)" />
          </section>
          <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            <span className="eyebrow">Deductions</span>
            {deductions.length > 0 ? <BarChart data={deductions} label="Deductions by label" formatValue={(value) => formatInr(String(value))} /> : <p className="meta" style={{ margin: 0 }}>No deductions in this range.</p>}
          </section>
          <section className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            <span className="eyebrow">Agent mix</span>
            {agents.length > 0 ? <Donut data={agents} label="Receipts by agent" /> : <p className="meta" style={{ margin: 0 }}>No agents in this range.</p>}
          </section>
        </div>

        <div className="card" style={{ padding: 'var(--space-3)', display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
          <span className="eyebrow">Receipt quality</span>
          <span className="meta">
            {data.confidence.total > 0
              ? `AI confidence ${Math.round((data.confidence.average ?? 0) * 100)}% · ${data.confidence.lowCount} low-confidence of ${data.confidence.total}`
              : 'No AI confidence data in this range.'}
          </span>
        </div>
      </>
    );
  }

  return (
    <section className="page">
      <div className="intro">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', minWidth: 0 }}>
          <Link to={`/suppliers/${id}`} className="text-link">← Dashboard</Link>
          <h1 className="display" style={{ margin: 0 }}>{data?.supplier.name ?? 'Supplier insights'}</h1>
          <span className="meta">Receipt insights</span>
        </div>
        <Link to={`/suppliers/${id}/details`} className="text-link">Details</Link>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <div style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
          <SegmentedControl
            ariaLabel="Insight range"
            options={[
              { value: '3m', label: '3 months' },
              { value: '6m', label: '6 months' },
              { value: '12m', label: '12 months' },
              { value: 'all', label: 'All time' },
            ]}
            value={mode}
            onChange={(value) => { setMode(value as RangeMode); setCustomFrom(''); setCustomTo(''); }}
          />
        </div>
        <div className="filter-grid">
          <label className="meta" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            From
            <input type="date" className="input" aria-label="From date" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} />
          </label>
          <label className="meta" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            To
            <input type="date" className="input" aria-label="To date" value={customTo} onChange={(event) => setCustomTo(event.target.value)} />
          </label>
        </div>
        <Switch label="Include drafts" description="Show draft receipts in totals and charts." checked={includeDrafts} onChange={setIncludeDrafts} />
      </div>

      {body}
    </section>
  );
}
