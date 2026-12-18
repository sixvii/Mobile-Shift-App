import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BriefcaseBusiness, Clock3, Coffee, Timer } from 'lucide-react-native';
import { Card, Label, Page, ScreenTitle, SectionTitle, usePalette } from '@/components/ui';
import { getCountry } from '@/lib/countries';
import { createCurrencyFormatter } from '@/lib/currency';
import { formatDateKey } from '@/lib/date';
import { getPaidShiftMinutes } from '@/lib/shifts';
import { Shift, TimeEntry, useAppStore } from '@/lib/store';

type EntrySummary = {
  entry: TimeEntry;
  shift: Shift;
  workedMinutes: number;
  overtimeMinutes: number;
  active: boolean;
};

function getWeekRange(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return { start: formatDateKey(start), end: formatDateKey(end) };
}

function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return `${hours}h ${remaining}m`;
}

function formatClock(value: string) {
  return new Date(value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export default function TimesheetsScreen() {
  const c = usePalette();
  const [showAll, setShowAll] = useState(false);
  const countryCode = useAppStore((state) => state.countryCode);
  const currency = createCurrencyFormatter(getCountry(countryCode).currency);
  const shifts = useAppStore((state) => state.shifts);
  const timeEntries = useAppStore((state) => state.timeEntries);
  const clockOut = useAppStore((state) => state.clockOut);
  const startBreak = useAppStore((state) => state.startBreak);
  const endBreak = useAppStore((state) => state.endBreak);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!timeEntries.some((entry) => !entry.clockOutAt)) return;
    const updateNow = () => setNow(Date.now());
    updateNow();
    const timer = setInterval(updateNow, 60_000);
    return () => clearInterval(timer);
  }, [timeEntries]);
  const week = getWeekRange(new Date());
  const weekLastDay = new Date(`${week.end}T12:00:00`);
  weekLastDay.setDate(weekLastDay.getDate() - 1);
  const shiftMap = useMemo(() => new Map(shifts.map((shift) => [shift.id, shift])), [shifts]);
  const entries = useMemo(() => timeEntries
    .map((entry): EntrySummary | null => {
      const shift = shiftMap.get(entry.shiftId);
      if (!shift) return null;
      const clockInAt = new Date(entry.clockInAt).getTime();
      const clockOutAt = entry.clockOutAt ? new Date(entry.clockOutAt).getTime() : now;
      const currentBreak = entry.breakStartedAt
        ? Math.max(0, Math.round((now - new Date(entry.breakStartedAt).getTime()) / 60_000))
        : 0;
      const workedMinutes = Math.max(0, Math.round((clockOutAt - clockInAt) / 60_000) - entry.breakMinutes - currentBreak);
      const plannedMinutes = getPaidShiftMinutes(shift.start, shift.end, shift.breakMinutes);
      return {
        entry,
        shift,
        workedMinutes,
        overtimeMinutes: Math.max(0, workedMinutes - plannedMinutes),
        active: !entry.clockOutAt,
      };
    })
    .filter((entry): entry is EntrySummary => entry !== null)
    .sort((a, b) => b.entry.clockInAt.localeCompare(a.entry.clockInAt)), [now, shiftMap, timeEntries]);
  const visibleEntries = entries.filter(({ entry }) => showAll || (
    formatDateKey(new Date(entry.clockInAt)) >= week.start &&
    formatDateKey(new Date(entry.clockInAt)) < week.end
  ));
  const workedMinutes = visibleEntries.reduce((total, entry) => total + entry.workedMinutes, 0);
  const overtimeMinutes = visibleEntries.reduce((total, entry) => total + entry.overtimeMinutes, 0);
  const estimatedPay = visibleEntries.reduce((total, entry) => total + (entry.workedMinutes / 60) * entry.shift.hourlyRate, 0);
  const activeEntry = visibleEntries.find(({ active }) => active);

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle eyebrow="Real hours, clearly tracked" title="Timesheet" />
        <View style={styles.rangeHeader}>
          <View>
            <Label size={10} weight="bold" color={c.muted}>THIS WEEK</Label>
            <Label size={12} weight="bold" style={{ marginTop: 4 }}>
              {new Date(`${week.start}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              {' — '}
              {weekLastDay.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </Label>
          </View>
          <Pressable onPress={() => setShowAll((value) => !value)} style={[styles.rangeToggle, { backgroundColor: c.elevated }]}>
            <Label size={10} weight="bold" color={c.accent}>{showAll ? 'This week' : 'All entries'}</Label>
          </Pressable>
        </View>

        <View style={styles.statGrid}>
          <Card style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: c.elevated }]}><Clock3 size={15} color={c.accent} /></View>
            <Label size={9} weight="bold" color={c.muted} style={{ marginTop: 9 }}>HOURS WORKED</Label>
            <Label size={20} weight="extra" style={{ marginTop: 3 }}>{formatDuration(workedMinutes)}</Label>
          </Card>
          <Card style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: c.elevated }]}><Timer size={15} color={c.coral} /></View>
            <Label size={9} weight="bold" color={c.muted} style={{ marginTop: 9 }}>OVERTIME</Label>
            <Label size={20} weight="extra" style={{ marginTop: 3 }}>{formatDuration(overtimeMinutes)}</Label>
          </Card>
        </View>
        <Card style={styles.payCard}>
          <View style={[styles.statIcon, { backgroundColor: c.elevated }]}><BriefcaseBusiness size={15} color={c.accent} /></View>
          <View style={{ flex: 1 }}>
            <Label size={10} weight="bold" color={c.muted}>ESTIMATED PAY</Label>
            <Label size={20} weight="extra" style={{ marginTop: 3 }}>
              {currency.format(estimatedPay)}
            </Label>
          </View>
          <Label size={9} color={c.secondary}>Before tax</Label>
        </Card>

        {activeEntry ? (
          <>
            <SectionTitle title="Currently on the clock" />
            <Card style={styles.activeCard}>
              <View style={{ flex: 1 }}>
                <Label size={13} weight="bold">{activeEntry.shift.title}</Label>
                <Label size={10} color={c.secondary} style={{ marginTop: 3 }}>
                  {activeEntry.shift.employer} · Since {formatClock(activeEntry.entry.clockInAt)}
                </Label>
                {activeEntry.entry.breakStartedAt ? (
                  <Label size={10} color={c.accent} weight="bold" style={{ marginTop: 7 }}>BREAK IN PROGRESS</Label>
                ) : null}
              </View>
              <View style={styles.activeActions}>
                <Pressable onPress={() => activeEntry.entry.breakStartedAt ? endBreak(activeEntry.shift.id) : startBreak(activeEntry.shift.id)}
                  style={[styles.smallAction, { backgroundColor: c.elevated }]}>
                  <Coffee size={13} color={c.accent} />
                  <Label size={9} weight="bold">{activeEntry.entry.breakStartedAt ? 'End break' : 'Break'}</Label>
                </Pressable>
                <Pressable onPress={() => clockOut(activeEntry.shift.id)} style={[styles.smallAction, { backgroundColor: c.accent }]}>
                  <Label size={9} weight="bold" color={c.accentInk}>Clock out</Label>
                </Pressable>
              </View>
            </Card>
          </>
        ) : null}

        <SectionTitle title="Clock records" action={`${visibleEntries.length} entries`} />
        {visibleEntries.length ? (
          <Card style={styles.entriesCard}>
            {visibleEntries.map(({ entry, shift, workedMinutes: minutes, overtimeMinutes: extra }, index) => (
              <View key={entry.id}>
                {index > 0 ? <View style={[styles.separator, { backgroundColor: c.line }]} /> : null}
                <View style={styles.entryRow}>
                  <View style={[styles.entryIcon, { backgroundColor: c.elevated }]}><BriefcaseBusiness size={15} color={c.accent} /></View>
                  <View style={{ flex: 1 }}>
                    <Label size={12} weight="bold">{shift.title}</Label>
                    <Label size={10} color={c.secondary} style={{ marginTop: 3 }}>
                      {new Date(entry.clockInAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                      {' · '}{formatClock(entry.clockInAt)} — {entry.clockOutAt ? formatClock(entry.clockOutAt) : 'Active'}
                    </Label>
                    <Label size={9} color={c.muted} style={{ marginTop: 3 }}>
                      {formatDuration(minutes)} paid · {entry.breakMinutes} min break
                    </Label>
                  </View>
                  {extra > 0 ? <Label size={10} weight="bold" color={c.coral}>+{formatDuration(extra)}</Label> : null}
                </View>
              </View>
            ))}
          </Card>
        ) : (
          <Card style={styles.empty}>
            <Clock3 size={20} color={c.accent} />
            <Label size={12} weight="bold" style={{ marginTop: 10 }}>No clock records yet</Label>
            <Label size={10} color={c.secondary} style={{ marginTop: 4, textAlign: 'center' }}>
              Clock in on a scheduled shift to start tracking actual hours and breaks.
            </Label>
          </Card>
        )}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 21, paddingTop: 22, paddingBottom: 35 },
  rangeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  rangeToggle: { borderRadius: 12, paddingVertical: 8, paddingHorizontal: 11 },
  statGrid: { flexDirection: 'row', gap: 9 },
  statCard: { flex: 1, padding: 13 },
  statIcon: { width: 30, height: 30, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  payCard: { marginTop: 9, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13 },
  activeCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 13 },
  activeActions: { gap: 6 },
  smallAction: { minHeight: 32, borderRadius: 10, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  entriesCard: { paddingHorizontal: 13, paddingVertical: 2 },
  entryRow: { minHeight: 69, flexDirection: 'row', alignItems: 'center', gap: 10 },
  entryIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 44 },
  empty: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20 },
});
