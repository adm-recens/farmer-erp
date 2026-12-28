import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { TimeSeriesChart } from './TimeSeriesChart.js';

afterEach(() => cleanup());

const monthly = [
  { date: '2026-01-01', label: 'Jan 2026', value: 100 },
  { date: '2026-02-01', label: 'Feb 2026', value: 200 },
  { date: '2026-03-01', label: 'Mar 2026', value: 150 },
];

describe('TimeSeriesChart', () => {
  it('shows year/month labels, hover/tap values, brush and zoom controls', async () => {
    render(<TimeSeriesChart mode="monthly" monthly={monthly} label="Monthly income" formatValue={(value) => `₹${value}`} />);

    expect(screen.getAllByText('Jan 2026').length).toBeGreaterThan(0);
    expect(screen.getByRole('group', { name: 'Monthly income' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Start date' })).toHaveStyle({ width: '44px' });
    expect(screen.getByRole('slider', { name: 'End date' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Jan 2026: ₹100' }));
    expect(screen.getByText('Jan 2026 · ₹100')).toBeInTheDocument();

    const start = screen.getByRole('slider', { name: 'Start date' });
    const before = Number(start.getAttribute('aria-valuenow'));
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(Number(screen.getByRole('slider', { name: 'Start date' }).getAttribute('aria-valuenow'))).toBeGreaterThan(before);

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(Number(screen.getByRole('slider', { name: 'Start date' }).getAttribute('aria-valuenow'))).toBe(before);
  });

  it('switches to daily labels for a short range', () => {
    const daily = Array.from({ length: 30 }, (_, index) => {
      const date = new Date(2026, 0, index + 1);
      const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      return { date: iso, label: `${String(date.getDate()).padStart(2, '0')} Jan 26`, value: index + 1 };
    });
    render(<TimeSeriesChart mode="monthly" monthly={[monthly[0]!]} daily={daily} label="Monthly income" formatValue={(value) => String(value)} />);
    expect(screen.getAllByText('01 Jan 26').length).toBeGreaterThan(0);
  });
});
