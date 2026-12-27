import { ImagePreview } from '@farmer/ui';
import { formatDisplayDate } from '../../lib/format.js';

function uploadedLabel(value: string): string {
  return `Uploaded ${formatDisplayDate(value.slice(0, 10))}`;
}

export function SourceReceipt({
  url,
  alt,
  voucherNo,
  width,
  height,
  uploadedAt,
}: {
  url: string;
  alt: string;
  voucherNo?: string;
  width?: number | null;
  height?: number | null;
  uploadedAt?: string | null;
}) {
  const meta: string[] = [];
  if (uploadedAt) meta.push(uploadedLabel(uploadedAt));
  if (width && height) meta.push(`${width}×${height}`);

  return (
    <section
      aria-label="Original receipt"
      className="card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-2)',
        padding: 'var(--space-3)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
        <span className="eyebrow">Source receipt</span>
        {voucherNo ? (
          <span className="eyebrow tnum" style={{ letterSpacing: 0 }}>
            #{voucherNo}
          </span>
        ) : null}
      </div>

      <div className="receipt-media">
        <ImagePreview src={url} alt={alt} fluid />
      </div>

      <p className="meta" style={{ margin: 0, lineHeight: 'var(--line-height-normal)' }}>
        Source of truth — compare against extracted values. Hover or tap to enlarge.
      </p>

      {meta.length > 0 ? (
        <span className="meta tnum" style={{ letterSpacing: 0 }}>
          {meta.join(' · ')}
        </span>
      ) : null}
    </section>
  );
}
