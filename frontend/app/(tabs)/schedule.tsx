import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, MapPin, Pencil, Plus, Repeat2 } from 'lucide-react-native';
import { ItemSheet } from '@/components/ItemSheet';
import { Card, IconButton, Label, MotionCard, Page, ScreenTitle, SectionTitle, sharedStyles, usePalette } from '@/components/ui';
import { getCountry } from '@/lib/countries';
import { createCurrencyFormatter } from '@/lib/currency';
import { dateFromKey, formatDateKey, shiftDateKey } from '@/lib/date';
import { getPaidShiftMinutes } from '@/lib/shifts';
import { Shift, useAppStore } from '@/lib/store';

type ViewMode = 'Day' | 'Week' | 'Month';
const weekdayNames = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function getWeek(date: Date) {
  const monday = new Date(date);
  const difference = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - difference);
  return Array.from({ length: 7 }, (_, index) => {
    const current = new Date(monday);
    current.setDate(monday.getDate() + index);
    return current;
  });
}

function ShiftCard({ shift, onEdit, showDate = false }: { shift: Shift; onEdit: () => void; showDate?: boolean }) {
  const c = usePalette();
  const countryCode = useAppStore((state) => state.countryCode);
  const currency = createCurrencyFormatter(getCountry(countryCode).currency);
  const clockIn = useAppStore((state) => state.clockIn);
  const clockOut = useAppStore((state) => state.clockOut);
  const startBreak = useAppStore((state) => state.startBreak);
  const endBreak = useAppStore((state) => state.endBreak);
  const activeShiftId = useAppStore((state) => state.timeEntries.find((entry) => !entry.clockOutAt)?.shiftId);
  const completedEntry = useAppStore((state) => [...state.timeEntries].reverse().find((entry) => entry.shiftId === shift.id && entry.clockOutAt));
  const job = useAppStore((state) => state.jobs.find((item) => item.employer.toLowerCase() === shift.employer.toLowerCase()));
  const isLive = shift.status === 'live';
  const isOnBreak = shift.status === 'on-break';
  const isActive = isLive || isOnBreak;
  const completed = shift.status === 'completed';
  const plannedPay = shift.hourlyRate * getPaidShiftMinutes(shift.start, shift.end, shift.breakMinutes) / 60;
  const actualMinutes = completedEntry
    ? Math.max(0, Math.round((new Date(completedEntry.clockOutAt!).getTime() - new Date(completedEntry.clockInAt).getTime()) / 60_000) - completedEntry.breakMinutes)
    : null;
  const completedPay = actualMinutes === null ? plannedPay : shift.hourlyRate * actualMinutes / 60;
  return (
    <MotionCard delay={50}>
      <Card style={[styles.shiftCard, { opacity: completed ? 0.65 : 1 }]}>
        <View style={[styles.shiftRail, { backgroundColor: shift.color }]} />
        <View style={{ flex: 1 }}>
          <View style={styles.shiftHeading}>
            <Label size={14} weight="bold">{shift.title}</Label>
            <View style={[sharedStyles.row, { gap: 9 }]}>
              <Label size={10} color={isLive ? c.accent : completed ? c.muted : c.secondary} weight="bold">
                {isOnBreak ? 'ON BREAK' : isLive ? 'IN PROGRESS' : completed ? 'COMPLETED' : shift.start}
              </Label>
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${shift.title}`} onPress={onEdit} style={[styles.editButton, { backgroundColor: c.elevated }]}>
                <Pencil size={13} color={c.secondary} />
              </Pressable>
            </View>
          </View>
          <Label size={11} color={c.secondary} style={{ marginTop: 3 }}>
            {shift.employer}{showDate ? ` · ${dateFromKey(shift.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}` : ''}
          </Label>
          <View style={[sharedStyles.row, { gap: 13, marginTop: 13 }]}>
            <View style={[sharedStyles.row, { gap: 5 }]}><Clock3 size={13} color={c.muted} /><Label size={10} color={c.secondary}>{shift.start} — {shift.end}</Label></View>
            {shift.breakMinutes > 0 ? <View style={[sharedStyles.row, { gap: 5 }]}><Repeat2 size={12} color={c.muted} /><Label size={10} color={c.secondary}>{shift.breakMinutes} min break</Label></View> : null}
          </View>
          <View style={styles.shiftFooter}>
            <View style={[sharedStyles.row, { gap: 5 }]}><MapPin size={12} color={c.muted} /><Label size={10} color={c.secondary}>{job?.location ?? 'Location not set'}</Label></View>
            {isActive ? (
              <View style={[sharedStyles.row, { gap: 7 }]}>
                <Pressable onPress={() => isOnBreak ? endBreak(shift.id) : startBreak(shift.id)}
                  style={[styles.clockChip, { backgroundColor: c.elevated, borderWidth: 1, borderColor: c.line }]}>
                  <Label color={c.text} size={10} weight="bold">{isOnBreak ? 'End break' : 'Start break'}</Label>
                </Pressable>
                <Pressable onPress={() => clockOut(shift.id)} style={[styles.clockChip, { backgroundColor: c.accent }]}>
                  <Label color={c.accentInk} size={10} weight="bold">Clock out</Label>
                </Pressable>
              </View>
            ) : !completed && activeShiftId && activeShiftId !== shift.id ? (
              <Label color={c.muted} size={9}>Clock out the active shift first</Label>
            ) : !completed ? (
              <Pressable onPress={() => clockIn(shift.id)}
                style={({ pressed }) => [styles.clockChip, { backgroundColor: c.accent, opacity: pressed ? 0.78 : 1 }]}>
                <Label color={c.accentInk} size={10} weight="bold">Clock in</Label>
              </Pressable>
            ) : <Label color={c.muted} size={10}>{currency.format(completedPay)} {actualMinutes === null ? 'est.' : 'actual'}</Label>}
          </View>
        </View>
      </Card>
    </MotionCard>
  );
}

export default function ScheduleScreen() {
  const c = usePalette();
  const [mode, setMode] = useState<ViewMode>('Week');
  const [selectedDate, setSelectedDate] = useState(formatDateKey(new Date()));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const shifts = useAppStore((state) => state.shifts);
  const selected = dateFromKey(selectedDate);
  const week = useMemo(() => getWeek(dateFromKey(selectedDate)), [selectedDate]);
  const monthCells = useMemo(() => {
    const selected = dateFromKey(selectedDate);
    const first = new Date(selected.getFullYear(), selected.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const current = new Date(start);
      current.setDate(start.getDate() + index);
      return current;
    });
  }, [selectedDate]);
  const visibleShifts = shifts
    .filter((shift) => mode === 'Week'
      ? week.some((date) => formatDateKey(date) === shift.date)
      : shift.date === selectedDate)
    .sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  const dateTitle = selected.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const weekTitle = `Week of ${week[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}–${week[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

  const selectOffset = (offset: number) => setSelectedDate(shiftDateKey(selected, offset));
  const goToToday = () => setSelectedDate(formatDateKey(new Date()));

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle
          title="Schedule"
          action={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Jump to today"
              hitSlop={8}
              onPress={goToToday}
              style={({ pressed }) => ({ width: 42, height: 42, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
              <Image source={require('../../assets/menu/schedule.png')} resizeMode="contain" style={{ width: 23, height: 23, tintColor: c.text }} />
            </Pressable>
          }
        />
        <View style={styles.monthNav}>
          <View style={[sharedStyles.row, { gap: 8 }]}>
            <Label size={15} weight="bold">{dateTitle}</Label>
            <Pressable onPress={goToToday} style={[styles.todayTag, { backgroundColor: c.elevated }]}>
              <Label size={9} color={c.accent} weight="bold">TODAY</Label>
            </Pressable>
          </View>
          <View style={[sharedStyles.row, { gap: 7 }]}>
            <IconButton icon={ChevronLeft} label="Previous week" size={34} onPress={() => selectOffset(-7)} />
            <IconButton icon={ChevronRight} label="Next week" size={34} onPress={() => selectOffset(7)} />
          </View>
        </View>

        <View style={[styles.modeSwitch, { backgroundColor: c.surface, borderColor: c.line }]}>
          {(['Day', 'Week', 'Month'] as const).map((value) => (
            <Pressable key={value} onPress={() => setMode(value)} style={[styles.modeOption, mode === value && { backgroundColor: c.elevated }]}>
              <Label size={11} color={mode === value ? c.text : c.muted} weight={mode === value ? 'bold' : 'medium'}>{value}</Label>
            </Pressable>
          ))}
        </View>

        {mode !== 'Month' ? (
          <View style={styles.weekRow}>
            {week.map((date) => {
              const key = formatDateKey(date);
              const active = selectedDate === key;
              const hasShift = shifts.some((shift) => shift.date === key);
              return (
                <Pressable key={key} onPress={() => setSelectedDate(key)}
                  style={[styles.dayButton, active && { backgroundColor: c.accent }]}>
                  <Label size={9} weight="semibold" color={active ? c.accentInk : c.muted}>{weekdayNames[date.getDay()]}</Label>
                  <Label size={14} weight={active ? 'extra' : 'bold'} color={active ? c.accentInk : c.text} style={{ marginTop: 8 }}>{date.getDate()}</Label>
                  <View style={[styles.dayDot, { backgroundColor: hasShift ? (active ? c.accentInk : c.accent) : 'transparent' }]} />
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Card style={styles.monthCard}>
            <View style={styles.monthGrid}>
              {weekdayNames.map((day, index) => <Label key={`${day}-${index}`} color={c.muted} size={9} weight="bold" style={styles.weekdayLabel}>{day}</Label>)}
              {monthCells.map((date, index) => {
                const key = formatDateKey(date);
                const isCurrentMonth = date.getMonth() === selected.getMonth();
                const isSelected = selectedDate === key;
                const hasShift = shifts.some((shift) => shift.date === key);
                return (
                  <Pressable key={`${key}-${index}`} onPress={() => setSelectedDate(key)} style={[styles.monthDay, isSelected && { backgroundColor: c.accent }]}>
                    <Label size={10} color={isSelected ? c.accentInk : isCurrentMonth ? c.text : c.muted} weight={isSelected ? 'extra' : 'medium'}>{date.getDate()}</Label>
                    <View style={[styles.monthDot, { backgroundColor: hasShift ? (isSelected ? c.accentInk : c.accent) : 'transparent' }]} />
                  </Pressable>
                );
              })}
            </View>
          </Card>
        )}

        <SectionTitle
          title={mode === 'Week' ? weekTitle : selected.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
          action="Timesheet"
          onAction={() => router.push('../../timesheets')}
        />
        <Label size={10} color={c.secondary} style={{ marginTop: -7, marginBottom: 13 }}>
          {visibleShifts.length} {visibleShifts.length === 1 ? 'shift' : 'shifts'}
        </Label>
        {visibleShifts.length ? visibleShifts.map((shift) => (
          <ShiftCard key={shift.id} shift={shift} showDate={mode === 'Week'} onEdit={() => { setEditingShift(shift); setSheetOpen(true); }} />
        )) : (
          <Card style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: c.elevated }]}><CalendarDays size={20} color={c.accent} /></View>
            <Label size={13} weight="bold">A clear day</Label>
            <Label color={c.secondary} size={11} style={{ marginTop: 4, textAlign: 'center', lineHeight: 18 }}>No shifts planned here. Keep it open or add something new.</Label>
          </Card>
        )}
        <Card style={[styles.tip, { backgroundColor: c.elevated, borderColor: c.line }]}>
          <Label size={11} weight="bold">A little breathing room</Label>
          <Label size={10} color={c.secondary} style={{ lineHeight: 17, marginTop: 4 }}>Your calendar is yours. Add jobs, protect your time, and make space for the rest.</Label>
        </Card>
      </ScrollView>
      <Pressable accessibilityRole="button" onPress={() => { setEditingShift(null); setSheetOpen(true); }} style={({ pressed }) => [styles.fab, { backgroundColor: c.accent, opacity: pressed ? 0.8 : 1 }]}>
        <Plus size={19} color={c.accentInk} strokeWidth={2.2} />
        <Label color={c.accentInk} size={12} weight="bold">Add shift</Label>
      </Pressable>
      <ItemSheet
        key={`${editingShift?.id ?? 'new'}-${sheetOpen ? 'open' : 'closed'}`}
        visible={sheetOpen}
        kind="shift"
        editingShift={editingShift}
        onClose={() => { setSheetOpen(false); setEditingShift(null); }}
        onDelete={() => { setSheetOpen(false); setEditingShift(null); }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 21, paddingTop: 22, paddingBottom: 110 },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -7, marginBottom: 17 },
  todayTag: { paddingVertical: 5, paddingHorizontal: 8, borderRadius: 9 },
  modeSwitch: { flexDirection: 'row', padding: 4, borderWidth: 1, borderRadius: 15, marginBottom: 15 },
  modeOption: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 11 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 5 },
  dayButton: { width: '13.3%', height: 75, alignItems: 'center', justifyContent: 'center', borderRadius: 17 },
  dayDot: { position: 'absolute', bottom: 8, width: 4, height: 4, borderRadius: 2 },
  monthCard: { paddingHorizontal: 8, paddingVertical: 11 },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekdayLabel: { width: '14.285%', textAlign: 'center', paddingVertical: 8 },
  monthDay: { width: '14.285%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  monthDot: { width: 4, height: 4, borderRadius: 2, position: 'absolute', bottom: 7 },
  shiftCard: { flexDirection: 'row', padding: 14, gap: 13, marginBottom: 10, overflow: 'hidden' },
  shiftRail: { width: 4, borderRadius: 4, marginVertical: 2 },
  shiftHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editButton: { width: 27, height: 27, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  shiftFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 13 },
  clockChip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10 },
  empty: { alignItems: 'center', paddingVertical: 27, paddingHorizontal: 25 },
  emptyIcon: { height: 42, width: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  tip: { padding: 15, marginTop: 13, marginBottom: 20 },
  fab: { position: 'absolute', right: 22, bottom: 17, minHeight: 48, borderRadius: 17, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 8, elevation: 3 },
});
