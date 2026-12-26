import { useEffect } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ActionBar, Banner, Button, ImagePreview, Section } from '@farmer/ui';
import { moneyDelta, sumMoney, subtractMoney, withinTolerance, DECIMAL_STRING_RE } from '@farmer/shared';
import type { VoucherDetail, VoucherUpdateInput } from '../../api/types.js';
import { useMediaQuery } from '../../hooks/useMediaQuery.js';
import { VoucherWarnings } from './VoucherWarnings.js';
import {
  DeductionsEditor,
  HeaderFields,
  ItemsEditor,
  TotalsPanel,
  itemAmount,
} from './VoucherFormFields.js';

const decimalString = z.string().regex(/^\d+(\.\d{1,2})?$/);

const voucherFormSchema = z.object({
  voucherNo: z.string().trim().min(1),
  voucherDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  agentName: z.string().trim().min(1),
  agentAddress: z.string(),
  agentPhone: z.string(),
  supplierName: z.string().trim().min(1),
  notes: z.string(),
  grandTotal: decimalString,
  items: z
    .array(
      z.object({
        qty: decimalString,
        price: decimalString,
        amount: z.string().optional(),
      }),
    )
    .min(1),
  deductions: z.array(
    z.object({
      label: z.string(),
      ratePercent: z.string().nullish(),
      amount: decimalString,
    }),
  ),
});

export type VoucherFormValues = z.infer<typeof voucherFormSchema>;

export interface VoucherFormProps {
  initial?: VoucherDetail;
  onSubmit: (payload: VoucherUpdateInput, mode: 'draft' | 'confirm') => void;
  submitting: boolean;
  online: boolean;
  tolerancePaise?: number;
  imageUrl?: string | null;
  duplicateError?: { existingVoucherId?: string } | null;
}

function safeMoney(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? '';
  return DECIMAL_STRING_RE.test(trimmed) ? trimmed : '0';
}

function amountsDiffer(a: string, b: string): boolean {
  const trimmed = a.trim();
  if (!DECIMAL_STRING_RE.test(trimmed)) return false;
  try {
    return moneyDelta(trimmed, b) !== '0.00';
  } catch {
    return false;
  }
}

function toPayload(values: VoucherFormValues): VoucherUpdateInput {
  return {
    voucherNo: values.voucherNo.trim(),
    voucherDate: values.voucherDate,
    agentName: values.agentName.trim(),
    agentAddress: values.agentAddress.trim(),
    agentPhone: values.agentPhone.trim(),
    supplierName: values.supplierName.trim(),
    notes: values.notes.trim(),
    grandTotal: values.grandTotal.trim(),
    items: values.items.map((item) => ({
      qty: item.qty.trim(),
      price: item.price.trim(),
      amount: itemAmount(item.qty, item.price),
    })),
    deductions: values.deductions.map((deduction) => ({
      label: deduction.label.trim(),
      ratePercent:
        deduction.ratePercent && deduction.ratePercent.trim() ? deduction.ratePercent.trim() : undefined,
      amount: deduction.amount.trim(),
    })),
  };
}

export function VoucherForm(props: VoucherFormProps): JSX.Element {
  const { initial, onSubmit, submitting, online, tolerancePaise, imageUrl, duplicateError } = props;

  const defaultValues: VoucherFormValues = {
    voucherNo: initial?.voucherNo ?? '',
    voucherDate: initial?.voucherDate ?? '',
    agentName: initial?.agent.name ?? '',
    agentAddress: initial?.agent.address ?? '',
    agentPhone: initial?.agent.phone ?? '',
    supplierName: initial?.supplier.name ?? '',
    notes: initial?.notes ?? '',
    grandTotal: initial?.grandTotal ?? '',
    items:
      initial && initial.items.length > 0
        ? initial.items.map((item) => ({ qty: item.qty, price: item.price, amount: item.amount }))
        : [{ qty: '', price: '', amount: '' }],
    deductions: initial
      ? initial.deductions.map((deduction) => ({
          label: deduction.label,
          ratePercent: deduction.ratePercent ?? '',
          amount: deduction.amount,
        }))
      : [],
  };

  const { control, handleSubmit, register, watch, formState } = useForm<VoucherFormValues>({
    resolver: zodResolver(voucherFormSchema),
    defaultValues,
  });
  const { errors, isDirty } = formState;

  const itemsArray = useFieldArray({ control, name: 'items' });
  const deductionsArray = useFieldArray({ control, name: 'deductions' });

  const items = useWatch({ control, name: 'items' }) ?? [];
  const deductions = useWatch({ control, name: 'deductions' }) ?? [];
  const grandTotal = useWatch({ control, name: 'grandTotal' }) ?? '';

  useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const itemAmounts = items.map((item) => itemAmount(item.qty, item.price));
  const gross = sumMoney(itemAmounts);
  const deductionsTotal = sumMoney(deductions.map((deduction) => safeMoney(deduction.amount)));
  const computed = subtractMoney(gross, deductionsTotal);
  const tolerance = tolerancePaise ?? 100;
  const grand = safeMoney(grandTotal);
  const mismatch = !withinTolerance(grand, computed, tolerance);
  const delta = moneyDelta(grand, computed);

  const warnings: { code: string; message: string; field?: string }[] = [];
  if (items.some((item, index) => item.amount?.trim() && amountsDiffer(item.amount, itemAmounts[index] ?? '0.00'))) {
    warnings.push({
      code: 'ITEM_AMOUNT_ADJUSTED',
      message: 'Item amount adjusted to quantity × price.',
    });
  }
  if (mismatch) {
    warnings.push({
      code: 'GRAND_TOTAL_MISMATCH',
      message: `Grand total differs from computed net by ${delta}.`,
    });
  }

  const isWide = useMediaQuery('(min-width: 720px)');
  const showAside = isWide && Boolean(imageUrl);

  return (
    <form
      noValidate
      onSubmit={(event) => event.preventDefault()}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
    >
      {duplicateError ? (
        <Banner tone="error">
          This voucher already exists.
          {duplicateError.existingVoucherId
            ? ` (existing voucher ${duplicateError.existingVoucherId})`
            : null}
        </Banner>
      ) : null}

      <div
        style={
          showAside
            ? {
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) 260px',
                gap: 'var(--space-6)',
                alignItems: 'start',
              }
            : { display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', minWidth: 0 }}>
          {imageUrl && !isWide ? (
            <Section title="Original receipt" ariaLabel="Original receipt" flat>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <ImagePreview src={imageUrl} alt="Voucher receipt" width={132} height={176} />
                <span style={{ color: 'var(--color-muted)', fontSize: 'var(--font-size-sm)' }}>
                  Hover or tap to enlarge and compare while you correct the values.
                </span>
              </div>
            </Section>
          ) : null}

          <VoucherWarnings warnings={warnings} />

          <HeaderFields register={register} errors={errors} />

          <ItemsEditor
            register={register}
            control={control}
            errors={errors}
            fields={itemsArray.fields}
            append={itemsArray.append}
            remove={itemsArray.remove}
            watch={watch}
          />

          <DeductionsEditor
            register={register}
            control={control}
            errors={errors}
            fields={deductionsArray.fields}
            append={deductionsArray.append}
            remove={deductionsArray.remove}
          />

          <TotalsPanel
            control={control}
            errors={errors}
            gross={gross}
            deductionsTotal={deductionsTotal}
            computed={computed}
            delta={delta}
            mismatch={mismatch}
          />
        </div>

        {showAside ? (
          <aside
            style={{
              position: 'sticky',
              top: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-2)',
              padding: 'var(--space-3)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-lg)',
              background: 'var(--color-surface)',
              boxShadow: 'var(--shadow-sm)',
            }}
            aria-label="Original receipt"
          >
            <span
              style={{
                fontSize: 'var(--font-size-xs)',
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: 'var(--color-muted)',
              }}
            >
              Original receipt
            </span>
            <ImagePreview src={imageUrl ?? ''} alt="Voucher receipt" width={224} height={300} />
            <span style={{ color: 'var(--color-muted)', fontSize: 'var(--font-size-xs)' }}>
              Hover or tap to enlarge and compare.
            </span>
          </aside>
        ) : null}
      </div>

      {isDirty ? (
        <p style={{ margin: 0, color: 'var(--color-muted)', fontSize: 'var(--font-size-xs)' }}>
          Unsaved changes — Save draft or Confirm &amp; Save.
        </p>
      ) : null}

      <ActionBar sticky>
        <Button
          variant="secondary"
          disabled={!online || submitting}
          loading={submitting}
          style={{ flex: 1 }}
          onClick={handleSubmit((values) => onSubmit(toPayload(values), 'draft'))}
        >
          Save draft
        </Button>
        <Button
          variant="primary"
          disabled={!online || submitting}
          loading={submitting}
          style={{ flex: 1 }}
          onClick={handleSubmit((values) => onSubmit(toPayload(values), 'confirm'))}
        >
          Confirm &amp; Save
        </Button>
      </ActionBar>
    </form>
  );
}
