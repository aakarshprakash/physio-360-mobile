import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Badge, Card, Empty, IconButton, Loading, Row, Screen, Segmented, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useSession } from '@/lib/auth';
import { instant, label } from '@/lib/format';
import { ENQUIRY_TONES, SOURCE_LABELS, useContact } from '@/lib/enquiries';
import { colors, shadow } from '@/lib/theme';
import type { Enquiry } from '@/lib/types';

type Filter = 'due' | 'open' | 'all';

/** Leads from calls, walk-ins, the website and WhatsApp, with follow-ups due first. */
export default function EnquiriesScreen() {
  const s = useSession();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('open');

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['enquiries', filter],
    queryFn: async () => api.get<{ data: Enquiry[]; summary: { open: number; due_today: number } }>('/enquiries', { status: filter === 'all' ? undefined : filter, per_page: 50 }),
  });
  const list = data?.data ?? [];
  const summary = data?.summary;

  return (
    <View style={{ flex: 1 }}>
      <Screen refreshing={isRefetching} onRefresh={() => void refetch()}>
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'due', label: 'Due today', count: summary?.due_today }, { value: 'open', label: 'Open', count: summary?.open }, { value: 'all', label: 'All' }]} />
        {isLoading ? <Loading /> : list.length === 0 ? (
          <Card><Empty icon="chatbubbles-outline" title={filter === 'due' ? 'No follow-ups due' : 'No enquiries'} body="Add calls and walk-ins with the + button. Website enquiries arrive here automatically." /></Card>
        ) : (
          list.map((e) => <EnquiryRow key={e.id} e={e} tz={s.tenant.timezone} onPress={() => router.push(`/enquiries/${e.id}`)} />)
        )}
      </Screen>
      <Pressable onPress={() => router.push('/enquiries/new')} accessibilityLabel="New enquiry" accessibilityRole="button"
        style={({ pressed }) => ({ position: 'absolute', right: 20, bottom: 24, width: 58, height: 58, borderRadius: 29, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1, ...shadow, shadowOpacity: 0.25 })}>
        <Ionicons name="add" size={30} color="#fff" />
      </Pressable>
    </View>
  );
}

function EnquiryRow({ e, tz, onPress }: { e: Enquiry; tz: string; onPress: () => void }) {
  const contact = useContact(e.id);
  const open = ['new', 'contacted', 'follow_up'].includes(e.status);
  return (
    // The row and the call buttons are siblings: a button inside a button is invalid on the web build.
    <Card style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Open enquiry from ${e.name}`} style={({ pressed }) => ({ flex: 1, gap: 8, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ gap: 2 }}>
          <T kind="subheading" numberOfLines={1}>{e.name}</T>
          <T kind="small" numberOfLines={1}>{[e.interest, SOURCE_LABELS[e.source] ?? e.source].filter(Boolean).join(' · ')}</T>
        </View>
        <Row gap={6} style={{ flexWrap: 'wrap' }}>
          <Badge label={label(e.status)} tone={ENQUIRY_TONES[e.status] ?? 'neutral'} />
          {e.is_overdue && <Badge label="Follow-up overdue" tone="danger" icon="alarm-outline" />}
          {!e.is_overdue && e.next_follow_up_at && open && <Badge label={`Follow up ${instant(e.next_follow_up_at, tz)}`} tone="warning" icon="alarm-outline" />}
          {e.converted_patient && <Badge label={`Patient ${e.converted_patient.mrn}`} tone="success" icon="person" />}
        </Row>
      </Pressable>
      {open && (
        <Row gap={6}>
          <IconButton icon="call" label={`Call ${e.name}`} tone="primary" size={38} onPress={() => contact.mutate({ type: 'call', phone: e.phone })} />
          <IconButton icon="logo-whatsapp" label={`WhatsApp ${e.name}`} tone="success" size={38} onPress={() => contact.mutate({ type: 'whatsapp', phone: e.phone })} />
        </Row>
      )}
    </Card>
  );
}
