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
    expect(screen.getByRole('group', { name: 'Spend trend' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Monthly spend' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Agent mix' })).toBeInTheDocument();
    expect(screen.getAllByText('Jan').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Agent A').length).toBeGreaterThan(0);
    expect(screen.getByText('Point 1')).toBeInTheDocument();
  });

  it('gives dense bars a 44px hit target', () => {
    const data = Array.from({ length: 20 }, (_, index) => ({ label: `V${index + 1}`, value: index + 1 }));
    render(<BarChart data={data} label="Dense bars" />);
    const firstBar = screen.getAllByRole('button')[0]!;
    expect(firstBar.getAttribute('style')).toContain('44px');
  });
});
