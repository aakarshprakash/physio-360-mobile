import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';
import { AppointmentCard } from '@/components/AppointmentCard';
import { Avatar, Badge, Banner, Button, Card, Chips, Divider, Empty, IconButton, InfoRow, ListItem, Loading, Row, Screen, Segmented, T } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { useSession } from '@/lib/auth';
import { openRemoteFile, uploadFile } from '@/lib/files';
import { addDays, dateLabel, instant, label, money, todayIn } from '@/lib/format';
import { chooseSource, pickFile } from '@/lib/pick';
import { colors } from '@/lib/theme';
import type { Appointment, Assessment, ClinicalNote as Note, DocumentFile, Invoice, Journey, Patient, TreatmentPlan } from '@/lib/types';

type Tab = 'overview' | 'care' | 'visits' | 'notes' | 'files' | 'billing';

const CATEGORIES = [
  { value: 'report', label: 'Report' },
  { value: 'imaging', label: 'X-ray / MRI' },
  { value: 'referral', label: 'Referral' },
  { value: 'prescription', label: 'Prescription' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'other', label: 'Other / photo' },
];


export default function PatientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('overview');
  const [category, setCategory] = useState('report');
  const tz = s.tenant.timezone;

  const patient = useQuery({ queryKey: ['patient', id], queryFn: async () => (await api.get<{ data: Patient }>(`/patients/${id}`)).data });
  const visits = useQuery({
    queryKey: ['patient', id, 'visits'],
    queryFn: async () => (await api.get<{ data: Appointment[] }>('/appointments', { patient_id: id, from: addDays(todayIn(tz), -365), to: addDays(todayIn(tz), 120) })).data,
    enabled: tab === 'visits' || tab === 'overview',
  });
  const journey = useQuery({ queryKey: ['patient', id, 'journey'], queryFn: async () => (await api.get<{ data: Journey }>(`/patients/${id}/journey`)).data });
  const plans = useQuery({ queryKey: ['patient', id, 'plans'], queryFn: async () => (await api.get<{ data: TreatmentPlan[] }>(`/patients/${id}/treatment-plans`)).data, enabled: tab === 'care' && s.can('clinical.view') });
  const assessments = useQuery({ queryKey: ['patient', id, 'assessments'], queryFn: async () => (await api.get<{ data: Assessment[] }>(`/patients/${id}/assessments`)).data, enabled: tab === 'care' && s.can('clinical.view') });
  const notes = useQuery({ queryKey: ['patient', id, 'notes'], queryFn: async () => (await api.get<{ data: Note[] }>(`/patients/${id}/notes`)).data, enabled: tab === 'notes' && s.can('clinical.view') });
  const docs = useQuery({ queryKey: ['patient', id, 'documents'], queryFn: async () => (await api.get<{ data: DocumentFile[] }>(`/patients/${id}/documents`)).data, enabled: tab === 'files' && s.can('clinical.view') });
  const invoices = useQuery({ queryKey: ['patient', id, 'invoices'], queryFn: async () => (await api.get<{ data: Invoice[] }>('/invoices', { patient_id: id, per_page: 50 })).data, enabled: tab === 'billing' && s.can('billing.view') });

  const photo = useMutation({
    mutationFn: async (source: 'camera' | 'library') => {
      const picked = await pickFile(source, { square: true });
      if (!picked) return null;
      return uploadFile(`/patients/${id}/photo`, 'photo', picked);
    },
    onSuccess: (r) => r && void queryClient.invalidateQueries({ queryKey: ['patient', id] }),
    onError: (e) => Alert.alert('Photo not saved', errorText(e)),
  });

  const attach = useMutation({
    mutationFn: async (source: 'camera' | 'library' | 'files') => {
      const picked = await pickFile(source);
      if (!picked) return null;
      return uploadFile(`/patients/${id}/documents`, 'file', picked, { category });
    },
    onSuccess: (r) => {
      if (!r) return;
      void queryClient.invalidateQueries({ queryKey: ['patient', id, 'documents'] });
      Alert.alert('Attached', 'The file was added to the patient record.');
    },
    onError: (e) => Alert.alert('Upload failed', errorText(e)),
  });

  if (patient.isLoading || !patient.data) return <Loading />;
  const p = patient.data;
  const phone = (p.phone ?? '').replace(/[^\d+]/g, '');
  const upcoming = (visits.data ?? []).filter((a) => a.local_start >= todayIn(tz) && !['cancelled', 'no_show', 'completed'].includes(a.status));

  const tabs: { value: Tab; label: string }[] = [
    { value: 'overview', label: 'Overview' },
    ...(s.can('clinical.view') ? [{ value: 'care' as Tab, label: 'Care' }, { value: 'notes' as Tab, label: 'Sessions' }] : []),
    { value: 'visits', label: 'Visits' },
    ...(s.can('clinical.view') ? [{ value: 'files' as Tab, label: 'Files' }] : []),
    ...(s.can('billing.view') ? [{ value: 'billing' as Tab, label: 'Billing' }] : []),
  ];

  return (
    <Screen refreshing={patient.isRefetching} onRefresh={() => void queryClient.invalidateQueries({ queryKey: ['patient', id] })}>
      <Stack.Screen options={{ title: 'Patient' }} />
      <Card style={{ gap: 14 }}>
        <Row gap={14}>
          <Pressable onPress={() => s.can('patients.manage') && chooseSource('Patient photo', false, (src) => photo.mutate(src as 'camera' | 'library'))} accessibilityLabel="Change patient photo" accessibilityRole="button">
            <Avatar name={p.full_name} uri={p.photo_url} size={72} />
            {s.can('patients.manage') && (
              <View style={{ position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={photo.isPending ? 'hourglass-outline' : 'camera'} size={13} color="#fff" />
              </View>
            )}
          </Pressable>
          <View style={{ flex: 1, gap: 4 }}>
            <T kind="heading">{p.full_name}</T>
            <T kind="small">{[p.mrn, p.age ? `${p.age} yrs` : null, label(p.gender)].filter(Boolean).join(' · ')}</T>
            <Badge label={label(p.status ?? 'active')} tone={(p.status ?? 'active') === 'active' ? 'success' : 'neutral'} />
          </View>
        </Row>
        <Row>
          {phone ? <IconButton icon="call" label="Call patient" tone="primary" onPress={() => void Linking.openURL(`tel:${phone}`)} /> : null}
          {phone ? <IconButton icon="logo-whatsapp" label="WhatsApp patient" tone="success" onPress={() => void Linking.openURL(`https://wa.me/${phone.replace(/\D/g, '')}`)} /> : null}
          {p.email ? <IconButton icon="mail" label="Email patient" tone="info" onPress={() => void Linking.openURL(`mailto:${p.email}`)} /> : null}
          <View style={{ flex: 1 }} />
          {s.can('appointments.manage') && <Button title="Book" icon="calendar" small onPress={() => router.push({ pathname: '/appointment/new', params: { patientId: String(p.id), patientName: p.full_name } })} />}
        </Row>
      </Card>

      <Segmented value={tab} onChange={setTab} options={tabs} />

      {tab === 'overview' && (
        <>
          {journey.data && <JourneyStrip j={journey.data} onTab={setTab} />}
          {p.allergies ? <Banner tone="danger" title="Allergies" body={p.allergies} icon="warning" /> : null}
          <Card style={{ paddingVertical: 6 }}>
            <InfoRow label="Phone" value={p.phone ?? '—'} />
            <Divider />
            <InfoRow label="Date of birth" value={dateLabel(p.date_of_birth)} />
            <Divider />
            <InfoRow label="Address" value={[p.address, p.city].filter(Boolean).join(', ') || '—'} />
            <Divider />
            <InfoRow label="Occupation" value={p.occupation ?? '—'} />
            <Divider />
            <InfoRow label="Physiotherapist" value={p.primary_practitioner?.name ?? '—'} />
            <Divider />
            <InfoRow label="Referred by" value={p.referred_by ?? '—'} />
            <Divider />
            <InfoRow label="Emergency contact" value={p.emergency_contact_name ? `${p.emergency_contact_name} · ${p.emergency_contact_phone ?? ''}` : '—'} />
          </Card>
          {p.medical_history ? <Card style={{ gap: 6 }}><T kind="caption">Medical history</T><T>{p.medical_history}</T></Card> : null}
          <T kind="caption">Upcoming</T>
          {upcoming.length === 0 ? <T kind="muted">No upcoming appointments.</T> : upcoming.slice(0, 3).map((a) => <AppointmentCard key={a.id} a={a} onPress={() => router.push(`/appointment/${a.id}`)} />)}
        </>
      )}

      {tab === 'care' && (
        <CareTab plans={plans.data} assessments={assessments.data} loading={plans.isLoading || assessments.isLoading} tz={tz} onSession={() => setTab('notes')} />
      )}

      {tab === 'visits' && (visits.isLoading ? <Loading /> : (visits.data ?? []).length === 0 ? <Card><Empty icon="calendar-outline" title="No visits yet" /></Card> : (
        [...(visits.data ?? [])].reverse().map((a) => (
          <View key={a.id} style={{ gap: 4 }}>
            <T kind="small">{dateLabel(a.local_start)}</T>
            <AppointmentCard a={a} onPress={() => router.push(`/appointment/${a.id}`)} />
          </View>
        ))
      ))}

      {tab === 'notes' && (
        <>
          {s.can('clinical.write') && <Button title="Start session" icon="play" onPress={() => router.push({ pathname: '/patient/note', params: { patientId: String(p.id), patientName: p.full_name, ...(journey.data?.appointments.in_clinic ? { appointmentId: String(journey.data.appointments.in_clinic.id) } : {}) } })} />}
          {notes.isLoading ? <Loading /> : (notes.data ?? []).length === 0 ? <Card><Empty icon="document-text-outline" title="No notes yet" /></Card> : (notes.data ?? []).map((n) => (
            <Card key={n.id} style={{ gap: 8 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  {n.session_number ? <T kind="label" style={{ color: colors.primary }}>Session {n.session_number}{n.treatment_plan?.planned_sessions ? ` of ${n.treatment_plan.planned_sessions}` : ''}</T> : null}
                  <T kind="small">{instant(n.created_at, tz)} · {n.author?.name}</T>
                </View>
                <Row gap={6}>
                  {n.pain_score != null && <Badge label={`Pain ${n.pain_score}/10`} tone={n.pain_score >= 7 ? 'danger' : n.pain_score >= 4 ? 'warning' : 'success'} />}
                  <Badge label={n.status === 'signed' ? 'Signed' : 'Draft'} tone={n.status === 'signed' ? 'primary' : 'neutral'} />
                </Row>
              </Row>
              {n.treatments?.length ? <Row gap={6} style={{ flexWrap: 'wrap' }}>{n.treatments.map((x) => <Badge key={x} label={x} tone="primary" />)}</Row> : null}
              {(['subjective', 'objective', 'assessment', 'plan'] as const).map((k) => n[k] ? (
                <View key={k}><T kind="caption">{k[0]!.toUpperCase()}</T><T>{n[k]}</T></View>
              ) : null)}
            </Card>
          ))}
        </>
      )}

      {tab === 'files' && (
        <>
          {s.can('patients.manage') && (
            <Card style={{ gap: 12 }}>
              <T kind="subheading">Attach to record</T>
              <Chips value={category} options={CATEGORIES} onChange={setCategory} />
              <Row>
                <Button title="Camera" icon="camera-outline" small variant="secondary" loading={attach.isPending} onPress={() => attach.mutate('camera')} style={{ flex: 1 }} />
                <Button title="Gallery" icon="images-outline" small variant="secondary" onPress={() => attach.mutate('library')} style={{ flex: 1 }} />
                <Button title="File" icon="document-attach-outline" small variant="secondary" onPress={() => attach.mutate('files')} style={{ flex: 1 }} />
              </Row>
            </Card>
          )}
          {docs.isLoading ? <Loading /> : (docs.data ?? []).length === 0 ? <Card><Empty icon="folder-open-outline" title="No files yet" body="Reports, scans and photos appear here." /></Card> : (
            <Card style={{ paddingVertical: 2 }}>
              {(docs.data ?? []).map((d, i) => (
                <View key={d.id}>
                  {i > 0 && <Divider />}
                  <ListItem
                    title={d.original_name}
                    subtitle={`${CATEGORIES.find((c) => c.value === d.category)?.label ?? d.category} · ${(d.size / 1024).toFixed(0)} KB · ${instant(d.created_at, tz)}`}
                    left={<Ionicons name={d.mime.startsWith('image/') ? 'image-outline' : 'document-outline'} size={26} color={colors.primary} />}
                    onPress={() => void openRemoteFile(`/documents/${d.id}/download`, d.original_name, d.mime).catch((e) => Alert.alert('Could not open file', errorText(e)))}
                  />
                </View>
              ))}
            </Card>
          )}
        </>
      )}

      {tab === 'billing' && (invoices.isLoading ? <Loading /> : (invoices.data ?? []).length === 0 ? <Card><Empty icon="receipt-outline" title="No invoices" /></Card> : (
        <Card style={{ paddingVertical: 2 }}>
          {(invoices.data ?? []).map((inv, i) => (
            <View key={inv.id}>
              {i > 0 && <Divider />}
              <ListItem
                title={`${inv.number ?? 'Draft'} · ${money(inv.total_minor, s.tenant.currency)}`}
                subtitle={`${dateLabel(inv.issue_date)}${inv.balance_minor > 0 ? ` · Due ${money(inv.balance_minor, s.tenant.currency)}` : ''}`}
                right={<Badge label={label(inv.payment_status ?? inv.status)} tone={inv.payment_status === 'paid' ? 'success' : inv.status === 'draft' ? 'neutral' : 'warning'} />}
                onPress={() => router.push(`/billing/${inv.id}`)}
              />
            </View>
          ))}
        </Card>
      ))}
    </Screen>
  );
}

const STEP_LABELS = ['Booked', 'Assessed', 'Plan', 'Sessions', 'Re-assessed'] as const;

/** Where the patient is in their care, at a glance. */
function JourneyStrip({ j, onTab }: { j: Journey; onTab: (t: Tab) => void }) {
  const c = j.clinical;
  const plan = c?.plan;
  const done = [j.appointments.total > 0, !!c?.assessments, !!plan, (plan?.sessions_done ?? 0) > 0 || !!c?.discharged, (c?.assessments ?? 0) >= 2];
  return (
    <Card style={{ gap: 12 }} onPress={c ? () => onTab('care') : undefined}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T kind="subheading">Care journey</T>
        {c?.discharged ? <Badge label="Discharged" tone="success" /> : null}
      </Row>
      {c && (
        <Row gap={4}>
          {STEP_LABELS.map((l, i) => (
            <View key={l} style={{ flex: 1, gap: 4, alignItems: 'center' }}>
              <View style={{ height: 6, alignSelf: 'stretch', borderRadius: 3, backgroundColor: done[i] ? colors.primary : colors.border }} />
              <T kind="small" style={{ fontSize: 10, color: done[i] ? colors.primary : colors.subtle }}>{l}</T>
            </View>
          ))}
        </Row>
      )}
      {plan ? (
        <View style={{ gap: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T kind="label" numberOfLines={1} style={{ flex: 1 }}>{plan.title}</T>
            <T kind="label" style={{ color: colors.primary }}>{plan.sessions_done} of {plan.planned_sessions} sessions</T>
          </Row>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' }}>
            <View style={{ height: 8, width: `${Math.min(100, (plan.sessions_done / Math.max(1, plan.planned_sessions)) * 100)}%`, backgroundColor: colors.primary }} />
          </View>
        </View>
      ) : c ? <T kind="small">{c.assessments ? 'No treatment plan yet. Create one on the web portal.' : 'Not assessed yet.'}</T> : null}
      {c && c.pain.first !== null && c.pain.latest !== null && (
        <T kind="small">Pain {c.pain.first} → {c.pain.latest} <T kind="small" style={{ color: c.pain.latest < c.pain.first ? colors.success : c.pain.latest > c.pain.first ? colors.danger : colors.muted, fontWeight: '600' }}>{c.pain.latest < c.pain.first ? `(${c.pain.first - c.pain.latest} better)` : c.pain.latest > c.pain.first ? '(worse)' : '(same)'}</T></T>
      )}
      {j.billing && j.billing.balance_minor > 0 ? <Badge label="Payment due" tone="warning" icon="wallet-outline" /> : null}
    </Card>
  );
}

function CareTab({ plans, assessments, loading, tz, onSession }: { plans?: TreatmentPlan[]; assessments?: Assessment[]; loading: boolean; tz: string; onSession: () => void }) {
  if (loading) return <Loading />;
  const first = assessments?.[assessments.length - 1];
  const latest = assessments && assessments.length > 1 ? assessments[0] : undefined;
  return (
    <>
      <T kind="caption">Treatment plans</T>
      {!plans?.length ? <Card><Empty icon="clipboard-outline" title="No treatment plan" body="Create plans on the web portal; sessions recorded here count towards them." /></Card> : plans.map((pl) => (
        <Card key={pl.id} style={{ gap: 8 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T kind="subheading" numberOfLines={1} style={{ flex: 1 }}>{pl.title}</T>
            <Badge label={label(pl.status)} tone={pl.status === 'active' ? 'success' : 'neutral'} />
          </Row>
          <T kind="small">{pl.practitioner?.name} · from {dateLabel(pl.start_date)} · {pl.frequency_per_week}×/week</T>
          <Row style={{ justifyContent: 'space-between' }}>
            <T kind="label">{pl.sessions_done ?? 0} of {pl.planned_sessions} sessions</T>
            <T kind="small">{Math.min(100, Math.round(((pl.sessions_done ?? 0) / Math.max(1, pl.planned_sessions)) * 100))}%</T>
          </Row>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' }}>
            <View style={{ height: 8, width: `${Math.min(100, ((pl.sessions_done ?? 0) / Math.max(1, pl.planned_sessions)) * 100)}%`, backgroundColor: colors.primary }} />
          </View>
          {pl.goals ? <T kind="small">Goals: {pl.goals}</T> : null}
          {pl.outcome ? <T kind="small">Outcome: {pl.outcome}</T> : null}
          {pl.status === 'active' && <Button title="Record session" icon="play" small variant="secondary" onPress={onSession} />}
        </Card>
      ))}

      <T kind="caption">Assessments</T>
      {first && latest && (
        <Card style={{ gap: 6 }}>
          <T kind="subheading">Progress</T>
          <Row style={{ justifyContent: 'space-around' }}>
            <View style={{ alignItems: 'center' }}><T kind="small">First · {dateLabel(first.assessed_at.slice(0, 10))}</T><T kind="title">{first.pain_score ?? '–'}</T></View>
            <Ionicons name="arrow-forward" size={22} color={colors.subtle} />
            <View style={{ alignItems: 'center' }}><T kind="small">Latest · {dateLabel(latest.assessed_at.slice(0, 10))}</T><T kind="title" style={{ color: (latest.pain_score ?? 0) < (first.pain_score ?? 0) ? colors.success : colors.ink }}>{latest.pain_score ?? '–'}</T></View>
          </Row>
          <T kind="small" style={{ textAlign: 'center' }}>Pain score (0–10)</T>
        </Card>
      )}
      {!assessments?.length ? <Card><Empty icon="clipboard-outline" title="Not assessed yet" /></Card> : (
        <Card style={{ paddingVertical: 2 }}>
          {assessments.map((a, i) => (
            <View key={a.id}>
              {i > 0 && <Divider />}
              <ListItem title={a.chief_complaint} subtitle={`${instant(a.assessed_at, tz)} · ${a.practitioner?.name ?? ''}${a.diagnosis ? ` · ${a.diagnosis}` : ''}`} right={a.pain_score != null ? <Badge label={`Pain ${a.pain_score}`} tone={a.pain_score >= 7 ? 'danger' : a.pain_score >= 4 ? 'warning' : 'success'} /> : undefined} />
            </View>
          ))}
        </Card>
      )}
    </>
  );
}
