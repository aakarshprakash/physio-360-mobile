import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Badge, Banner, Button, Card, Divider, InfoRow, Input, Loading, Row, Screen, SectionTitle, T } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { useSession } from '@/lib/auth';
import { instant, label } from '@/lib/format';
import { colors } from '@/lib/theme';
import type { Enquiry, Patient } from '@/lib/types';
import { ENQUIRY_TONES, SOURCE_LABELS, useContact } from '@/lib/enquiries';

/** One lead: contact in one tap, keep notes, and turn them into a patient. */
export default function EnquiryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [note, setNote] = useState('');
  const tz = s.tenant.timezone;

  const { data: e, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['enquiries', 'one', id],
    queryFn: async () => (await api.get<{ data: Enquiry }>(`/enquiries/${id}`)).data,
  });
  const contact = useContact(Number(id));
  const done = () => void queryClient.invalidateQueries({ queryKey: ['enquiries'] });

  const addNote = useMutation({
    mutationFn: () => api.post(`/enquiries/${id}/activities`, { type: 'note', body: note.trim() }),
    onSuccess: () => {
      setNote('');
      done();
    },
    onError: (err) => Alert.alert('Not saved', errorText(err)),
  });
  const move = useMutation({
    mutationFn: (status: string) => api.post(`/enquiries/${id}/status`, { status }),
    onSuccess: done,
    onError: (err) => Alert.alert('Not changed', errorText(err)),
  });
  const convert = useMutation({
    mutationFn: async () => (await api.post<{ patient: Patient }>(`/enquiries/${id}/convert`, {})).patient,
    onSuccess: (p) => {
      done();
      void queryClient.invalidateQueries({ queryKey: ['patients'] });
      router.replace(`/patient/${p.id}`);
    },
    onError: (err) => Alert.alert('Could not convert', errorText(err)),
  });

  if (isLoading || !e) return <Loading />;
  const open = ['new', 'contacted', 'follow_up'].includes(e.status);

  return (
    <Screen refreshing={isRefetching} onRefresh={() => void refetch()}>
      <Stack.Screen options={{ title: 'Enquiry' }} />
      <Card style={{ gap: 12 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T kind="heading">{e.name}</T>
            <T kind="small">{e.phone}</T>
          </View>
          <Badge label={label(e.status)} tone={ENQUIRY_TONES[e.status] ?? 'neutral'} />
        </Row>
        <Row>
          <Button title="Call" icon="call" small style={{ flex: 1 }} onPress={() => contact.mutate({ type: 'call', phone: e.phone })} />
          <Button title="WhatsApp" icon="logo-whatsapp" small variant="secondary" style={{ flex: 1 }} onPress={() => contact.mutate({ type: 'whatsapp', phone: e.phone })} />
        </Row>
      </Card>

      {e.is_overdue && <Banner tone="warning" icon="alarm-outline" body={`Follow-up was due ${instant(e.next_follow_up_at, tz)}.`} />}

      {e.converted_patient ? (
        <Card onPress={() => router.push(`/patient/${e.converted_patient!.id}`)} style={{ gap: 4 }}>
          <T kind="label" style={{ color: colors.success }}>Converted to patient</T>
          <T kind="subheading">{e.converted_patient.full_name} · {e.converted_patient.mrn}</T>
        </Card>
      ) : open && s.can('patients.manage') ? (
        <Button title="Convert to patient" icon="person-add" loading={convert.isPending} onPress={() => convert.mutate()} />
      ) : null}

      <Card style={{ paddingVertical: 6 }}>
        <InfoRow label="Source" value={SOURCE_LABELS[e.source] ?? e.source} />
        <Divider />
        <InfoRow label="Looking for" value={e.interest ?? '—'} />
        <Divider />
        <InfoRow label="Next follow-up" value={e.next_follow_up_at ? instant(e.next_follow_up_at, tz) : '—'} />
        <Divider />
        <InfoRow label="Received" value={instant(e.created_at, tz)} />
        {e.message ? <><Divider /><InfoRow label="Message" value={e.message} /></> : null}
      </Card>

      {e.allowed_transitions.length > 0 && (
        <Row style={{ flexWrap: 'wrap' }}>
          {e.allowed_transitions.map((st) => (
            <Button key={st} small variant={st === 'lost' ? 'outline' : 'secondary'} title={st === 'lost' ? 'Mark lost' : st === 'new' ? 'Reopen' : `Mark ${label(st).toLowerCase()}`}
              loading={move.isPending && move.variables === st} onPress={() => move.mutate(st)} />
          ))}
        </Row>
      )}

      <SectionTitle title="Activity" />
      {open && (
        <Row>
          <View style={{ flex: 1 }}><Input value={note} onChangeText={setNote} placeholder="Add a note" /></View>
          <Button title="Add" small disabled={!note.trim()} loading={addNote.isPending} onPress={() => addNote.mutate()} />
        </Row>
      )}
      <Card style={{ gap: 10 }}>
        {(e.activities ?? []).length === 0 ? <T kind="muted">No activity yet.</T> : (e.activities ?? []).map((a) => (
          <View key={a.id} style={{ gap: 2 }}>
            <T kind="label">{label(a.type)}{a.user ? ` · ${a.user}` : ''}</T>
            {a.body ? <T>{a.body}</T> : null}
            <T kind="small">{instant(a.created_at, tz)}</T>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
