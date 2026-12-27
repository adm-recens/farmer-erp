import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Banner, Button, Progress } from '@farmer/ui';
import { idempotencyKey } from '../../api/client.js';
import type { VoucherDetail } from '../../api/types.js';
import { scanImage } from './api.js';
import { prepareImage } from './image.js';
import { formatDisplayDate } from '../../lib/format.js';
import { BULK_ACCEPT, BULK_CONCURRENCY, BULK_MAX_ITEMS } from './bulkConfig.js';
import {
  classifySelection,
  fileFingerprint,
  mapWithConcurrency,
  type BulkItemStatus,
} from './bulkQueue.js';

export interface ManualFallbackPayload {
  imageId?: string;
  blob?: Blob;
  previewUrl?: string;
  filename: string;
}

interface ScanItem {
  id: string;
  file: File;
  fingerprint: string;
  idempotencyKey: string;
  status: BulkItemStatus;
  previewUrl?: string;
  blob?: Blob;
  voucher?: { id: string; voucherNo: string };
  allowPossibleDuplicate?: boolean;
  error?: {
    code?: string;
    message: string;
    imageId?: string;
    existingVoucherId?: string;
    existingVoucherNo?: string;
    existingVoucherDate?: string;
    existingSupplierName?: string;
    distance?: number;
  };
}

type Phase = 'idle' | 'running' | 'paused' | 'done';

export interface ScanQueueProps {
  online: boolean;
  maxItems?: number;
  onManualFallback(payload: ManualFallbackPayload): void;
  onBusyChange?(busy: boolean): void;
}

const cardStyle = {
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius)',
  background: 'var(--color-surface)',
  padding: 'var(--space-3)',
};

const mutedStyle = { color: 'var(--color-muted)', fontSize: '0.875rem' };

export function ScanQueue({ online, onManualFallback, onBusyChange, maxItems = BULK_MAX_ITEMS }: ScanQueueProps): JSX.Element {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [items, setItems] = useState<ScanItem[]>([]);
  const itemsRef = useRef<ScanItem[]>([]);
  const urlsRef = useRef<Set<string>>(new Set());
  const busyRef = useRef(false);
  const pausedRef = useRef(false);
  const aiDisabledRef = useRef(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [notice, setNotice] = useState('');
  const galleryRef = useRef<HTMLInputElement>(null);

  const busy = phase === 'running' || phase === 'paused';

  function commit(next: ScanItem[]): void {
    itemsRef.current = next;
    setItems(next);
  }

  function update(id: string, patch: Partial<ScanItem>): void {
    commit(itemsRef.current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function trackUrl(url: string): string {
    urlsRef.current.add(url);
    return url;
  }

  function clearItems(): void {
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current.clear();
    commit([]);
    setPhase('idle');
    setNotice('');
    aiDisabledRef.current = false;
    pausedRef.current = false;
  }

  function addFiles(files: File[]): void {
    if (busy || phase === 'done' || files.length === 0) return;
    const existing = new Set(itemsRef.current.map((item) => item.fingerprint));
    const remaining = Math.max(0, maxItems - itemsRef.current.length);
    const result = classifySelection(files, existing, remaining);
    const added: ScanItem[] = result.accepted.map((file) => {
      const key = idempotencyKey();
      return {
        id: key,
        file,
        fingerprint: fileFingerprint(file),
        idempotencyKey: key,
        status: 'queued',
        previewUrl: trackUrl(URL.createObjectURL(file)),
      };
    });
    if (added.length > 0) commit([...itemsRef.current, ...added]);

    const parts: string[] = [];
    if (result.skippedType.length > 0) parts.push(`${result.skippedType.length} unsupported file(s)`);
    if (result.skippedSize.length > 0) parts.push(`${result.skippedSize.length} over 10 MB or empty`);
    if (result.skippedDuplicate.length > 0) parts.push(`${result.skippedDuplicate.length} already selected`);
    if (result.truncated > 0) parts.push(`${result.truncated} over the ${maxItems} limit`);
    setNotice(parts.length > 0 ? `Skipped: ${parts.join(' · ')}.` : '');
  }

  function onPick(event: ChangeEvent<HTMLInputElement>): void {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = '';
  }

  function onDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    addFiles(Array.from(event.dataTransfer.files));
  }

  function removeAllIssues(): void {
    const removable = itemsRef.current.filter(
      (item) => item.status === 'failed' || item.status === 'duplicate' || item.status === 'possible-duplicate',
    );
    if (removable.length === 0) return;
    const ids = new Set(removable.map((item) => item.id));
    for (const item of removable) {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
        urlsRef.current.delete(item.previewUrl);
      }
    }
    const remaining = itemsRef.current.filter((item) => !ids.has(item.id));
    commit(remaining);
    setNotice(`Removed ${removable.length} issue item${removable.length === 1 ? '' : 's'}; only processed vouchers remain.`);
    if (remaining.length === 0) setPhase('idle');
  }

  function removeItem(id: string): void {
    const item = itemsRef.current.find((candidate) => candidate.id === id);
    if (item?.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
      urlsRef.current.delete(item.previewUrl);
    }
    commit(itemsRef.current.filter((candidate) => candidate.id !== id));
  }

  function invalidate(): void {
    void queryClient.invalidateQueries({ queryKey: ['draft-count'] });
    void queryClient.invalidateQueries({ queryKey: ['vouchers'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard-vouchers'] });
    void queryClient.invalidateQueries({ queryKey: ['summary'] });
  }

  async function processItem(item: ScanItem, single: boolean): Promise<void> {
    if (pausedRef.current || !navigator.onLine) return;
    if (aiDisabledRef.current) {
      update(item.id, {
        status: 'failed',
        error: { code: 'AI_DISABLED', message: bulkMessage('AI_DISABLED') },
      });
      return;
    }

    update(item.id, { status: 'preparing' });
    let blob = item.blob;
    if (!blob) {
      try {
        const prepared = await prepareImage(item.file);
        URL.revokeObjectURL(prepared.previewUrl);
        blob = prepared.blob;
        update(item.id, { blob });
      } catch {
        update(item.id, {
          status: 'failed',
          error: { message: 'Could not read this image. Use JPEG/PNG or retake it.' },
        });
        return;
      }
    }

    update(item.id, { status: 'extracting' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90_000);
    try {
      const voucher: VoucherDetail = await scanImage(
        blob,
        item.file.name,
        item.idempotencyKey,
        controller.signal,
        { allowPossibleDuplicate: item.allowPossibleDuplicate },
      );
      clearTimeout(timer);
      update(item.id, {
        status: 'succeeded',
        voucher: { id: voucher.id, voucherNo: voucher.voucherNo },
        error: undefined,
      });
      invalidate();
      if (single) {
        navigate('/vouchers/' + voucher.id + '/edit?created=1');
      }
    } catch (err) {
      clearTimeout(timer);
      const error = err as {
        code?: string;
        name?: string;
        message?: string;
        details?: {
          imageId?: string;
          existingVoucherId?: string;
          existingVoucherNo?: string;
          existingVoucherDate?: string;
          existingSupplierName?: string;
          distance?: number;
        };
      };
      const code = error.code;
      const details = error.details;
      const timedOut = error.name === 'AbortError';
      if (code === 'AI_DISABLED') aiDisabledRef.current = true;
      if (code === 'DUPLICATE_IMAGE' || code === 'DUPLICATE_VOUCHER' || code === 'POSSIBLE_DUPLICATE_IMAGE') {
        update(item.id, {
          status: code === 'POSSIBLE_DUPLICATE_IMAGE' ? 'possible-duplicate' : 'duplicate',
          error: {
            code,
            message: bulkMessage(code),
            existingVoucherId: details?.existingVoucherId,
            existingVoucherNo: details?.existingVoucherNo,
            existingVoucherDate: details?.existingVoucherDate,
            existingSupplierName: details?.existingSupplierName,
            distance: details?.distance,
          },
        });
        return;
      }
      update(item.id, {
        status: 'failed',
        error: {
          code,
          message: timedOut ? 'Timed out. Retry this receipt.' : bulkMessage(code, error.message),
          imageId: details?.imageId,
        },
      });
      if (code === 'AI_DISABLED' && single) {
        onManualFallback({
          imageId: details?.imageId,
          blob,
          previewUrl: URL.createObjectURL(blob ?? item.file),
          filename: item.file.name,
        });
      }
    }
  }

  async function runBatch(targets: ScanItem[]): Promise<void> {
    if (!online || busyRef.current || targets.length === 0) return;
    busyRef.current = true;
    pausedRef.current = false;
    aiDisabledRef.current = false;
    setPhase('running');
    const single = itemsRef.current.length === 1;
    try {
      await mapWithConcurrency(targets, BULK_CONCURRENCY, (item) => processItem(item, single));
    } finally {
      busyRef.current = false;
      const remaining = itemsRef.current.filter((item) => item.status === 'queued').length;
      setPhase(pausedRef.current && remaining > 0 ? 'paused' : 'done');
    }
  }

  function scanAnyway(item: ScanItem): void {
    update(item.id, {
      status: 'queued',
      error: undefined,
      allowPossibleDuplicate: true,
      idempotencyKey: idempotencyKey(),
    });
    const target = itemsRef.current.find((candidate) => candidate.id === item.id);
    if (target) void runBatch([target]);
  }

  function retry(item: ScanItem): void {
    update(item.id, { status: 'queued', error: undefined });
    const target = itemsRef.current.find((candidate) => candidate.id === item.id);
    if (target) void runBatch([target]);
  }

  function retryAllFailed(): void {
    const failed = itemsRef.current.filter((item) => item.status === 'failed');
    failed.forEach((item) => update(item.id, { status: 'queued', error: undefined }));
    void runBatch(itemsRef.current.filter((item) => item.status === 'queued'));
  }

  function resume(): void {
    const queued = itemsRef.current.filter((item) => item.status === 'queued');
    void runBatch(queued);
  }

  function manualFallback(item: ScanItem): void {
    onManualFallback({
      imageId: item.error?.imageId,
      blob: item.blob,
      previewUrl: URL.createObjectURL(item.blob ?? item.file),
      filename: item.file.name,
    });
  }

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => {
    if (!online) {
      pausedRef.current = true;
      setPhase((current) => (current === 'running' ? 'paused' : current));
    }
  }, [online]);

  useEffect(() => {
    if (!busy) return;
    const handler = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [busy]);

  useEffect(
    () => () => {
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current.clear();
    },
    [],
  );

  const total = items.length;
  const succeeded = items.filter((item) => item.status === 'succeeded');
  const failed = items.filter((item) => item.status === 'failed');
  const duplicates = items.filter((item) => item.status === 'duplicate');
  const possible = items.filter((item) => item.status === 'possible-duplicate');
  const issues = items.filter((item) => item.status === 'failed' || item.status === 'duplicate' || item.status === 'possible-duplicate');
  const terminal = succeeded.length + failed.length + duplicates.length;
  const queued = items.filter((item) => item.status === 'queued').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      {phase === 'idle' ? (
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={onDrop}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
            paddingTop: 'var(--space-3)',
            borderTop: '1px solid var(--color-border)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <strong>Add receipts</strong>
            <span style={mutedStyle}>
              Download them from WhatsApp, then select one or many here.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button onClick={() => galleryRef.current?.click()} disabled={busy}>
              Choose receipts
            </Button>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '44px',
                padding: 'var(--space-2) var(--space-4)',
                borderRadius: 'var(--radius)',
                border: '1px solid var(--color-border)',
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                fontSize: '1rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Take photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                aria-label="Take photo"
                onChange={onPick}
                disabled={busy}
                style={{ display: 'none' }}
              />
            </label>
          </div>
          <span style={mutedStyle}>
            JPEG, PNG or WebP · max 10 MB each · up to {maxItems} per batch
          </span>
          <input
            ref={galleryRef}
            type="file"
            multiple
            accept={BULK_ACCEPT}
            aria-label="Choose receipts"
            onChange={onPick}
            disabled={busy}
            style={{ display: 'none' }}
          />
          <span style={{ ...mutedStyle, fontSize: '0.8125rem' }}>
            AI reads each photo to fill the voucher.
          </span>
        </div>
      ) : null}

      {notice ? <Banner tone="warning">{notice}</Banner> : null}

      {total > 0 ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
            <strong>
              Receipts ({total} of {maxItems})
            </strong>
            {phase === 'idle' ? (
              <Button variant="secondary" onClick={clearItems} disabled={busy}>
                Clear all
              </Button>
            ) : null}
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {items.map((item) => {
              const canRemove =
                item.status === 'queued' ||
                item.status === 'failed' ||
                item.status === 'duplicate' ||
                item.status === 'possible-duplicate';
              return (
                <li
                  key={item.id}
                  role={item.status === 'failed' ? 'alert' : undefined}
                  style={{ ...cardStyle, display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-start' }}
                >
                  {item.previewUrl ? (
                    <img
                      src={item.previewUrl}
                      alt={`Receipt ${item.file.name}`}
                      loading="lazy"
                      style={{
                        width: 56,
                        height: 72,
                        objectFit: 'cover',
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      style={{ width: 56, height: 72, borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-bg)', flexShrink: 0 }}
                    />
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-2)' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                        <span
                          title={item.file.name}
                          style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >
                          {item.file.name}
                        </span>
                        <span style={mutedStyle}>{formatBytes(item.file.size)}</span>
                      </div>
                      {canRemove ? (
                        <Button
                          variant="secondary"
                          aria-label={`Remove ${item.file.name}`}
                          onClick={() => removeItem(item.id)}
                          disabled={busy}
                          style={{ flexShrink: 0 }}
                        >
                          Remove
                        </Button>
                      ) : null}
                    </div>
                    <span style={{ fontSize: '0.875rem', color: statusColor(item.status) }}>
                      {statusLabel(item)}
                    </span>
                    {item.error && item.status !== 'duplicate' ? (
                      <span style={{ fontSize: '0.8125rem', color: 'var(--color-danger)' }}>
                        {item.error.message}
                      </span>
                    ) : null}
                    {item.status === 'succeeded' ||
                    (item.status === 'duplicate' && item.error?.existingVoucherId) ||
                    item.status === 'possible-duplicate' ||
                    item.status === 'failed' ? (
                      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
                        {item.status === 'succeeded' && item.voucher ? (
                          <Link className="text-link" to={'/vouchers/' + item.voucher.id + '/edit?created=1'}>
                            Review draft
                          </Link>
                        ) : null}
                        {item.status === 'duplicate' && item.error?.existingVoucherId ? (
                          <Link className="text-link" to={'/vouchers/' + item.error.existingVoucherId}>
                            Open voucher
                          </Link>
                        ) : null}
                        {item.status === 'possible-duplicate' && item.error?.existingVoucherId ? (
                          <>
                            <Link className="text-link" to={'/vouchers/' + item.error.existingVoucherId}>
                              Open voucher
                            </Link>
                            <Button
                              variant="secondary"
                              onClick={() => scanAnyway(item)}
                              disabled={!online || busy}
                            >
                              Scan anyway
                            </Button>
                          </>
                        ) : null}
                        {item.status === 'failed' ? (
                          <>
                            <Button variant="secondary" onClick={() => retry(item)} disabled={!online || busy}>
                              Retry
                            </Button>
                            <Button variant="secondary" onClick={() => manualFallback(item)} disabled={busy}>
                              Enter manually with this photo
                            </Button>
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {phase === 'running' || phase === 'paused' || phase === 'done' ? (
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
            <span role="status" aria-live="polite" aria-atomic="true">
              {phase === 'paused'
                ? `No connection — paused. ${queued} left.`
                : `${terminal} of ${total} processed${possible.length > 0 ? ` · ${possible.length} need review` : ''}`}
            </span>
            {phase === 'paused' ? (
              <Button variant="secondary" onClick={resume} disabled={!online}>
                Resume
              </Button>
            ) : null}
          </div>
          <Progress value={terminal} max={total} label="Receipts processed" />
          {phase === 'running' ? (
            <span style={mutedStyle}>Keep this screen open while receipts are processing.</span>
          ) : null}
        </section>
      ) : null}

      {phase === 'done' && total > 0 ? (
        <section style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          <strong>{total} receipt{total === 1 ? '' : 's'} processed</strong>
          <span style={mutedStyle}>
            {succeeded.length} draft{succeeded.length === 1 ? '' : 's'} ready ·{' '}
            {failed.length} need attention · {duplicates.length} already added
            {possible.length > 0 ? ` · ${possible.length} need review` : ''}
          </span>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            {succeeded.length > 0 ? (
              <Button onClick={() => navigate('/vouchers?status=draft')}>
                Review {succeeded.length} draft{succeeded.length === 1 ? '' : 's'}
              </Button>
            ) : null}
            {failed.length > 0 ? (
              <Button variant="secondary" onClick={retryAllFailed} disabled={!online}>
                Retry {failed.length}
              </Button>
            ) : null}
            {issues.length > 0 ? (
              <Button variant="secondary" onClick={removeAllIssues} disabled={busy}>
                Remove all issues ({issues.length})
              </Button>
            ) : null}
            <Button variant="secondary" onClick={clearItems}>
              Scan more
            </Button>
          </div>
        </section>
      ) : null}

      {phase === 'idle' && total > 0 ? (
        <>
          <div aria-hidden="true" style={{ height: 96 }} />
          <div
            style={{
              position: 'fixed',
              left: '50%',
              transform: 'translateX(-50%)',
              bottom: 'calc(84px + env(safe-area-inset-bottom))',
              width: 'calc(100% - 32px)',
              maxWidth: '688px',
              zIndex: 20,
              display: 'flex',
              gap: 'var(--space-2)',
              alignItems: 'center',
              padding: 'var(--space-2)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius)',
              background: 'var(--color-surface)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)',
            }}
          >
            <Button
              onClick={() => void runBatch(itemsRef.current.filter((item) => item.status === 'queued'))}
              disabled={!online || queued === 0}
              loading={false}
              style={{ flex: 1 }}
            >
              Extract {total === 1 ? 'receipt' : `${total} receipts`}
            </Button>
            {!online ? <span style={mutedStyle}>No connection.</span> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusLabel(item: ScanItem): string {
  switch (item.status) {
    case 'queued':
      return 'Waiting';
    case 'preparing':
      return 'Preparing…';
    case 'extracting':
      return 'Extracting with AI…';
    case 'succeeded':
      return item.voucher?.voucherNo ? `Draft ready · Voucher ${item.voucher.voucherNo}` : 'Draft ready';
    case 'failed':
      return 'Needs attention';
    case 'duplicate':
      return item.error?.existingVoucherNo
        ? `Already added · Voucher ${item.error.existingVoucherNo}`
        : 'Already added';
    case 'possible-duplicate':
      return item.error?.existingVoucherNo
        ? `Possible duplicate · Voucher ${item.error.existingVoucherNo}${item.error.existingSupplierName ? ` · ${item.error.existingSupplierName}` : ''}${item.error.existingVoucherDate ? ` · ${formatDisplayDate(item.error.existingVoucherDate)}` : ''}`
        : 'Possible duplicate';
  }
}

function statusColor(status: BulkItemStatus): string {
  if (status === 'succeeded') return 'var(--color-primary)';
  if (status === 'failed') return 'var(--color-danger)';
  if (status === 'duplicate' || status === 'possible-duplicate') return 'var(--color-warning)';
  return 'var(--color-muted)';
}

function bulkMessage(code?: string, fallback?: string): string {
  switch (code) {
    case 'DUPLICATE_IMAGE':
      return 'Already added — this photo is on an existing voucher.';
    case 'DUPLICATE_VOUCHER':
      return 'Already added — same voucher number and date.';
    case 'POSSIBLE_DUPLICATE_IMAGE':
      return 'Looks like an existing receipt. Open the voucher or scan anyway.';
    case 'AI_UNAVAILABLE':
    case 'AI_RATE_LIMITED':
      return 'AI temporarily unavailable. Retry or enter manually.';
    case 'AI_DISABLED':
      return 'AI is disabled. Enter manually.';
    case 'NOT_A_VOUCHER':
      return 'Does not look like a voucher. Enter it manually.';
    case 'INVALID_IMAGE':
      return 'Cannot read this image. Use JPEG/PNG and retry.';
    case 'RATE_LIMITED':
      return 'Too many scans right now. Retry in a moment.';
    case 'UNAUTHORIZED':
      return 'Session expired. Reload and sign in again.';
    default:
      return fallback && fallback !== 'Failed to fetch'
        ? fallback
        : 'Scan failed. Retry or enter manually.';
  }
}
