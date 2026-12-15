import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Banner, Button, Chips, Field, Input, Row, Screen, T } from '@/components/ui';
import { api, ApiError, errorText } from '@/lib/api';
import { useSession } from '@/lib/auth';
import { uploadFile, type PickedFile } from '@/lib/files';
import { chooseSource, pickFile } from '@/lib/pick';
import { colors } from '@/lib/theme';
import type { Patient } from '@/lib/types';

/**
 * Register a patient in under a minute: photo, name, mobile; everything else
 * is optional and tucked away. Pre-filled when converting an enquiry.
 */
export default function NewPatientScreen() {
  const s = useSession();
  const router = useRouter();
  const params = useLocalSearchParams<{ name?: string; phone?: string; book?: string }>();
  const queryClient = useQueryClient();
  const [first, ...rest] = (params.name ?? '').trim().split(/\s+/);
  const [form, setForm] = useState({ first_name: first ?? '', last_name: rest.join(' '), phone: params.phone ?? '', email: '', gender: '', date_of_birth: '', city: '', referred_by: '', medical_history: '' });
  const [branchId, setBranchId] = useState<number>(s.branches[0]?.id ?? 0);
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [more, setMore] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm({ ...form, [k]: v });

  const save = useMutation({
    mutationFn: async (thenBook: boolean) => {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null]));
      const patient = (await api.post<{ data: Patient }>('/patients', { ...body, primary_branch_id: branchId })).data;
      if (photo) {
        // The record is saved either way; a failed photo can be retaken from the profile.
        await uploadFile(`/patients/${patient.id}/photo`, 'photo', photo).catch((e) => Alert.alert('Photo not saved', `${errorText(e)} You can add it from the patient profile.`));
      }
      return { patient, thenBook };
    },
    onSuccess: ({ patient, thenBook }) => {
      void queryClient.invalidateQueries({ queryKey: ['patients'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (thenBook) router.replace({ pathname: '/appointment/new', params: { patientId: String(patient.id), patientName: patient.full_name } });
      else router.replace(`/patient/${patient.id}`);
    },
  });
  const err = (f: string) => (save.error instanceof ApiError ? save.error.field(f) : undefined);
  const takePhoto = () => chooseSource('Patient photo', false, (src) => void pickFile(src, { square: true }).then((p) => p && setPhoto(p)));

  return (
    <Screen>
      {save.error && !(save.error instanceof ApiError && Object.keys(save.error.fields).length) ? <Banner tone="danger" body={errorText(save.error)} /> : null}

      <Pressable onPress={takePhoto} accessibilityRole="button" accessibilityLabel={photo ? 'Change photo' : 'Add photo'} style={{ alignSelf: 'center', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: colors.border }}>
          {photo ? <Image source={{ uri: photo.uri }} style={{ width: 96, height: 96 }} contentFit="cover" /> : <Ionicons name="camera" size={34} color={colors.primary} />}
        </View>
        <T kind="label" style={{ color: colors.primary }}>{photo ? 'Change photo' : 'Add photo'}</T>
      </Pressable>

      <Row>
        <View style={{ flex: 1 }}><Field label="First name" required error={err('first_name')}><Input value={form.first_name} onChangeText={set('first_name')} autoCapitalize="words" autoFocus={!params.name} /></Field></View>
        <View style={{ flex: 1 }}><Field label="Last name"><Input value={form.last_name} onChangeText={set('last_name')} autoCapitalize="words" /></Field></View>
      </Row>
      <Field label="Mobile number" required error={err('phone')}><Input value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="+91 98xxx xxxxx" /></Field>
      <Field label="Gender">
        <Chips value={form.gender || null} onChange={set('gender')} options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'other', label: 'Other' }]} />
      </Field>
      <Field label="Complaint / medical history" hint="What brings them in"><Input value={form.medical_history} onChangeText={set('medical_history')} multiline placeholder="Low back pain for 3 weeks…" /></Field>

      {more ? (
        <>
          <Field label="Email" error={err('email')}><Input value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" /></Field>
          <Field label="Date of birth" hint="YYYY-MM-DD" error={err('date_of_birth')}><Input value={form.date_of_birth} onChangeText={set('date_of_birth')} placeholder="1990-05-21" keyboardType="numbers-and-punctuation" /></Field>
          <Field label="City"><Input value={form.city} onChangeText={set('city')} /></Field>
          <Field label="Referred by"><Input value={form.referred_by} onChangeText={set('referred_by')} placeholder="Doctor, friend, Google…" /></Field>
        </>
      ) : (
        <Pressable onPress={() => setMore(true)} accessibilityRole="button" style={{ paddingVertical: 2 }}>
          <T kind="label" style={{ color: colors.primary }}>+ Email, date of birth, city, referral</T>
        </Pressable>
      )}
      {s.branches.length > 1 && (
        <Field label="Branch">
          <Chips value={branchId} onChange={setBranchId} options={s.branches.map((b) => ({ value: b.id, label: b.name }))} />
        </Field>
      )}

      {s.can('appointments.manage') && (
        <Button title="Register & book appointment" icon="calendar" loading={save.isPending && save.variables === true} onPress={() => save.mutate(true)} />
      )}
      <Button title="Register patient" icon="person-add" variant={s.can('appointments.manage') ? 'outline' : 'primary'} loading={save.isPending && save.variables === false} onPress={() => save.mutate(false)} />
    </Screen>
  );
}
