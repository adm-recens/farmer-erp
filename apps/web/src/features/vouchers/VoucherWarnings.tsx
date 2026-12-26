import { Banner } from '@farmer/ui';

export function VoucherWarnings({
  warnings,
}: {
  warnings: { code: string; message: string; field?: string }[];
}) {
  if (warnings.length === 0) return null;
  return (
    <Banner tone="warning">
      <ul style={{ margin: 0, paddingInlineStart: '1.25rem' }}>
        {warnings.map((warning, index) => (
          <li key={`${warning.code}-${index}`}>{warning.message}</li>
        ))}
      </ul>
    </Banner>
  );
}
