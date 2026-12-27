import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Banner, Button, SegmentedControl } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import { useOnline } from '../../hooks/useOnline.js';
import type { VoucherUpdateInput } from '../../api/types.js';
import { confirmVoucher, createVoucher, getSettings, uploadImage } from './api.js';
import { BULK_MAX_ITEMS } from './bulkConfig.js';
import { formatDisplayDate } from '../../lib/format.js';
import { VoucherForm } from './VoucherForm.js';
import { ScanQueue, type ManualFallbackPayload } from './ScanQueue.js';

type CaptureMode = 'scan' | 'manual';

export function CapturePage(): JSX.Element {
  const online = useOnline();
  const navigate = useNavigate();

  const [mode, setMode] = useState<CaptureMode>('scan');
  const [scanBusy, setScanBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualImageId, setManualImageId] = useState<string | null>(null);
  const [manualBlob, setManualBlob] = useState<Blob | null>(null);
  const [manualFilename, setManualFilename] = useState('receipt.jpg');
  const [manualPreviewUrl, setManualPreviewUrl] = useState<string | null>(null);
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const maxUploadItems = settings.data?.voucherMaxUploadItems ?? BULK_MAX_ITEMS;
  const [manualDuplicate, setManualDuplicate] = useState<{
    code: string;
    existingVoucherId?: string;
    existingVoucherNo?: string;
    existingVoucherDate?: string;
    existingSupplierName?: string;
  } | null>(null);
  const pendingManualRef = useRef<{ payload: VoucherUpdateInput; mode: 'draft' | 'confirm' } | null>(null);
  const previewRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function setPreview(url: string | null): void {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = url;
    setManualPreviewUrl(url);
  }

  function handleManualFallback(payload: ManualFallbackPayload): void {
    setManualImageId(payload.imageId ?? null);
    setManualBlob(payload.blob ?? null);
    setManualFilename(payload.filename);
    setPreview(payload.previewUrl ?? (payload.blob ? URL.createObjectURL(payload.blob) : null));
    setError(null);
    setMode('manual');
  }

  async function handleManualSubmit(
    payload: VoucherUpdateInput,
    submitMode: 'draft' | 'confirm',
    allowPossibleDuplicate = false,
  ): Promise<void> {
    setPending(true);
    setError(null);
    setManualDuplicate(null);
    try {
      let imageId = manualImageId;
      if (!imageId && manualBlob) {
        try {
          const uploaded = await uploadImage(manualBlob, manualFilename, { allowPossibleDuplicate });
          imageId = uploaded.image.id;
        } catch (err) {
          const duplicate = err as {
            code?: string;
            details?: {
              existingVoucherId?: string;
              existingVoucherNo?: string;
              existingVoucherDate?: string;
              existingSupplierName?: string;
            };
          };
          if (duplicate.code === 'DUPLICATE_IMAGE' || duplicate.code === 'POSSIBLE_DUPLICATE_IMAGE') {
            setManualDuplicate({
              code: duplicate.code,
              existingVoucherId: duplicate.details?.existingVoucherId,
              existingVoucherNo: duplicate.details?.existingVoucherNo,
              existingVoucherDate: duplicate.details?.existingVoucherDate,
              existingSupplierName: duplicate.details?.existingSupplierName,
            });
            pendingManualRef.current = { payload, mode: submitMode };
            return;
          }
          throw err;
        }
      }
      const created = await createVoucher({ ...payload, imageId: imageId ?? undefined });
      if (submitMode === 'confirm') await confirmVoucher(created.id);
      navigate('/vouchers/' + created.id);
    } catch (err) {
      setError(userMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="page list-measure">
      {!online ? <Banner tone="error">No connection — actions disabled</Banner> : null}

      <div style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
        <SegmentedControl
          ariaLabel="Capture mode"
          options={[{ value: 'scan', label: 'Scan with AI' }, { value: 'manual', label: 'Manual entry' }]}
          value={mode}
          onChange={(value) => setMode(value as CaptureMode)}
          disabled={pending || scanBusy}
        />
      </div>

      <div hidden={mode !== 'scan'}>
        <ScanQueue
          online={online}
          maxItems={maxUploadItems}
          onManualFallback={handleManualFallback}
          onBusyChange={setScanBusy}
        />
      </div>

      {mode === 'manual' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {manualDuplicate ? (
            <Banner tone="error">
              <span>
                This photo {manualDuplicate.code === 'POSSIBLE_DUPLICATE_IMAGE' ? 'may already be' : 'is already'} on an
                existing voucher
                {manualDuplicate.existingVoucherNo
                  ? ` (Voucher ${manualDuplicate.existingVoucherNo}${manualDuplicate.existingSupplierName ? `, ${manualDuplicate.existingSupplierName}` : ''}${manualDuplicate.existingVoucherDate ? `, ${formatDisplayDate(manualDuplicate.existingVoucherDate)}` : ''})`
                  : ''}
                .{' '}
                {manualDuplicate.existingVoucherId ? (
                  <Link className="text-link" to={'/vouchers/' + manualDuplicate.existingVoucherId}>
                    Open voucher
                  </Link>
                ) : null}
                {manualDuplicate.code === 'POSSIBLE_DUPLICATE_IMAGE' && pendingManualRef.current ? (
                  <Button
                    variant="secondary"
                    style={{ marginLeft: 'var(--space-2)' }}
                    onClick={() => {
                      const pendingManual = pendingManualRef.current;
                      if (pendingManual) void handleManualSubmit(pendingManual.payload, pendingManual.mode, true);
                    }}
                  >
                    Use photo anyway
                  </Button>
                ) : null}
              </span>
            </Banner>
          ) : null}
          {error ? <Banner tone="error">{error}</Banner> : null}
          {pending ? <Banner tone="info">Saving voucher…</Banner> : null}
          <VoucherForm
            online={online}
            submitting={pending}
            imageUrl={manualPreviewUrl}
            onSubmit={handleManualSubmit}
          />
        </div>
      ) : null}
    </section>
  );
}
