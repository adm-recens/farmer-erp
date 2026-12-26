import type { CSSProperties } from 'react';
import { Controller } from 'react-hook-form';
import type {
  Control,
  FieldArrayWithId,
  FieldErrors,
  UseFormRegister,
  UseFormWatch,
} from 'react-hook-form';
import { Button, Field, NumericInput } from '@farmer/ui';
import { multiplyMoney } from '@farmer/shared';
import type { VoucherFormValues } from './VoucherForm.js';

const inputStyle: CSSProperties = {
  minHeight: '44px',
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
  color: 'var(--color-text)',
  fontSize: '1rem',
  fontFamily: 'inherit',
};

const sectionStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-3)',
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

const sectionLabelStyle: CSSProperties = {
  margin: 0,
  fontSize: '0.75rem',
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: 'var(--color-muted)',
};

const formCardStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-3)',
  padding: 'var(--space-3)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
};

const sectionHeadingStyle: CSSProperties = {
  margin: 0,
  fontSize: '1rem',
};

const subCardStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
  padding: 'var(--space-2)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-bg)',
};

export function HeaderFields({
  register,
  errors,
}: {
  register: UseFormRegister<VoucherFormValues>;
  errors: FieldErrors<VoucherFormValues>;
}) {
  return (
    <section style={formCardStyle} aria-label="Voucher header">
      <section style={sectionStyle} aria-label="Supplier (primary)">
        <h2 style={sectionLabelStyle}>Supplier</h2>
        <Field label="Supplier Name" htmlFor="supplierName" error={errors.supplierName?.message}>
          <input
            id="supplierName"
            style={{ ...inputStyle, fontSize: '1.0625rem', fontWeight: 600 }}
            {...register('supplierName')}
          />
        </Field>
      </section>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 'var(--space-2)',
        }}
      >
        <Field label="Voucher No" htmlFor="voucherNo" error={errors.voucherNo?.message}>
          <input id="voucherNo" style={inputStyle} {...register('voucherNo')} />
        </Field>
        <Field label="Voucher Date" htmlFor="voucherDate" error={errors.voucherDate?.message}>
          <input id="voucherDate" type="date" style={inputStyle} {...register('voucherDate')} />
        </Field>
      </div>

      <section style={sectionStyle} aria-label="Agent details (secondary)">
        <h2 style={sectionLabelStyle}>Agent details</h2>
        <Field label="Agent Name" htmlFor="agentName" error={errors.agentName?.message}>
          <input id="agentName" style={inputStyle} {...register('agentName')} />
        </Field>
        <Field label="Agent Address" htmlFor="agentAddress">
          <input id="agentAddress" style={inputStyle} {...register('agentAddress')} />
        </Field>
        <Field label="Agent Phone" htmlFor="agentPhone">
          <input id="agentPhone" style={inputStyle} {...register('agentPhone')} />
        </Field>
      </section>

      <Field label="Notes" htmlFor="notes">
        <textarea id="notes" style={inputStyle} {...register('notes')} />
      </Field>
    </section>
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
    <section style={formCardStyle} aria-label="Items">
      <h2 style={sectionHeadingStyle}>Items</h2>
      {fields.map((field, index) => {
        const row = items[index] ?? { qty: '', price: '' };
        return (
          <div key={field.id} style={subCardStyle} data-testid={`item-row-${index}`}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-muted)' }}>
                Item {index + 1}
              </span>
              <Button
                variant="secondary"
                aria-label={`Remove item ${index + 1}`}
                disabled={fields.length <= 1}
                onClick={() => remove(index)}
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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)', fontSize: '0.875rem' }}>
              <span style={{ color: 'var(--color-muted)' }}>Amount</span>
              <span className="tnum" data-testid="item-amount">
                {itemAmount(row.qty, row.price)}
              </span>
            </div>
          </div>
        );
      })}
      <Button variant="secondary" onClick={() => append({ qty: '', price: '', amount: '' })}>
        Add item
      </Button>
    </section>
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
    <section style={formCardStyle} aria-label="Deductions">
      <h2 style={sectionHeadingStyle}>Deductions</h2>
      {fields.map((field, index) => (
        <div key={field.id} style={subCardStyle} data-testid={`deduction-row-${index}`}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-muted)' }}>
              Deduction {index + 1}
            </span>
            <Button
              variant="secondary"
              aria-label={`Remove deduction ${index + 1}`}
              onClick={() => remove(index)}
            >
              Remove
            </Button>
          </div>
          <Field label="Label">
            <input
              style={inputStyle}
              placeholder="Unlabeled deduction"
              aria-label="Deduction label"
              {...register(`deductions.${index}.label`)}
            />
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
            <Field label="Rate %">
              <input
                style={inputStyle}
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
    </section>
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
    <section style={formCardStyle} aria-label="Totals" data-mismatch={mismatch}>
      <h2 style={sectionHeadingStyle}>Totals</h2>
      <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: '1fr auto', gap: 'var(--space-1)' }}>
        <dt>Gross total</dt>
        <dd style={{ margin: 0 }} data-testid="gross-total">
          {gross}
        </dd>
        <dt>Deductions</dt>
        <dd style={{ margin: 0 }} data-testid="deductions-total">
          {deductionsTotal}
        </dd>
        <dt>Computed net</dt>
        <dd style={{ margin: 0 }} data-testid="net-total">
          {computed}
        </dd>
        <dt>Delta</dt>
        <dd
          style={{ margin: 0, color: mismatch ? 'var(--color-danger)' : undefined }}
          data-testid="delta"
        >
          {delta}
        </dd>
      </dl>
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
    </section>
  );
}
