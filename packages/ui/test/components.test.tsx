import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ActionBar, Banner, BottomNav, Button, ImagePreview, ListRow, Money, PageHeader, Progress, Section, SegmentedControl, SettingRow, StatRow, StatusChip, Switch, ToastProvider, useToast } from '../src/index.js';

afterEach(cleanup);

describe('@farmer/ui components', () => {
  it('Button with loading is disabled and aria-busy', () => {
    render(<Button loading>Save</Button>);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveTextContent('Save…');
  });

  it('Banner tone="warning" renders role="status" with text', () => {
    render(<Banner tone="warning">Low stock</Banner>);
    const banner = screen.getByRole('status');
    expect(banner).toHaveAttribute('data-tone', 'warning');
    expect(banner).toHaveTextContent('Low stock');
  });

  it('ToastProvider shows a toast in a role="status" region after click', () => {
    function ToastTrigger() {
      const { show } = useToast();
      return (
        <button type="button" onClick={() => show('Saved')}>
          Notify
        </button>
      );
    }

    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));

    const region = screen.getByRole('status');
    expect(region).toHaveTextContent('Saved');
  });

  it('Progress exposes progressbar semantics and clamps values', () => {
    const { rerender } = render(<Progress value={3} max={10} label="Receipts processed" />);
    const bar = screen.getByRole('progressbar', { name: 'Receipts processed' });
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '10');
    expect(bar).toHaveAttribute('aria-valuenow', '3');

    rerender(<Progress value={99} max={10} label="Receipts processed" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '10');

    rerender(<Progress value={-4} max={10} label="Receipts processed" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('BottomNav renders one link per item and marks the active route', () => {
    const items = [
      { label: 'Home', to: '/', icon: 'H', order: 1 },
      { label: 'Vouchers', to: '/vouchers', icon: 'V', order: 2 },
    ];

    render(
      <MemoryRouter initialEntries={['/vouchers']}>
        <BottomNav items={items} />
      </MemoryRouter>,
    );

    expect(screen.getAllByRole('link')).toHaveLength(items.length);
    expect(screen.getByRole('link', { name: /Vouchers/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Home/ })).not.toHaveAttribute('aria-current');
  });

  it('ImagePreview shows a placeholder when the image fails to load', () => {
    render(<ImagePreview src="/missing.jpg" alt="Voucher 1" />);
    fireEvent.error(screen.getByRole('img', { name: 'Voucher 1' }));
    expect(screen.getByText('Image unavailable')).toBeInTheDocument();
  });


  it('ImagePreview shows a larger hover preview', () => {
    render(<ImagePreview src="/receipt.jpg" alt="Voucher receipt" />);
    const button = screen.getByRole('button', { name: /open image/i });
    fireEvent.mouseEnter(button);
    expect(screen.getByTestId('image-hover-preview')).toBeInTheDocument();
    fireEvent.mouseLeave(button);
    expect(screen.queryByTestId('image-hover-preview')).not.toBeInTheDocument();
  });

  it('PageHeader renders title, subtitle, and action', () => {
    render(<PageHeader title="Vouchers" subtitle="12 receipts" action={<Button>Scan</Button>} />);
    expect(screen.getByText('Vouchers')).toBeInTheDocument();
    expect(screen.getByText('12 receipts')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan' })).toBeInTheDocument();
  });

  it('Section renders a titled region with its content', () => {
    render(<Section title="Totals"><StatRow label="Gross" value="1,000.00" /></Section>);
    expect(screen.getByRole('region', { name: 'Totals' })).toBeInTheDocument();
    expect(screen.getByText('Gross')).toBeInTheDocument();
    expect(screen.getByText('1,000.00')).toBeInTheDocument();
  });

  it('Section flat renders a hairline ledger section', () => {
    render(<Section title="Items" flat><span>3 rows</span></Section>);
    const region = screen.getByRole('region', { name: 'Items' });
    expect(region).toHaveAttribute('data-flat', 'true');
    expect(region).toHaveTextContent('3 rows');
  });

  it('SegmentedControl marks the active option and calls onChange', () => {
    const changes: string[] = [];
    render(
      <SegmentedControl
        ariaLabel="Status"
        options={[{ value: 'all', label: 'All' }, { value: 'draft', label: 'Drafts' }]}
        value="all"
        onChange={(value) => changes.push(value)}
      />,
    );
    const all = screen.getByRole('button', { name: 'All' });
    const drafts = screen.getByRole('button', { name: 'Drafts' });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(drafts).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(drafts);
    expect(changes).toEqual(['draft']);
  });

  it('StatusChip exposes status and label', () => {
    render(<StatusChip status="confirmed" />);
    const chip = screen.getByText('confirmed');
    expect(chip).toHaveAttribute('data-status', 'confirmed');
  });

  it('Money renders tabular amounts and supports emphasis', () => {
    render(<Money value="12,624.00" strong />);
    expect(screen.getByText('12,624.00')).toHaveClass('tnum');
  });

  it('StatRow can highlight a value', () => {
    render(<StatRow label="Delta" value="0.60" highlight testId="delta" />);
    expect(screen.getByTestId('delta')).toHaveTextContent('0.60');
  });

  it('ListRow links when a destination is provided', () => {
    render(
      <MemoryRouter>
        <ListRow to="/vouchers/1" ariaLabel="Open voucher 214">
          <span>214</span>
        </ListRow>
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Open voucher 214' })).toHaveAttribute('href', '/vouchers/1');
  });

  it('Switch exposes switch semantics, description, and toggles', () => {
    const changes: boolean[] = [];
    const { rerender } = render(
      <Switch
        label="Enable search"
        description="Show free-text search on Dashboard and Vouchers."
        checked
        onChange={(value) => changes.push(value)}
      />,
    );
    const control = screen.getByRole('switch', { name: 'Enable search' });
    expect(control).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Show free-text search on Dashboard and Vouchers.')).toBeInTheDocument();
    fireEvent.click(control);
    expect(changes).toEqual([false]);

    rerender(
      <Switch label="Enable search" checked={false} onChange={(value) => changes.push(value)} />,
    );
    expect(screen.getByRole('switch', { name: 'Enable search' })).toHaveAttribute('aria-checked', 'false');
  });

  it('Switch disabled cannot toggle', () => {
    const changes: boolean[] = [];
    render(<Switch label="Enable search" checked disabled onChange={(value) => changes.push(value)} />);
    const control = screen.getByRole('switch', { name: 'Enable search' });
    expect(control).toBeDisabled();
    fireEvent.click(control);
    expect(changes).toEqual([]);
  });

  it('SettingRow associates a label, description and control', () => {
    render(
      <SettingRow
        label="Max receipts"
        description="Per upload batch"
        htmlFor="max-receipts"
        control={<input id="max-receipts" aria-label="Max receipts" defaultValue="25" />}
      />,
    );
    expect(screen.getByText('Per upload batch')).toBeInTheDocument();
    expect(screen.getByLabelText('Max receipts')).toHaveValue('25');
  });

  it('ActionBar renders its children', () => {
    render(<ActionBar><Button>Save</Button></ActionBar>);
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

});
