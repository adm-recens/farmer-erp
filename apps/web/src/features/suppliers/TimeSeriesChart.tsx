import { useEffect, useMemo, useState } from 'react';
import { BarChart, Button } from '@farmer/ui';
import { RangeBrush } from './RangeBrush.js';

export interface TimeSeriesPoint {
  date: string;
  label: string;
  value: number;
}

const DAY = 86_400_000;

function toTime(iso: string): number {
  return new Date(`${iso}T00:00:00`).getTime();
}

function toIso(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function monthEnd(iso: string): string {
  const [year, month] = iso.split('-').map(Number);
  return toIso(new Date(year!, month!, 0).getTime());
}

function daysBetween(from: string, to: string): number {
  return Math.round((toTime(to) - toTime(from)) / DAY);
}

export function TimeSeriesChart({
  label,
  mode,
  monthly,
  daily,
  vouchers,
  formatValue,
  color,
  interactive = true,
}: {
  label: string;
  mode: 'monthly' | 'voucher';
  monthly?: TimeSeriesPoint[];
  daily?: TimeSeriesPoint[];
  vouchers?: TimeSeriesPoint[];
  formatValue: (value: number) => string;
  color?: string;
  interactive?: boolean;
}) {
  const monthlyPoints = monthly ?? [];
  const dailyPoints = daily ?? [];
  const voucherPoints = vouchers ?? [];
  const sourcePoints = mode === 'voucher' ? voucherPoints : [...monthlyPoints, ...dailyPoints];
  const dates = sourcePoints.map((point) => point.date).sort();
  const domainFrom = dates[0] ?? '';
  const lastDate = dates[dates.length - 1] ?? '';
  const domainTo = mode === 'monthly' && lastDate ? monthEnd(lastDate) : lastDate;

  const [range, setRange] = useState({ from: domainFrom, to: domainTo });
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    setRange({ from: domainFrom, to: domainTo });
    setSelectedIndex(null);
  }, [domainFrom, domainTo]);

  const useDaily = mode === 'monthly' && dailyPoints.length > 0 && daysBetween(range.from, range.to) <= 62;

  const points = useMemo(() => {
    if (mode === 'voucher') {
      return voucherPoints.filter((point) => point.date >= range.from && point.date <= range.to);
    }
    if (useDaily) {
      return dailyPoints.filter((point) => point.date >= range.from && point.date <= range.to);
    }
    return monthlyPoints.filter((point) => point.date <= range.to && monthEnd(point.date) >= range.from);
  }, [mode, voucherPoints, useDaily, dailyPoints, monthlyPoints, range.from, range.to]);

  if (sourcePoints.length === 0) {
    return <p className="meta" style={{ margin: 0 }}>No data for this range.</p>;
  }

  const chartData = points.map((point) => ({ label: point.label, value: point.value }));
  const selected = selectedIndex !== null ? points[selectedIndex] : undefined;
  const caption = selected ? `${selected.label} · ${formatValue(selected.value)}` : 'Hover or tap a bar for details';

  function zoom(factor: number): void {
    const domainStart = toTime(domainFrom);
    const domainEnd = toTime(domainTo);
    const start = toTime(range.from);
    const end = toTime(range.to);
    const center = (start + end) / 2;
    const half = Math.max(DAY, ((end - start) / 2) * factor);
    const nextStart = Math.max(domainStart, center - half);
    const nextEnd = Math.min(domainEnd, center + half);
    setRange({ from: toIso(nextStart), to: toIso(nextEnd) });
    setSelectedIndex(null);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <span className="meta" aria-live="polite" style={{ minHeight: '1.2em' }}>{caption}</span>
      <BarChart
        data={chartData}
        label={label}
        color={color}
        formatValue={formatValue}
        onBarSelect={setSelectedIndex}
        selectedIndex={selectedIndex}
        labelEvery={Math.max(1, Math.ceil(chartData.length / 12))}
      />
      {interactive ? (
        <>
          <RangeBrush
            domainFrom={domainFrom}
            domainTo={domainTo}
            value={range}
            onChange={(next) => { setRange(next); setSelectedIndex(null); }}
            label={`${label} date range`}
          />
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <Button variant="secondary" onClick={() => zoom(0.5)}>Zoom in</Button>
            <Button variant="secondary" onClick={() => zoom(2)}>Zoom out</Button>
            <Button variant="secondary" onClick={() => { setRange({ from: domainFrom, to: domainTo }); setSelectedIndex(null); }}>Reset</Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
