import type { CSSProperties, ReactNode } from 'react';
import { Controller } from 'react-hook-form';
import type {
  Control,
  FieldArrayWithId,
  FieldErrors,
  UseFormRegister,
  UseFormWatch,
} from 'react-hook-form';
import { Button, Field, NumericInput, Section, StatRow } from '@farmer/ui';
import { multiplyMoney } from '@farmer/shared';
import type { VoucherFormValues } from './VoucherForm.js';
import { SourceReceipt } from './SourceReceipt.js';


const sectionLabelStyle: CSSProperties = {
  margin: 0,
  fontSize: 'var(--font-size-xs)',
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: 'var(--color-muted)',
};

const rowStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  paddingTop: 'var(--space-3)',
  borderTop: '1px solid var(--color-border)',
  minWidth: 0,
};

const fieldGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
  gap: 'var(--space-2)',
  minWidth: 0,
};

export function itemAmount(qty: string, price: string): string {
  const q = qty.trim() || '0';
  const p = price.trim() || '0';
  try {
    return multiplyMoney(q, p);
  } catch {
    return '0.00';
  }
}

export function VoucherFields({
  receiptUrl,
  children,
}: {
  receiptUrl?: string | null;
  children: ReactNode;
}) {
  const columnStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 'var(--space-3)',
    minWidth: 0,
  };

  const fields = (
    <div
      className="card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
        padding: 'var(--space-4)',
        minWidth: 0,
      }}
    >
      {children}
    </div>
  );

  if (!receiptUrl) {
    return <div style={columnStyle}>{fields}</div>;
  }

  return (
    <div className="workspace">
      <aside className="receipt-rail" aria-label="Source receipt">
        <SourceReceipt url={receiptUrl} alt="Voucher receipt" />
      </aside>
      <div style={columnStyle}>{fields}</div>
    </div>
  );
}

export function HeaderFields({
  register,
  errors,
}: {
  register: UseFormRegister<VoucherFormValues>;
  errors: FieldErrors<VoucherFormValues>;
}) {
  return (
    <Section ariaLabel="Voucher header" flat>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }} aria-label="Supplier (primary)">
        <h2 style={sectionLabelStyle}>Supplier</h2>
        <Field label="Supplier Name" htmlFor="supplierName" error={errors.supplierName?.message}>
          <input
            id="supplierName"
            className="input" style={{ fontSize: 'var(--font-size-lg)', fontWeight: 'var(--font-weight-semibold)' }}
            {...register('supplierName')}
          />
        </Field>
      </section>

      <div style={fieldGridStyle}>
        <Field label="Voucher No" htmlFor="voucherNo" error={errors.voucherNo?.message}>
          <input id="voucherNo" className="input" {...register('voucherNo')} />
        </Field>
        <Field label="Voucher Date" htmlFor="voucherDate" error={errors.voucherDate?.message}>
          <input id="voucherDate" type="date" className="input" {...register('voucherDate')} />
        </Field>
      </div>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }} aria-label="Agent details (secondary)">
        <h2 style={sectionLabelStyle}>Agent details</h2>
        <div style={fieldGridStyle}>
          <Field label="Agent Name" htmlFor="agentName" error={errors.agentName?.message}>
            <input id="agentName" className="input" {...register('agentName')} />
          </Field>
          <Field label="Agent Address" htmlFor="agentAddress">
            <input id="agentAddress" className="input" {...register('agentAddress')} />
          </Field>
          <Field label="Agent Phone" htmlFor="agentPhone">
            <input id="agentPhone" className="input" {...register('agentPhone')} />
          </Field>
        </div>
      </section>

      <Field label="Notes" htmlFor="notes">
        <textarea id="notes" className="input" style={{ minHeight: '72px' }} {...register('notes')} />
      </Field>
    </Section>
  );
}

export function ItemsEditor({
  register,
  control,
  errors,
  fields,
  append,
  remove,
  watch,
}: {
  register: UseFormRegister<VoucherFormValues>;
  control: Control<VoucherFormValues>;
  errors: FieldErrors<VoucherFormValues>;
  fields: FieldArrayWithId<VoucherFormValues, 'items', 'id'>[];
  append: (value: { qty: string; price: string; amount?: string }) => void;
  remove: (index: number) => void;
  watch: UseFormWatch<VoucherFormValues>;
}) {
  void register;
  void errors;
  const items = watch('items');

  return (
    <Section title="Items" ariaLabel="Items" flat>
      {fields.map((field, index) => {
        const row = items[index] ?? { qty: '', price: '' };
        return (
          <div key={field.id} style={rowStyle} data-testid={`item-row-${index}`}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
              <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-semibold)', color: 'var(--color-muted)' }}>
                Item {index + 1}
              </span>
              <Button
                variant="secondary"
                aria-label={`Remove item ${index + 1}`}
                disabled={fields.length <= 1}
                onClick={() => remove(index)}
                style={{ minHeight: '44px', padding: '0 var(--space-2)' }}
              >
                Remove
              </Button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
              <Field label="Quantity">
                <Controller
                  control={control}
                  name={`items.${index}.qty`}
                  render={({ field: qtyField }) => (
                    <NumericInput
                      aria-label="Quantity"
                      value={qtyField.value}
                      onChange={qtyField.onChange}
                    />
                  )}
                />
              </Field>
              <Field label="Price">
                <Controller
                  control={control}
                  name={`items.${index}.price`}
                  render={({ field: priceField }) => (
                    <NumericInput
                      aria-label="Price"
                      value={priceField.value}
                      onChange={priceField.onChange}
                    />
                  )}
                />
              </Field>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)', fontSize: 'var(--font-size-md)' }}>
              <span style={{ color: 'var(--color-muted)' }}>Amount</span>
              <span className="tnum" data-testid="item-amount" style={{ fontWeight: 'var(--font-weight-semibold)' }}>
                {itemAmount(row.qty, row.price)}
              </span>
            </div>
          </div>
        );
      })}
      <Button variant="secondary" onClick={() => append({ qty: '', price: '', amount: '' })}>
        Add item
      </Button>
    </Section>
  );
}

export function DeductionsEditor({
  register,
  control,
  fields,
  append,
  remove,
}: {
  register: UseFormRegister<VoucherFormValues>;
  control: Control<VoucherFormValues>;
  errors: FieldErrors<VoucherFormValues>;
  fields: FieldArrayWithId<VoucherFormValues, 'deductions', 'id'>[];
  append: (value: { label: string; ratePercent?: string | null; amount: string }) => void;
  remove: (index: number) => void;
}) {
  return (
    <Section title="Deductions" ariaLabel="Deductions" flat>
      {fields.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--color-muted)', fontSize: 'var(--font-size-sm)' }}>
          No deductions on this receipt.
        </p>
      ) : null}
      {fields.map((field, index) => (
        <div key={field.id} style={rowStyle} data-testid={`deduction-row-${index}`}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
            <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-semibold)', color: 'var(--color-muted)' }}>
              Deduction {index + 1}
            </span>
            <Button
              variant="secondary"
              aria-label={`Remove deduction ${index + 1}`}
              onClick={() => remove(index)}
              style={{ minHeight: '44px', padding: '0 var(--space-2)' }}
            >
              Remove
            </Button>
          </div>
          <Field label="Label">
            <input
              className="input"
              placeholder="Unlabeled deduction"
              aria-label="Deduction label"
              {...register(`deductions.${index}.label`)}
            />
          </Field>
          <div style={fieldGridStyle}>
            <Field label="Rate %">
              <input
                className="input"
                aria-label="Deduction rate"
                {...register(`deductions.${index}.ratePercent`)}
              />
            </Field>
            <Field label="Amount">
              <Controller
                control={control}
                name={`deductions.${index}.amount`}
                render={({ field: amountField }) => (
                  <NumericInput
                    aria-label="Deduction amount"
                    value={amountField.value}
                    onChange={amountField.onChange}
                  />
                )}
              />
            </Field>
          </div>
        </div>
      ))}
      <Button
        variant="secondary"
        onClick={() => append({ label: '', ratePercent: '', amount: '' })}
      >
        Add deduction
      </Button>
    </Section>
  );
}

export function TotalsPanel({
  control,
  errors,
  gross,
  deductionsTotal,
  computed,
  delta,
  mismatch,
}: {
  control: Control<VoucherFormValues>;
  errors: FieldErrors<VoucherFormValues>;
  gross: string;
  deductionsTotal: string;
  computed: string;
  delta: string;
  mismatch: boolean;
}) {
  return (
    <div data-mismatch={mismatch}>
      <Section title="Totals" ariaLabel="Totals" flat>
        <StatRow label="Gross total" value={gross} testId="gross-total" />
        <StatRow label="Deductions" value={deductionsTotal} testId="deductions-total" />
        <StatRow label="Computed net" value={computed} testId="net-total" />
        <StatRow label="Delta" value={delta} highlight={mismatch} testId="delta" />
        <Field label="Grand total" htmlFor="grandTotal" error={errors.grandTotal?.message}>
          <Controller
            control={control}
            name="grandTotal"
            render={({ field }) => (
              <NumericInput
                id="grandTotal"
                aria-label="Grand total"
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </Field>
      </Section>
    </div>
  );
}
