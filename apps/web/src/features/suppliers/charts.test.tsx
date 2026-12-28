import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BarChart, Donut, Sparkline } from '@farmer/ui';

afterEach(() => cleanup());

describe('supplier charts', () => {
  it('renders accessible chart labels and data', () => {
    render(
      <div>
        <Sparkline points={[1, 2, 3]} label="Spend trend" />
        <BarChart data={[{ label: 'Jan', value: 10 }, { label: 'Feb', value: 20 }]} label="Monthly spend" />
        <Donut data={[{ label: 'Agent A', value: 2 }, { label: 'Agent B', value: 1 }]} label="Agent mix" />
      </div>,
    );
    expect(screen.getByRole('img', { name: 'Spend trend' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Monthly spend' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Agent mix' })).toBeInTheDocument();
    expect(screen.getAllByText('Jan').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Agent A').length).toBeGreaterThan(0);
  });
});
