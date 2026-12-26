import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banner, Button } from '@farmer/ui';
import { ApiError } from '../../api/client.js';
import { useOnline } from '../../hooks/useOnline.js';
import { userMessage } from '../../api/errors.js';
import type { VoucherUpdateInput } from '../../api/types.js';
import { confirmVoucher, createVoucher, scanImage, uploadImage } from './api.js';
import { prepareImage } from './image.js';
import { VoucherForm } from './VoucherForm.js';

type CaptureMode = 'scan' | 'manual';
type CaptureError = { message: string; code?: string; imageId?: string };

function toCaptureError(err: unknown): CaptureError {
  const code = (err as { code?: string }).code;
  const details = (err as { details?: { imageId?: string } }).details;
  const rawMessage = err instanceof Error ? err.message : 'Scan failed';
  const message =
    code !== undefined
      ? userMessage(new ApiError(code, rawMessage, 0, details))
      : userMessage(err);
  return { message, code, imageId: details?.imageId };
}

export function CapturePage(): JSX.Element {
  const online = useOnline();
  const navigate = useNavigate();

  const [mode, setMode] = useState<CaptureMode>('scan');
  const [file, setFile] = useState<File | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<CaptureError | null>(null);
  const [manualImageId, setManualImageId] = useState<string | null>(null);

  const galleryInputRef = useRef<HTMLInputElement>(null);

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setError(null);
    setPreparing(true);
    try {
      const prepared = await prepareImage(selected);
      setBlob(prepared.blob);
      setPreviewUrl(prepared.previewUrl);
    } catch (err) {
      setBlob(null);
      setPreviewUrl(null);
      setError({ message: userMessage(err) });
    } finally {
      setPreparing(false);
    }
  }

  async function runScan() {
    if (!blob) return;
    setPending(true);
    setError(null);
    try {
      const data = await scanImage(blob, 'receipt.jpg');
      navigate('/vouchers/' + data.id + '/edit?created=1');
    } catch (err) {
      const scanError = toCaptureError(err);
      setError(scanError);
      if (scanError.code === 'AI_DISABLED') {
        setMode('manual');
      }
    } finally {
      setPending(false);
    }
  }

  async function enterManually() {
    setPending(true);
    let imageId: string | null = null;
    if (blob) {
      try {
        const uploaded = await uploadImage(blob, file?.name ?? 'receipt.jpg');
        imageId = uploaded.image.id;
      } catch {
        imageId = null;
      }
    }
    setManualImageId(imageId);
    setPending(false);
    setError(null);
    setMode('manual');
  }

  async function handleManualSubmit(payload: VoucherUpdateInput, submitMode: 'draft' | 'confirm') {
    setPending(true);
    setError(null);
    try {
      const created = await createVoucher({ ...payload, imageId: manualImageId ?? undefined });
      if (submitMode === 'confirm') {
        await confirmVoucher(created.id);
      }
      navigate('/vouchers/' + created.id);
    } catch (err) {
      setError({ message: userMessage(err), code: (err as { code?: string }).code });
    } finally {
      setPending(false);
    }
  }

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <h1 style={{ margin: 0, fontSize: '1.25rem' }}>Capture voucher</h1>

      {!online ? <Banner tone="error">No connection — actions disabled</Banner> : null}

      <div role="group" aria-label="Capture mode" style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <Button
          variant={mode === 'scan' ? 'primary' : 'secondary'}
          onClick={() => setMode('scan')}
          disabled={pending}
        >
          Scan with AI
        </Button>
        <Button
          variant={mode === 'manual' ? 'primary' : 'secondary'}
          onClick={() => setMode('manual')}
          disabled={pending}
        >
          Manual entry
        </Button>
      </div>

      {mode === 'scan' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {error?.code === 'AI_DISABLED' ? (
            <Banner tone="info">AI is disabled. Enter manually.</Banner>
          ) : null}

          <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', fontWeight: 600 }}>
            <span>Take photo</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              aria-label="Take photo"
              onChange={handleFileSelect}
              disabled={pending}
            />
          </label>

          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            aria-label="Choose from gallery"
            onChange={handleFileSelect}
            disabled={pending}
            style={{ display: 'none' }}
          />
          <div>
            <Button
              variant="secondary"
              onClick={() => galleryInputRef.current?.click()}
              disabled={pending}
            >
              Choose from gallery
            </Button>
          </div>

          {file ? <p style={{ margin: 0 }}>{file.name}</p> : null}
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Selected receipt preview"
              style={{ maxWidth: '100%', borderRadius: 'var(--radius)' }}
            />
          ) : null}

          <div>
            <Button
              onClick={runScan}
              disabled={!online || pending || !blob}
              loading={pending}
            >
              Upload &amp; Extract
            </Button>
          </div>

          {preparing ? <Banner tone="info">Preparing image…</Banner> : null}
          {pending ? (
            <Banner tone="info">
              Uploading and extracting with AI… this can take up to a minute.
            </Banner>
          ) : null}

          {error ? (
            <div
              role="alert"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)',
                padding: 'var(--space-3)',
                border: '1px solid var(--color-danger)',
                borderRadius: 'var(--radius)',
                background: 'var(--color-surface)',
              }}
            >
              <p style={{ margin: 0 }}>{error.message}</p>
              <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                <Button variant="secondary" onClick={runScan} disabled={!online || pending}>
                  Retry
                </Button>
                <Button variant="secondary" onClick={enterManually} disabled={pending}>
                  Enter manually with this photo
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {error?.code === 'AI_DISABLED' ? (
            <Banner tone="info">AI is disabled. Enter manually.</Banner>
          ) : null}
          {error && error.code !== 'AI_DISABLED' ? (
            <Banner tone="error">{error.message}</Banner>
          ) : null}
          {pending ? <Banner tone="info">Saving voucher…</Banner> : null}
          <VoucherForm
            online={online}
            submitting={pending}
            imageUrl={previewUrl}
            onSubmit={handleManualSubmit}
          />
        </div>
      )}
    </section>
  );
}
