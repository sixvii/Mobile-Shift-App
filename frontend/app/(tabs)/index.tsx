import { useMemo, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import { ArrowDownLeft, BriefcaseBusiness, CalendarClock, Check, Clock3, Coffee, FilePlus2 } from 'lucide-react-native';
import { ItemKind, ItemSheet } from '@/components/ItemSheet';
import { Card, Label, MotionCard, Page, PrimaryButton, ScreenTitle, SectionTitle, sharedStyles, usePalette } from '@/components/ui';
import { formatDateKey } from '@/lib/date';
import { getPaidShiftMinutes } from '@/lib/shifts';
import { cancelLocalNotification } from '@/lib/notifications';
import { useAppStore } from '@/lib/store';

const quickActions: { label: string; kind: ItemKind; image: ImageSourcePropType }[] = [
  { label: 'Shift', kind: 'shift', image: require('../../assets/quick/shift.png') },
  { label: 'Reminder', kind: 'reminder', image: require('../../assets/quick/reminder.png') },
  { label: 'Expense', kind: 'expense', image: require('../../assets/quick/expenses.png') },
  { label: 'Income', kind: 'income', image: require('../../assets/quick/income.png') },
];

export default function HomeScreen() {
  const c = usePalette();
  const isDark = useAppStore((state) => state.theme === 'dark');
  const [sheet, setSheet] = useState<ItemKind | null>(null);
  const [today] = useState(() => new Date());
  const shifts = useAppStore((state) => state.shifts);
  const reminders = useAppStore((state) => state.reminders);
  const completeReminder = useAppStore((state) => state.completeReminder);
  const setReminderNotification = useAppStore((state) => state.setReminderNotification);
  const profile = useAppStore((state) => state.profile);
  const clockIn = useAppStore((state) => state.clockIn);
  const clockOut = useAppStore((state) => state.clockOut);
  const startBreak = useAppStore((state) => state.startBreak);
  const endBreak = useAppStore((state) => state.endBreak);
  const dateLabel = today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const greeting = today.getHours() < 12 ? 'Good morning' : today.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const nextShift = useMemo(() => shifts
    .filter((shift) => {
      if (shift.status === 'live' || shift.status === 'on-break') return true;
      if (shift.status === 'completed') return false;
      const start = new Date(`${shift.date}T${shift.start}:00`);
      const end = new Date(`${shift.date}T${shift.end}:00`);
      if (end <= start) end.setDate(end.getDate() + 1);
      return end.getTime() > today.getTime();
    })
    .sort((a, b) => {
      const activeDifference = Number(b.status === 'live' || b.status === 'on-break') - Number(a.status === 'live' || a.status === 'on-break');
      return activeDifference || `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`);
    })[0], [shifts, today]);
  const activeReminder = reminders.find((reminder) => !reminder.done);
  const heroText = isDark ? c.text : c.accentInk;
  const heroSecondary = isDark ? c.secondary : c.accentInk;
  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekBars = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    const key = formatDateKey(date);
    const hours = shifts
      .filter((shift) => shift.date === key)
      .reduce((total, shift) => total + getPaidShiftMinutes(shift.start, shift.end, shift.breakMinutes) / 60, 0);
    return { day: date.toLocaleDateString('en-US', { weekday: 'narrow' }), date: key, hours };
  });
  const maxDailyHours = Math.max(1, ...weekBars.map((bar) => bar.hours));
  const hoursThisWeek = weekBars.reduce((total, bar) => total + bar.hours, 0);
  const scheduledShiftCount = shifts.filter((shift) => weekBars.some((bar) => bar.date === shift.date)).length;
  const shiftDate = nextShift?.date === formatDateKey(today)
    ? 'Today'
    : nextShift ? new Date(`${nextShift.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' }) : 'No shifts planned';
  const firstName = profile?.name.trim().split(/\s+/)[0] || 'there';

  const markReminderDone = async () => {
    if (!activeReminder) return;
    if (activeReminder.notificationId) {
      try {
        await cancelLocalNotification(activeReminder.notificationId);
        setReminderNotification(activeReminder.id, undefined);
      } catch (error) {
        Alert.alert('Could not complete reminder', `Its notification could not be cancelled: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
    }
    completeReminder(activeReminder.id);
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.top}>
          <View style={styles.brand}>
            <Image source={require('../../assets/images/logo.png')} resizeMode="contain" style={[styles.brandLogo, isDark && { tintColor: '#FFFFFF' }]} />
          </View>
          <View style={styles.topActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Open appointments" onPress={() => router.push('/appointments')} style={({ pressed }) => [styles.headerIconButton, { opacity: pressed ? 0.7 : 1 }]}>
              <Image source={require('../../assets/icons/appointment.png')} resizeMode="contain" style={[styles.appointmentHeaderIcon, { tintColor: c.text }]} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Open reminders" onPress={() => router.push('/reminders')} style={({ pressed }) => [styles.headerIconButton, { opacity: pressed ? 0.7 : 1 }]}>
              <Image source={require('../../assets/icons/bell.png')} resizeMode="contain" style={[styles.headerIcon, { tintColor: c.text }]} />
            </Pressable>
          </View>
        </View>

        <ScreenTitle eyebrow={dateLabel} title={`${greeting}, ${firstName}`} showBack={false} />
        <MotionCard>
          <View style={[styles.hero, { backgroundColor: isDark ? c.surface : c.accent, borderColor: isDark ? c.line : 'transparent' }]}>
            <View style={styles.heroTop}>
              <View style={[styles.liveTag, { backgroundColor: c.elevated, borderColor: isDark ? c.line : 'transparent' }]}>
                <View style={[styles.liveDot, { backgroundColor: c.accent }]} />
                <Label color={isDark ? c.accentInk : c.text} size={10} weight="bold">{nextShift?.status === 'on-break' ? 'ON BREAK' : nextShift?.status === 'live' ? 'ON THE CLOCK' : 'UP NEXT'}</Label>
              </View>
              <CalendarClock size={20} color={isDark ? '#FFFFFF' : c.accent} />
            </View>
            <Label color={heroText} size={15} weight="extra" style={{ marginTop: 19 }}>{nextShift?.title ?? 'Your time is yours'}</Label>
            <Label color={heroSecondary} size={12} weight="semibold" style={{ marginTop: 3 }}>
              {nextShift ? `${nextShift.employer}  ·  ${shiftDate}` : 'Add a shift whenever you’re ready'}
            </Label>
            {nextShift ? (
              <View style={[styles.heroBottom, { borderTopColor: isDark ? c.line : 'rgba(24,32,15,0.18)' }]}>
                <View style={{ flex: 1 }}>
                  <Label color={heroSecondary} size={10} weight="bold">SHIFT HOURS</Label>
                  <Label color={heroText} size={16} weight="bold" style={{ marginTop: 3 }}>{nextShift.start} — {nextShift.end}</Label>
                </View>
                {nextShift.status === 'live' || nextShift.status === 'on-break' ? (
                  <View style={[sharedStyles.row, { gap: 7 }]}>
                    <PrimaryButton title={nextShift.status === 'on-break' ? 'End break' : 'Start break'} icon={false} titleColor={c.text}
                      onPress={() => nextShift.status === 'on-break' ? endBreak(nextShift.id) : startBreak(nextShift.id)}
                      style={[styles.clockButton, { backgroundColor: c.elevated, borderColor: c.line, borderWidth: 1 }]} />
                    <Pressable onPress={() => clockOut(nextShift.id)} style={[styles.clockOutButton, { backgroundColor: c.accent }]}>
                      <Label size={10} weight="bold" color={c.accentInk}>Clock out</Label>
                    </Pressable>
                  </View>
                ) : (
                  <PrimaryButton title="Clock in" icon={false} titleColor={c.accentInk}
                    onPress={() => clockIn(nextShift.id)}
                    style={[styles.clockButton, { backgroundColor: c.accent }]} />
                )}
              </View>
            ) : null}
          </View>
        </MotionCard>

        <SectionTitle title="Quick add" action="See schedule" onAction={() => router.push('/schedule')} />
        <View style={styles.quickGrid}>
          {quickActions.map(({ label, kind, image }) => (
            <Pressable key={kind} onPress={() => setSheet(kind)} style={({ pressed }) => [styles.quickAction, { backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.75 : 1 }]}>
              <View style={[styles.quickIcon, { backgroundColor: isDark ? '#FFFFFF' : '#1C1C1C' }]}>
                <Image source={image} resizeMode="contain" style={[styles.quickImage, { tintColor: isDark ? '#1C1C1C' : '#FFFFFF' }]} />
              </View>
              <Label size={11} weight="semibold">{label}</Label>
            </Pressable>
          ))}
        </View>

        <SectionTitle title="This week" action="Details" onAction={() => router.push('/finance')} />
        <MotionCard delay={70}>
          <Card style={styles.weekCard}>
            <View style={styles.weekSummary}>
              <View>
                <Label color={c.secondary} size={11} weight="semibold">SCHEDULED HOURS</Label>
                <View style={[sharedStyles.row, { alignItems: 'baseline', gap: 7, marginTop: 3 }]}>
                  <Label size={27} weight="extra">{hoursThisWeek.toFixed(1)}</Label>
                  <Label color={c.secondary} size={11}>this week</Label>
                </View>
              </View>
              <View style={[styles.delta, { backgroundColor: c.elevated }]}>
                <CalendarClock size={13} color={isDark ? '#FFFFFF' : c.accent} />
                <Label color={isDark ? '#FFFFFF' : c.accent} size={10} weight="bold">{scheduledShiftCount} shifts</Label>
              </View>
            </View>
            <View style={styles.chart}>
              {weekBars.map((bar, index) => (
                <View key={`${bar.day}-${index}`} style={styles.barGroup}>
                  <View style={[styles.barTrack, { backgroundColor: c.elevated }]}>
                    <View style={[styles.bar, { height: Math.max(3, (bar.hours / maxDailyHours) * 82), backgroundColor: bar.date === formatDateKey(today) ? c.accent : c.line }]} />
                  </View>
                  <Label color={bar.date === formatDateKey(today) ? c.text : c.muted} size={9} weight={bar.date === formatDateKey(today) ? 'bold' : 'medium'}>{bar.day}</Label>
                </View>
              ))}
            </View>
          </Card>
        </MotionCard>

        <SectionTitle title="On your mind" action="See all" onAction={() => router.push('/reminders')} />
        {activeReminder ? (
          <MotionCard delay={120}>
            <View style={[styles.reminderCard, { backgroundColor: c.surface, borderColor: c.line }]}>
              <View style={[styles.reminderIcon, { backgroundColor: c.elevated }]}><Coffee size={17} color={c.blue} /></View>
              <Pressable onPress={() => void markReminderDone()} style={{ flex: 1 }}>
                <Label size={12} weight="bold">{activeReminder.title}</Label>
                <Label color={c.secondary} size={10} style={{ marginTop: 3 }}>{activeReminder.time}</Label>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Mark reminder complete" onPress={() => void markReminderDone()} style={[styles.checkButton, { backgroundColor: c.elevated }]}>
                <Check size={15} color={c.accent} />
              </Pressable>
            </View>
          </MotionCard>
        ) : (
          <Card style={styles.emptyReminder}>
            <FilePlus2 size={20} color={c.accent} />
            <View style={{ flex: 1 }}>
              <Label size={12} weight="bold">You’re all caught up</Label>
              <Label color={c.secondary} size={11} style={{ marginTop: 2 }}>Add a reminder when something comes up.</Label>
            </View>
            <ArrowDownLeft size={16} color={c.muted} />
          </Card>
        )}

        <SectionTitle title="A good week starts small" />
        <Card style={styles.noteCard}>
          <View style={[styles.noteIcon, { backgroundColor: c.elevated }]}><BriefcaseBusiness size={18} color={c.lavender} /></View>
          <View style={{ flex: 1 }}>
            <Label size={12} weight="bold">You’ve got this</Label>
            <Label color={c.secondary} size={11} style={{ marginTop: 4, lineHeight: 17 }}>Your shifts, money, and life plans — all moving together.</Label>
          </View>
          <Clock3 size={16} color={c.muted} />
        </Card>
      </ScrollView>
      <ItemSheet visible={sheet !== null} kind={sheet ?? 'shift'} onClose={() => setSheet(null)} />
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 21, paddingTop: 10, paddingBottom: 30 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  appointmentHeaderIcon: { width: 22, height: 22 },
  headerIcon: { width: 26, height: 26 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandLogo: { width: 28, height: 19 },
  hero: { borderRadius: 25, padding: 20, minHeight: 212, borderWidth: 1 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  liveTag: { borderRadius: 18, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 9 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  heroBottom: { marginTop: 23, paddingTop: 14, borderTopColor: 'rgba(24,32,15,0.18)', borderTopWidth: 1, flexDirection: 'row', alignItems: 'center' },
  clockButton: { minHeight: 40, paddingHorizontal: 16, borderRadius: 14 },
  clockOutButton: { minHeight: 40, borderRadius: 14, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  quickGrid: { flexDirection: 'row', gap: 9 },
  quickAction: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 9, paddingVertical: 14, borderRadius: 18, borderWidth: 1 },
  quickIcon: { height: 36, width: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  quickImage: { width: 22, height: 22 },
  weekCard: { paddingBottom: 14 },
  weekSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  delta: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 8 },
  chart: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 17 },
  barGroup: { flex: 1, alignItems: 'center', gap: 7 },
  barTrack: { height: 82, width: '100%', borderRadius: 9, justifyContent: 'flex-end', overflow: 'hidden' },
  bar: { width: '100%', borderRadius: 9 },
  reminderCard: { borderWidth: 1, borderRadius: 18, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
  reminderIcon: { height: 38, width: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  checkButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  emptyReminder: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 15 },
  noteCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  noteIcon: { height: 38, width: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
