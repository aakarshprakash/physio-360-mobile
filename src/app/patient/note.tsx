import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Banner, Button, Card, Field, Input, Row, Screen, T } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { colors, radius } from '@/lib/theme';
import type { TreatmentPlan } from '@/lib/types';

const painTone = (n: number) => (n >= 7 ? colors.danger : n >= 4 ? colors.warning : colors.success);

/**
 * The treatment-room session: tap the treatments given, slide the pain score,
 * a line or two of notes, then Complete Session (signs the note and closes the visit).
 */
export default function SessionScreen() {
  const { patientId, appointmentId, patientName } = useLocalSearchParams<{ patientId: string; appointmentId?: string; patientName?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [treatments, setTreatments] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [pain, setPain] = useState<number | null>(null);
  const [form, setForm] = useState({ subjective: '', objective: '', assessment: '', plan: '' });
  const [soap, setSoap] = useState(false);

  const options = useQuery({
    queryKey: ['treatment-options'],
    queryFn: async () => (await api.get<{ data: string[] }>('/treatment-options')).data,
    staleTime: 5 * 60_000,
  });
  const plans = useQuery({
    queryKey: ['patient', patientId, 'plans'],
    queryFn: async () => (await api.get<{ data: TreatmentPlan[] }>(`/patients/${patientId}/treatment-plans`)).data,
  });
  const plan = plans.data?.find((p) => p.status === 'active');
  const sessionNo = plan ? (plan.sessions_done ?? 0) + 1 : null;

  const save = useMutation({
    mutationFn: (complete: boolean) =>
      api.post(`/patients/${patientId}/notes`, {
        ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null])),
        pain_score: pain,
        treatments,
        appointment_id: appointmentId ? Number(appointmentId) : null,
        complete_appointment: complete && !!appointmentId,
        sign: complete,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patient', patientId] });
      void queryClient.invalidateQueries({ queryKey: ['appointments'] });
      void queryClient.invalidateQueries({ queryKey: ['appointment'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['treatment-options'] });
      router.back();
    },
  });

  const toggle = (name: string) => setTreatments((list) => (list.includes(name) ? list.filter((x) => x !== name) : [...list, name]));
  const addCustom = () => {
    const name = custom.trim();
    if (name && !treatments.includes(name)) setTreatments([...treatments, name]);
    setCustom('');
  };
  const chips = [...new Set([...(options.data ?? []).slice(0, 12), ...treatments])];
  const set = (k: keyof typeof form) => (v: string) => setForm({ ...form, [k]: v });
  const empty = !treatments.length && pain === null && !Object.values(form).some((v) => v.trim());

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Session' }} />
      {save.error ? <Banner tone="danger" body={errorText(save.error)} /> : null}

      <Card style={{ gap: 6 }}>
        <T kind="heading">{patientName ?? 'Session'}</T>
        {plan ? (
          <>
            <T kind="small">{plan.title}</T>
            <Row style={{ justifyContent: 'space-between' }}>
              <T kind="label" style={{ color: colors.primary }}>Session {sessionNo} of {plan.planned_sessions}</T>
              <T kind="small">{Math.min(100, Math.round(((plan.sessions_done ?? 0) / Math.max(1, plan.planned_sessions)) * 100))}% done</T>
            </Row>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' }}>
              <View style={{ height: 6, width: `${Math.min(100, ((plan.sessions_done ?? 0) / Math.max(1, plan.planned_sessions)) * 100)}%`, backgroundColor: colors.primary }} />
            </View>
          </>
        ) : (
          <T kind="small">No active treatment plan. The session is saved to the patient record.</T>
        )}
      </Card>

      <View style={{ gap: 8 }}>
        <T kind="label">Treatments performed</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {chips.map((name) => {
            const on = treatments.includes(name);
            return (
              <Pressable key={name} onPress={() => toggle(name)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : colors.surface }}>
                {on && <Ionicons name="checkmark" size={15} color="#fff" />}
                <Text style={{ fontWeight: '500', color: on ? '#fff' : colors.text }}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
        <Row>
          <View style={{ flex: 1 }}>
            <Input value={custom} onChangeText={setCustom} placeholder="Other treatment" onSubmitEditing={addCustom} returnKeyType="done" maxLength={64} />
          </View>
          <Button title="Add" small variant="secondary" disabled={!custom.trim()} onPress={addCustom} />
        </Row>
      </View>

      <View style={{ gap: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T kind="label">Pain level (0–10)</T>
          <T kind="heading" style={{ color: pain === null ? colors.subtle : painTone(pain) }}>{pain ?? '–'}<T kind="small">/10</T></T>
        </Row>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: 11 }, (_, n) => {
            const on = pain !== null && n <= pain;
            return (
              <Pressable key={n} onPress={() => setPain(pain === n ? null : n)} accessibilityRole="adjustable" accessibilityLabel={`Pain ${n}`} accessibilityState={{ selected: pain === n }}
                style={{ flex: 1, height: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? painTone(pain!) : colors.surface, borderWidth: 1, borderColor: on ? painTone(pain!) : colors.border }}>
                <Text style={{ fontSize: 13, fontWeight: '500', color: on ? '#fff' : colors.muted }}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
        <Row style={{ justifyContent: 'space-between' }}>
          <T kind="small">No pain</T>
          <T kind="small">Worst pain</T>
        </Row>
      </View>

      <Field label="Patient feedback" hint="How they feel since the last session">
        <Input value={form.subjective} onChangeText={set('subjective')} multiline placeholder="Less pain on stairs, stiff in the morning…" />
      </Field>
      <Field label="Session notes" hint="Observations and next steps">
        <Input value={form.plan} onChangeText={set('plan')} multiline placeholder="Good tolerance. Progress to step-ups next session." />
      </Field>
      {soap ? (
        <>
          <Field label="Objective" hint="ROM, strength, findings"><Input value={form.objective} onChangeText={set('objective')} multiline /></Field>
          <Field label="Assessment"><Input value={form.assessment} onChangeText={set('assessment')} multiline /></Field>
        </>
      ) : (
        <Pressable onPress={() => setSoap(true)} accessibilityRole="button" style={{ paddingVertical: 4 }}>
          <T kind="label" style={{ color: colors.primary }}>+ Add objective and assessment (full SOAP)</T>
        </Pressable>
      )}

      <Button title={appointmentId ? 'Complete session' : 'Save & sign'} icon="checkmark-circle" disabled={empty} loading={save.isPending && save.variables === true} onPress={() => save.mutate(true)} />
      <Button title="Save as draft" variant="outline" disabled={empty} loading={save.isPending && save.variables === false} onPress={() => save.mutate(false)} />
      <T kind="small" style={{ textAlign: 'center' }}>
        {appointmentId ? 'Completing signs the note and marks the visit done. ' : ''}Signed notes are locked; corrections go in as addenda.
      </T>
    </Screen>
  );
}
