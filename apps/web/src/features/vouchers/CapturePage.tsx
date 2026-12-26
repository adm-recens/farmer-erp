import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banner, Button } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import { useOnline } from '../../hooks/useOnline.js';
import type { VoucherUpdateInput } from '../../api/types.js';
import { confirmVoucher, createVoucher, uploadImage } from './api.js';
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
  ): Promise<void> {
    setPending(true);
    setError(null);
    try {
      let imageId = manualImageId;
      if (!imageId && manualBlob) {
        const uploaded = await uploadImage(manualBlob, manualFilename).catch(() => null);
        imageId = uploaded?.image.id ?? null;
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
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      {!online ? <Banner tone="error">No connection — actions disabled</Banner> : null}

      <div
        role="group"
        aria-label="Capture mode"
        style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}
      >
        <Button
          variant={mode === 'scan' ? 'primary' : 'secondary'}
          aria-pressed={mode === 'scan'}
          onClick={() => setMode('scan')}
          disabled={pending || scanBusy}
        >
          Scan with AI
        </Button>
        <Button
          variant={mode === 'manual' ? 'primary' : 'secondary'}
          aria-pressed={mode === 'manual'}
          onClick={() => setMode('manual')}
          disabled={pending || scanBusy}
        >
          Manual entry
        </Button>
      </div>

      <div hidden={mode !== 'scan'}>
        <ScanQueue
          online={online}
          onManualFallback={handleManualFallback}
          onBusyChange={setScanBusy}
        />
      </div>

      {mode === 'manual' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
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
