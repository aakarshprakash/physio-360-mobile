import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AppointmentCard } from '@/components/AppointmentCard';
import { DateStrip } from '@/components/DateStrip';
import { Card, Empty, IconButton, Loading, Row, Screen, Segmented, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useSession } from '@/lib/auth';
import { addDays, dayLabel, dayNumber, todayIn, weekdayShort } from '@/lib/format';
import { colors, radius, shadow } from '@/lib/theme';
import type { Appointment } from '@/lib/types';

type View3 = 'day' | 'week' | 'month';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Monday of the week containing the date (YYYY-MM-DD). */
function weekStart(date: string): string {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((d + 6) % 7));
}
const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
function monthEnd(date: string): string {
  const [y, m] = date.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

export default function ScheduleScreen() {
  const s = useSession();
  const router = useRouter();
  const today = todayIn(s.tenant.timezone);
  const [view, setView] = useState<View3>('day');
  const [date, setDate] = useState(today);
  const [scope, setScope] = useState<'mine' | 'all'>(s.user.is_practitioner && !s.can('staff.manage') ? 'mine' : 'all');

  const from = view === 'day' ? date : view === 'week' ? weekStart(date) : monthStart(date);
  const to = view === 'day' ? date : view === 'week' ? addDays(weekStart(date), 6) : monthEnd(date);

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['appointments', from, to, scope],
    queryFn: async () => (await api.get<{ data: Appointment[] }>('/appointments', { from, to, ...(scope === 'mine' ? { 'practitioner_ids[]': s.user.id } : {}) })).data,
  });

  const list = data ?? [];
  const active = list.filter((a) => a.status !== 'cancelled');
  const done = list.filter((a) => a.status === 'completed').length;
  const byDay = new Map<string, Appointment[]>();
  for (const a of active) {
    const d = a.local_start.slice(0, 10);
    byDay.set(d, [...(byDay.get(d) ?? []), a]);
  }
  const openDay = (d: string) => {
    setDate(d);
    setView('day');
  };
  const shift = (n: number) => setDate(view === 'week' ? addDays(date, 7 * n) : (() => {
    const [y, m] = date.split('-').map(Number) as [number, number];
    return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
  })());

  const title = view === 'day' ? (date === today ? 'Today' : dayLabel(date)) : view === 'week' ? `${dayLabel(from)} – ${dayLabel(to)}` : `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

  return (
    <View style={{ flex: 1 }}>
      <Screen refreshing={isRefetching} onRefresh={() => void refetch()}>
        <Segmented value={view} onChange={setView} options={[{ value: 'day', label: 'Today' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
        {view === 'day' ? (
          <DateStrip value={date} onChange={setDate} today={today} />
        ) : (
          <Row style={{ justifyContent: 'space-between' }}>
            <IconButton icon="chevron-back" label="Previous" onPress={() => shift(-1)} />
            <Pressable onPress={() => setDate(today)} accessibilityRole="button"><T kind="label" style={{ color: colors.primary }}>Go to today</T></Pressable>
            <IconButton icon="chevron-forward" label="Next" onPress={() => shift(1)} />
          </Row>
        )}
        <View style={{ marginTop: 4, gap: 8 }}>
          <View>
            <T kind="heading">{title}</T>
            <T kind="small">{active.length} appointment{active.length === 1 ? '' : 's'} · {done} completed</T>
          </View>
          {s.user.is_practitioner && (
            <Segmented value={scope} onChange={setScope} options={[{ value: 'mine', label: 'My patients' }, { value: 'all', label: 'Whole clinic' }]} />
          )}
        </View>

        {isLoading ? <Loading /> : view === 'month' ? (
          <MonthGrid month={date} today={today} counts={byDay} onPick={openDay} />
        ) : view === 'week' ? (
          Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
            const items = byDay.get(d) ?? [];
            return (
              <View key={d} style={{ gap: 6 }}>
                <Pressable onPress={() => openDay(d)} accessibilityRole="button">
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T kind="label" style={{ color: d === today ? colors.primary : colors.ink }}>{d === today ? 'Today · ' : ''}{dayLabel(d)}</T>
                    <T kind="small">{items.length ? `${items.length} booked` : 'Free'}</T>
                  </Row>
                </Pressable>
                {items.map((a) => <AppointmentCard key={a.id} a={a} showPractitioner={scope === 'all'} onPress={() => router.push(`/appointment/${a.id}`)} />)}
              </View>
            );
          })
        ) : list.length === 0 ? (
          <Card><Empty icon="calendar-clear-outline" title="Nothing booked" body="No appointments on this day." /></Card>
        ) : (
          list.map((a) => <AppointmentCard key={a.id} a={a} showPractitioner={scope === 'all'} onPress={() => router.push(`/appointment/${a.id}`)} />)
        )}
      </Screen>
      {s.can('appointments.manage') && (
        <Pressable onPress={() => router.push({ pathname: '/appointment/new', params: { date } })} accessibilityLabel="New appointment" accessibilityRole="button"
          style={({ pressed }) => ({ position: 'absolute', right: 20, bottom: 24, width: 58, height: 58, borderRadius: 29, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1, ...shadow, shadowOpacity: 0.25 })}>
          <Ionicons name="add" size={30} color="#fff" />
        </Pressable>
      )}
    </View>
  );
}

/** Month at a glance: how busy each day is; tap a day to see it. */
function MonthGrid({ month, today, counts, onPick }: { month: string; today: string; counts: Map<string, Appointment[]>; onPick: (d: string) => void }) {
  const first = monthStart(month);
  const last = monthEnd(month);
  const start = weekStart(first);
  const cells: string[] = [];
  for (let d = start; d <= last || cells.length % 7 !== 0; d = addDays(d, 1)) cells.push(d);
  const max = Math.max(1, ...[...counts.values()].map((x) => x.length));

  return (
    <Card style={{ padding: 10 }}>
      <View style={{ flexDirection: 'row' }}>
        {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => (
          <Text key={d} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: colors.muted, paddingBottom: 6 }}>{weekdayShort(d).slice(0, 2)}</Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d) => {
          const inMonth = d.slice(0, 7) === month.slice(0, 7);
          const n = counts.get(d)?.length ?? 0;
          const isToday = d === today;
          return (
            <Pressable key={d} onPress={() => inMonth && onPick(d)} disabled={!inMonth} accessibilityRole="button" accessibilityLabel={`${dayLabel(d)}, ${n} appointments`}
              style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 2 }}>
              <View style={{ flex: 1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: n ? `rgba(47,125,102,${0.12 + 0.5 * (n / max)})` : 'transparent', borderWidth: isToday ? 2 : 0, borderColor: colors.primary, opacity: inMonth ? 1 : 0.3 }}>
                <Text style={{ fontWeight: '600', color: colors.ink }}>{dayNumber(d)}</Text>
                {n > 0 && <Text style={{ fontSize: 10, fontWeight: '500', color: colors.ink }}>{n}</Text>}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}
