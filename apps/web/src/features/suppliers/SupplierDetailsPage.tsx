import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Banner, Button, Field, Skeleton, useToast } from '@farmer/ui';
import { userMessage } from '../../api/errors.js';
import { formatDisplayDate } from '../../lib/format.js';
import { getSupplierInsights, getSupplierProfile, patchSupplierProfile } from './api.js';

export function SupplierDetailsPage(): JSX.Element {
  const { id } = useParams();
  const toast = useToast();
  const queryClient = useQueryClient();
  const insights = useQuery({
    queryKey: ['supplier-insights', id, 'all'],
    queryFn: () => getSupplierInsights(id as string),
    enabled: Boolean(id),
  });
  const profile = useQuery({
    queryKey: ['supplier-profile', id],
    queryFn: () => getSupplierProfile(id as string),
    enabled: Boolean(id),
  });

  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState('');

  useEffect(() => {
    if (!profile.data) return;
    setPhone(profile.data.phone);
    setAddress(profile.data.address);
    setNotes(profile.data.notes);
    setTags(profile.data.tags.join(', '));
  }, [profile.data]);

  const save = useMutation({
    mutationFn: () => patchSupplierProfile(id as string, {
      phone,
      address,
      notes,
      tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    }),
    onSuccess: () => {
      toast.show('Supplier profile saved');
      void queryClient.invalidateQueries({ queryKey: ['supplier-profile', id] });
      void queryClient.invalidateQueries({ queryKey: ['supplier-profiles'] });
    },
  });

  if (insights.isLoading || profile.isLoading) return <Skeleton lines={8} />;
  if (insights.isError || profile.isError) {
    return <Banner tone="error">{userMessage(insights.error ?? profile.error)}</Banner>;
  }
  if (!insights.data) return <></>;

  const data = insights.data;
  const kpis = data.kpis;

  return (
    <section className="page list-measure">
      <div className="intro">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', minWidth: 0 }}>
          <Link to={`/suppliers/${id}`} className="text-link">← Dashboard</Link>
          <h1 className="display" style={{ margin: 0 }}>{data.supplier.name}</h1>
          <span className="meta">Supplier profile and receipt summary</span>
        </div>
        <Link to={`/suppliers/${id}/insights`} className="text-link">Insights</Link>
      </div>

      <form
        className="card"
        style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
        onSubmit={(event) => { event.preventDefault(); save.mutate(); }}
      >
        <h2 className="eyebrow" style={{ margin: 0 }}>Contact details</h2>
        <Field label="Phone" htmlFor="supplier-phone">
          <input id="supplier-phone" className="input" maxLength={64} value={phone} onChange={(event) => setPhone(event.target.value)} />
        </Field>
        <Field label="Address" htmlFor="supplier-address">
          <input id="supplier-address" className="input" maxLength={500} value={address} onChange={(event) => setAddress(event.target.value)} />
        </Field>
        <Field label="Tags" htmlFor="supplier-tags">
          <input id="supplier-tags" className="input" placeholder="grain, priority" value={tags} onChange={(event) => setTags(event.target.value)} />
        </Field>
        <Field label="Notes" htmlFor="supplier-notes">
          <textarea id="supplier-notes" className="input" style={{ minHeight: '96px' }} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </Field>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button type="submit" loading={save.isPending}>Save profile</Button>
        </div>
        {save.isError ? <Banner tone="error">{userMessage(save.error)}</Banner> : null}
      </form>

      <div className="card" style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <h2 className="eyebrow" style={{ margin: 0 }}>Receipt summary</h2>
        <div className="meta">Confirmed {kpis.confirmedCount} · Drafts {kpis.draftCount} · Total {kpis.confirmedCount + kpis.draftCount}</div>
        <div className="meta">First receipt {kpis.firstVoucherDate ? formatDisplayDate(kpis.firstVoucherDate) : '—'} · Last receipt {kpis.lastVoucherDate ? formatDisplayDate(kpis.lastVoucherDate) : '—'}</div>
        <div className="meta">Agents: {data.agents.length > 0 ? data.agents.map((agent) => agent.name).join(', ') : 'None recorded'}</div>
      </div>
    </section>
  );
}
