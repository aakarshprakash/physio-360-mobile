import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Banner, Button, Chips, Field, Input, Screen } from '@/components/ui';
import { api, ApiError, errorText } from '@/lib/api';
import { useSession } from '@/lib/auth';
import type { Enquiry } from '@/lib/types';
import { SOURCE_LABELS } from '@/lib/enquiries';

const FOLLOW_UPS = [
  { value: 'today', label: 'Later today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: '3d', label: 'In 3 days' },
  { value: 'none', label: 'No reminder' },
] as const;
type FollowUp = (typeof FOLLOW_UPS)[number]['value'];

function followUpAt(choice: FollowUp): string | null {
  const d = new Date();
  if (choice === 'none') return null;
  if (choice === 'today') d.setHours(d.getHours() + 3);
  else {
    d.setDate(d.getDate() + (choice === 'tomorrow' ? 1 : 3));
    d.setHours(10, 0, 0, 0);
  }
  return d.toISOString();
}

/** Capture a call or walk-in in a few taps. */
export default function NewEnquiryScreen() {
  const s = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: '', phone: '', interest: '', message: '' });
  const [source, setSource] = useState('phone');
  const [followUp, setFollowUp] = useState<FollowUp>('tomorrow');
  const [branchId, setBranchId] = useState<number>(s.branches[0]?.id ?? 0);
  const set = (k: keyof typeof form) => (v: string) => setForm({ ...form, [k]: v });

  const save = useMutation({
    mutationFn: async () =>
      (await api.post<{ data: Enquiry }>('/enquiries', {
        ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null])),
        source,
        branch_id: branchId,
        next_follow_up_at: followUpAt(followUp),
      })).data,
    onSuccess: (e) => {
      void queryClient.invalidateQueries({ queryKey: ['enquiries'] });
      router.replace(`/enquiries/${e.id}`);
    },
  });
  const err = (f: string) => (save.error instanceof ApiError ? save.error.field(f) : undefined);

  return (
    <Screen>
      {save.error && !(save.error instanceof ApiError && Object.keys(save.error.fields).length) ? <Banner tone="danger" body={errorText(save.error)} /> : null}
      <Field label="Name" required error={err('name')}><Input value={form.name} onChangeText={set('name')} autoCapitalize="words" autoFocus /></Field>
      <Field label="Mobile number" required error={err('phone')}><Input value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="+91 98xxx xxxxx" /></Field>
      <Field label="How did they reach you?">
        <Chips value={source} onChange={setSource} options={Object.entries(SOURCE_LABELS).map(([value, label]) => ({ value, label }))} />
      </Field>
      <Field label="Looking for" hint="Condition or service"><Input value={form.interest} onChangeText={set('interest')} placeholder="Knee pain, post-surgery rehab…" /></Field>
      <Field label="Notes"><Input value={form.message} onChangeText={set('message')} multiline /></Field>
      <Field label="Remind me to follow up">
        <Chips value={followUp} onChange={setFollowUp} options={FOLLOW_UPS.map((f) => ({ value: f.value, label: f.label }))} />
      </Field>
      {s.branches.length > 1 && (
        <Field label="Branch"><Chips value={branchId} onChange={setBranchId} options={s.branches.map((b) => ({ value: b.id, label: b.name }))} /></Field>
      )}
      <Button title="Save enquiry" icon="checkmark" loading={save.isPending} onPress={() => save.mutate()} />
    </Screen>
  );
}
