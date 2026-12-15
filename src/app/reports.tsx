import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, Divider, InfoRow, Loading, Row, Screen, SectionTitle, Segmented, Stat, T } from '@/components/ui';
import { errorText, api } from '@/lib/api';
import { useSession } from '@/lib/auth';
import { openRemoteFile } from '@/lib/files';
import { addDays, money, moneyCompact, todayIn } from '@/lib/format';
import { colors } from '@/lib/theme';

type Range = '7' | '30' | '90';

interface Summary {
  totals: { invoiced_minor: number; collected_minor: number; appointments_total: number; appointments_completed: number; appointments_cancelled: number; appointments_no_show: number; new_patients: number; no_show_rate: number };
  series: { date: string; collected_minor: number; appointments_completed: number }[];
  breakdown: { by_service?: { label: string; quantity: number; amount_minor: number }[] };
}

const MIME = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf' } as const;

/** The clinic's numbers for the owner on the go, with Excel and PDF to share. */
export default function ReportsScreen() {
  const s = useSession();
  const [range, setRange] = useState<Range>('30');
  const to = todayIn(s.tenant.timezone);
  const from = addDays(to, -(Number(range) - 1));
  const cur = s.tenant.currency;

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['reports', from, to],
    queryFn: async () => (await api.get<{ data: Summary }>('/reports/summary', { from, to })).data,
  });

  const exportAs = useMutation({
    mutationFn: (format: 'xlsx' | 'pdf') => openRemoteFile(`/reports/export?from=${from}&to=${to}&format=${format}`, `report-${from}-to-${to}.${format}`, MIME[format]),
    onError: (e) => Alert.alert('Export failed', errorText(e)),
  });
  const exportList = useMutation({
    mutationFn: ({ what, format }: { what: 'patients' | 'invoices'; format: 'xlsx' | 'pdf' }) => openRemoteFile(`/exports/${what}?format=${format}`, `${what}.${format}`, MIME[format]),
    onError: (e) => Alert.alert('Export failed', errorText(e)),
  });

  const t = data?.totals;
  const days = data?.series ?? [];
  const maxDay = Math.max(1, ...days.map((d) => d.collected_minor));

  return (
    <Screen refreshing={isRefetching} onRefresh={() => void refetch()}>
      <Segmented value={range} onChange={setRange} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
      {isLoading || !t ? <Loading /> : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <Stat label="Collected" value={moneyCompact(t.collected_minor, cur)} icon="wallet" tone="success" />
            <Stat label="Invoiced" value={moneyCompact(t.invoiced_minor, cur)} icon="receipt" tone="violet" />
            <Stat label="Sessions done" value={t.appointments_completed} icon="checkmark-done" />
            <Stat label="New patients" value={t.new_patients} icon="person-add" tone="info" />
          </View>

          <Card style={{ gap: 10 }}>
            <T kind="subheading">Daily collections</T>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 90, gap: 2 }} accessibilityLabel="Daily collections chart">
              {days.map((d) => (
                <View key={d.date} style={{ flex: 1, height: `${Math.max(2, (d.collected_minor / maxDay) * 100)}%`, backgroundColor: d.collected_minor ? colors.primary : colors.border, borderRadius: 2 }} />
              ))}
            </View>
            <Row style={{ justifyContent: 'space-between' }}>
              <T kind="small">{from}</T>
              <T kind="small">{to}</T>
            </Row>
          </Card>

          <Card style={{ paddingVertical: 6 }}>
            <InfoRow label="Appointments" value={String(t.appointments_total)} />
            <Divider />
            <InfoRow label="Cancelled" value={String(t.appointments_cancelled)} />
            <Divider />
            <InfoRow label="No-shows" value={`${t.appointments_no_show} (${t.no_show_rate}%)`} />
            <Divider />
            <InfoRow label="Average per day" value={money(Math.round(t.collected_minor / Math.max(1, days.length)), cur)} />
          </Card>

          {!!data?.breakdown.by_service?.length && (
            <>
              <SectionTitle title="Top services" />
              <Card style={{ paddingVertical: 6 }}>
                {data.breakdown.by_service.slice(0, 5).map((x, i) => (
                  <View key={x.label}>
                    {i > 0 && <Divider />}
                    <InfoRow label={`${x.label} (${x.quantity})`} value={money(x.amount_minor, cur)} />
                  </View>
                ))}
              </Card>
            </>
          )}
        </>
      )}

      <SectionTitle title="Export & share" />
      <Card style={{ gap: 10 }}>
        <T kind="label">Report for these {range} days</T>
        <Row>
          <Button title="Excel" icon="grid-outline" small variant="secondary" style={{ flex: 1 }} loading={exportAs.isPending && exportAs.variables === 'xlsx'} onPress={() => exportAs.mutate('xlsx')} />
          <Button title="PDF" icon="document-text-outline" small variant="secondary" style={{ flex: 1 }} loading={exportAs.isPending && exportAs.variables === 'pdf'} onPress={() => exportAs.mutate('pdf')} />
        </Row>
        <Divider />
        <T kind="label">Patient list</T>
        <Row>
          <Button title="Excel" icon="grid-outline" small variant="outline" style={{ flex: 1 }} onPress={() => exportList.mutate({ what: 'patients', format: 'xlsx' })} />
          <Button title="PDF" icon="document-text-outline" small variant="outline" style={{ flex: 1 }} onPress={() => exportList.mutate({ what: 'patients', format: 'pdf' })} />
        </Row>
        {s.can('billing.view') && (
          <>
            <T kind="label">Invoices</T>
            <Row>
              <Button title="Excel" icon="grid-outline" small variant="outline" style={{ flex: 1 }} onPress={() => exportList.mutate({ what: 'invoices', format: 'xlsx' })} />
              <Button title="PDF" icon="document-text-outline" small variant="outline" style={{ flex: 1 }} onPress={() => exportList.mutate({ what: 'invoices', format: 'pdf' })} />
            </Row>
          </>
        )}
      </Card>
    </Screen>
  );
}
