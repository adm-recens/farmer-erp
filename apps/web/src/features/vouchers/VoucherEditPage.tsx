import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { Banner, Button, Skeleton } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import type { VoucherUpdateInput } from '../../api/types.js';
import { useOnline } from '../../hooks/useOnline.js';
import { ConfidencePanel } from './ConfidencePanel.js';
import { VoucherForm } from './VoucherForm.js';
import { confirmVoucher, getSettings, getVoucher, updateVoucher } from './api.js';

export function VoucherEditPage(): JSX.Element {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const online = useOnline();
  const [pending, setPending] = useState(false);

  const detail = useQuery({
    queryKey: ['voucher', id],
    queryFn: () => getVoucher(id as string),
    enabled: Boolean(id),
  });
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });

  async function handleSubmit(payload: VoucherUpdateInput, mode: 'draft' | 'confirm') {
    setPending(true);
    try {
      await updateVoucher(id as string, payload);
      if (mode === 'confirm') await confirmVoucher(id as string);
      await queryClient.invalidateQueries({ queryKey: ['voucher', id] });
      void queryClient.invalidateQueries({ queryKey: ['vouchers'] });
      void queryClient.invalidateQueries({ queryKey: ['summary'] });
      navigate('/vouchers/' + id);
    } finally {
      setPending(false);
    }
  }

  if (detail.isLoading) {
    return (
      <div role="status" aria-live="polite">
        <Skeleton lines={4} />
      </div>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <Banner tone="error">Could not load voucher. {userMessage(detail.error)}</Banner>
        <Button variant="secondary" onClick={() => detail.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const data = detail.data;

  return (
    <div
      className="page reveal"
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
    >
      <ConfidencePanel confidence={data.confidence ?? null} source={data.source} />
      <VoucherForm
        initial={data}
        online={online}
        submitting={pending}
        tolerancePaise={settings.data?.roundingTolerancePaise}
        imageUrl={data.image?.url}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
