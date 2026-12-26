import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VoucherForm, type VoucherFormProps } from './VoucherForm.js';

afterEach(() => {
  cleanup();
});

function renderForm(overrides: Partial<VoucherFormProps> = {}) {
  const { onSubmit = vi.fn(), ...rest } = overrides;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <VoucherForm onSubmit={onSubmit} submitting={false} online={true} {...rest} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { onSubmit };
}

describe('VoucherForm', () => {
  it('renders one item row, adds a row, and removes it (min 1 enforced)', async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getAllByLabelText('Quantity')).toHaveLength(1);
    expect(screen.getByLabelText('Remove item 1')).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /add item/i }));
    expect(screen.getAllByLabelText('Quantity')).toHaveLength(2);

    const removeButtons = screen.getAllByLabelText(/remove item/i);
    await user.click(removeButtons[removeButtons.length - 1]!);
    expect(screen.getAllByLabelText('Quantity')).toHaveLength(1);
    expect(screen.getByLabelText('Remove item 1')).toBeDisabled();
  });

  it('shows the computed item amount and live computed net', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText('Quantity'), '2');
    await user.type(screen.getByLabelText('Price'), '10');

    await waitFor(() => expect(screen.getByTestId('item-amount')).toHaveTextContent('20.00'));
    expect(screen.getByTestId('net-total')).toHaveTextContent('20.00');
  });

  it('treats an unlabeled deduction as normal without a warning', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole('button', { name: /add deduction/i }));

    expect(await screen.findByPlaceholderText('Unlabeled deduction')).toBeInTheDocument();
    expect(screen.queryByText(/add a label/i)).not.toBeInTheDocument();
  });

  it('disables both submit buttons when offline', () => {
    renderForm({ online: false });

    expect(screen.getByRole('button', { name: /save draft/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /confirm & save/i })).toBeDisabled();
  });

  it('disables both submit buttons while submitting', () => {
    renderForm({ submitting: true });

    expect(screen.getByRole('button', { name: /save draft/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /confirm & save/i })).toBeDisabled();
  });

  it('renders a duplicate error banner', () => {
    renderForm({ duplicateError: { existingVoucherId: 'v1' } });

    expect(screen.getByText(/already exists/i)).toBeInTheDocument();
  });

  it('puts supplier before agent details', () => {
    renderForm();
    const supplier = screen.getByLabelText('Supplier Name');
    const agent = screen.getByLabelText('Agent Name');
    expect(supplier.compareDocumentPosition(agent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Supplier' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Agent details' })).toBeInTheDocument();
  });

  it('shows the receipt enlargement hint when an image is present', () => {
    renderForm({ imageUrl: '/api/v1/images/i/content' });
    expect(screen.getByText(/hover or tap to enlarge/i)).toBeInTheDocument();
  });

});
