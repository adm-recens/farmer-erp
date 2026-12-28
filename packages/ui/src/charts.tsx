import type { CSSProperties } from 'react';

const hiddenTableStyle: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

const chartColors = [
  'var(--color-primary)',
  'var(--color-chip-text)',
  'var(--color-warning)',
  'var(--color-danger)',
  'var(--color-muted)',
];

function DataTable({ label, rows }: { label: string; rows: { label: string; value: string }[] }) {
  return (
    <table style={hiddenTableStyle}>
      <caption>{label}</caption>
      <thead>
        <tr><th>Label</th><th>Value</th></tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}><td>{row.label}</td><td>{row.value}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

export function Sparkline({
  points,
  label,
  labels,
  formatValue = (value) => String(value),
}: {
  points: number[];
  label: string;
  labels?: string[];
  formatValue?: (value: number) => string;
}) {
  const safe = points.length > 0 ? points : [0];
  const max = Math.max(...safe);
  const min = Math.min(...safe);
  const span = max - min || 1;
  const coords = safe.map((value, index) => {
    const x = safe.length === 1 ? 50 : (index / (safe.length - 1)) * 100;
    const y = 30 - ((value - min) / span) * 26;
    return `${x},${y}`;
  });
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
      <svg aria-hidden="true" viewBox="0 0 100 32" preserveAspectRatio="none" style={{ width: '100%', height: '48px', overflow: 'visible' }}>
        <polyline points={coords.join(' ')} fill="none" stroke="var(--color-primary)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <DataTable label={label} rows={safe.map((value, index) => ({ label: labels?.[index] ?? `Point ${index + 1}`, value: formatValue(value) }))} />
    </div>
  );
}

export function BarChart({
  data,
  label,
  formatValue = (value) => String(value),
  color,
  onBarSelect,
  selectedIndex,
  labelEvery,
}: {
  data: { label: string; value: number }[];
  label: string;
  formatValue?: (value: number) => string;
  color?: string;
  onBarSelect?: (index: number | null) => void;
  selectedIndex?: number | null;
  labelEvery?: number;
}) {
  const max = Math.max(0, ...data.map((item) => item.value));
  if (data.length === 0) {
    return <p className="meta" style={{ margin: 0 }}>No data for this range.</p>;
  }
  const step = labelEvery ?? Math.max(1, Math.ceil(data.length / 12));
  const dense = data.length > 12;
  const barFlex = dense ? '0 0 44px' : 1;
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
      <div style={{ overflowX: dense ? 'auto' : undefined }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', minWidth: dense ? `${data.length * 48}px` : undefined }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 'var(--space-1)', height: '120px' }}>
            {data.map((item, index) => (
              <button
                key={`${item.label}-${index}`}
                type="button"
                aria-label={`${item.label}: ${formatValue(item.value)}`}
                aria-pressed={selectedIndex === index}
                onClick={() => onBarSelect?.(index)}
                onMouseEnter={() => onBarSelect?.(index)}
                onFocus={() => onBarSelect?.(index)}
                onMouseLeave={() => onBarSelect?.(null)}
                onBlur={() => onBarSelect?.(null)}
                style={{
                  flex: barFlex,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  height: '100%',
                  minWidth: dense ? '44px' : 0,
                  padding: 0,
                  border: 0,
                  background: 'transparent',
                  cursor: onBarSelect ? 'pointer' : 'default',
                  font: 'inherit',
                  borderRadius: '4px',
                  outline: selectedIndex === index ? '2px solid var(--color-primary)' : undefined,
                  outlineOffset: '2px',
                }}
              >
                <div
                  style={{
                    height: `${max > 0 ? Math.max(2, (item.value / max) * 100) : 2}%`,
                    background: color ?? chartColors[index % chartColors.length],
                    borderRadius: '4px 4px 2px 2px',
                    minHeight: '2px',
                  }}
                />
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
            {data.map((item, index) => (
              <span
                key={`${item.label}-${index}`}
                className="meta"
                style={{ flex: barFlex, minWidth: dense ? '44px' : 0, textAlign: 'center', overflowWrap: 'anywhere', whiteSpace: 'normal', lineHeight: 1.15, minHeight: '2.2em', fontSize: '0.65rem' }}
              >
                {index % step === 0 || index === data.length - 1 ? item.label : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
      <DataTable label={label} rows={data.map((item) => ({ label: item.label, value: formatValue(item.value) }))} />
    </div>
  );
}

export function Donut({
  data,
  label,
  formatValue = (value) => String(value),
}: {
  data: { label: string; value: number }[];
  label: string;
  formatValue?: (value: number) => string;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
      <svg aria-hidden="true" viewBox="0 0 40 40" style={{ width: '112px', height: '112px', flex: '0 0 auto' }}>
        <circle cx="20" cy="20" r={radius} fill="none" stroke="var(--color-border)" strokeWidth="6" />
        {total > 0
          ? data.map((item, index) => {
              const length = (item.value / total) * circumference;
              const dash = `${length} ${circumference - length}`;
              const element = (
                <circle
                  key={item.label}
                  cx="20"
                  cy="20"
                  r={radius}
                  fill="none"
                  stroke={chartColors[index % chartColors.length]}
                  strokeWidth="6"
                  strokeDasharray={dash}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 20 20)"
                />
              );
              offset += length;
              return element;
            })
          : null}
      </svg>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
        {data.map((item, index) => (
          <li key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--font-size-sm)' }}>
            <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: chartColors[index % chartColors.length], flex: '0 0 auto' }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
            <span className="tnum meta" style={{ marginLeft: 'auto' }}>{formatValue(item.value)}</span>
          </li>
        ))}
      </ul>
      <DataTable label={label} rows={data.map((item) => ({ label: item.label, value: formatValue(item.value) }))} />
    </div>
  );
}
