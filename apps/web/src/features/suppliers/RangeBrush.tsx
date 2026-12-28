import { useRef } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { formatDisplayDate } from '../../lib/format.js';

const DAY = 86_400_000;

function toTime(iso: string): number {
  return new Date(`${iso}T00:00:00`).getTime();
}

function toIso(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function RangeBrush({
  domainFrom,
  domainTo,
  value,
  onChange,
  label,
}: {
  domainFrom: string;
  domainTo: string;
  value: { from: string; to: string };
  onChange: (next: { from: string; to: string }) => void;
  label: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<'from' | 'to' | null>(null);
  const domainStart = toTime(domainFrom);
  const domainEnd = toTime(domainTo);
  const span = Math.max(DAY, domainEnd - domainStart);
  const fromTime = clamp(toTime(value.from), domainStart, domainEnd);
  const toTimeValue = clamp(toTime(value.to), domainStart, domainEnd);
  const fromPct = ((fromTime - domainStart) / span) * 100;
  const toPct = ((toTimeValue - domainStart) / span) * 100;

  function setFromTime(ms: number): void {
    const next = clamp(ms, domainStart, toTimeValue - DAY);
    onChange({ from: toIso(next), to: value.to });
  }

  function setToTime(ms: number): void {
    const next = clamp(ms, fromTime + DAY, domainEnd);
    onChange({ from: value.from, to: toIso(next) });
  }

  function updateFromClientX(clientX: number): void {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    const ms = domainStart + ratio * span;
    if (dragging.current === 'from') setFromTime(ms);
    else if (dragging.current === 'to') setToTime(ms);
  }

  function handleDown(which: 'from' | 'to', event: PointerEvent<HTMLButtonElement>): void {
    event.preventDefault();
    dragging.current = which;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateFromClientX(event.clientX);
  }

  function handleMove(event: PointerEvent<HTMLButtonElement>): void {
    if (dragging.current) updateFromClientX(event.clientX);
  }

  function handleUp(event: PointerEvent<HTMLButtonElement>): void {
    dragging.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }

  function handleKey(which: 'from' | 'to', event: KeyboardEvent<HTMLButtonElement>): void {
    const step = event.shiftKey ? 7 * DAY : DAY;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = event.key === 'ArrowLeft' ? -step : step;
    if (which === 'from') setFromTime(fromTime + delta);
    else setToTime(toTimeValue + delta);
  }

  const handleStyle = (pct: number): CSSProperties => ({
    position: 'absolute',
    left: `${pct}%`,
    top: '50%',
    transform: 'translate(-50%, -50%)',
    width: '24px',
    height: '24px',
    padding: 0,
    borderRadius: '999px',
    border: '2px solid var(--color-primary)',
    background: 'var(--color-surface)',
    cursor: 'ew-resize',
    touchAction: 'none',
  });

  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
      <span className="meta" aria-live="polite">
        {formatDisplayDate(value.from)} – {formatDisplayDate(value.to)}
      </span>
      <div style={{ position: 'relative', margin: '12px 0 4px' }}>
        <div ref={trackRef} style={{ height: '6px', borderRadius: '999px', background: 'var(--color-border)' }} />
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            left: `${fromPct}%`,
            width: `${Math.max(0, toPct - fromPct)}%`,
            height: '6px',
            borderRadius: '999px',
            background: 'var(--color-primary)',
          }}
        />
        <button
          type="button"
          role="slider"
          aria-label="Start date"
          aria-orientation="horizontal"
          aria-valuemin={domainStart}
          aria-valuemax={domainEnd}
          aria-valuenow={fromTime}
          aria-valuetext={formatDisplayDate(value.from)}
          onPointerDown={(event) => handleDown('from', event)}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onKeyDown={(event) => handleKey('from', event)}
          style={handleStyle(fromPct)}
        />
        <button
          type="button"
          role="slider"
          aria-label="End date"
          aria-orientation="horizontal"
          aria-valuemin={domainStart}
          aria-valuemax={domainEnd}
          aria-valuenow={toTimeValue}
          aria-valuetext={formatDisplayDate(value.to)}
          onPointerDown={(event) => handleDown('to', event)}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onKeyDown={(event) => handleKey('to', event)}
          style={handleStyle(toPct)}
        />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
        <span className="meta">{formatDisplayDate(domainFrom)}</span>
        <span className="meta">{formatDisplayDate(domainTo)}</span>
      </div>
    </div>
  );
}
