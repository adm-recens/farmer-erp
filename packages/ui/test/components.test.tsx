import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Banner, BottomNav, Button, ImagePreview, Progress, ToastProvider, useToast } from '../src/index.js';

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

});
