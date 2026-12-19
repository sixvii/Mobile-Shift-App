import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Bell, X } from 'lucide-react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { NewItem, ReminderRepeat, Shift, ShiftRepeat, useAppStore } from '@/lib/store';
import { usePalette } from '@/lib/theme';
import { dateFromKey, formatDateKey, shiftDateKey } from '@/lib/date';
import { cancelLocalNotification, scheduleBillNotification, scheduleReminderNotification, scheduleShiftNotification } from '@/lib/notifications';
import { getShiftRepeatDates } from '@/lib/shifts';
import { getCountry } from '@/lib/countries';
import { Label, PrimaryButton } from './ui';

export type ItemKind = 'shift' | 'income' | 'expense' | 'reminder' | 'record';

const labels: Record<ItemKind, { title: string; subtitle: string; primary: string }> = {
  shift: { title: 'Add a shift', subtitle: 'Keep your week in sync.', primary: 'Save shift' },
  income: { title: 'Add income', subtitle: 'Track every dollar coming in.', primary: 'Save income' },
  expense: { title: 'Add an expense', subtitle: 'Stay close to where it goes.', primary: 'Save expense' },
  reminder: { title: 'New reminder', subtitle: 'Give future you a gentle nudge.', primary: 'Save reminder' },
  record: { title: 'Add a record', subtitle: 'Keep important things close.', primary: 'Save record' },
};
const repeatOptions: { value: ShiftRepeat; label: string }[] = [
  { value: 'none', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: '2 weeks' },
  { value: 'rotation', label: '2 on · 2 off' },
];
const transactionRepeatOptions = [
  { value: 'none', label: 'Never' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
] as const;

function getShiftInterval(date: string, start: string, end: string) {
  const [startHour, startMinute] = start.split(':').map(Number);
  const [endHour, endMinute] = end.split(':').map(Number);
  const startAt = dateFromKey(date);
  startAt.setHours(startHour, startMinute, 0, 0);
  const endAt = dateFromKey(date);
  endAt.setHours(endHour, endMinute, 0, 0);
  if (endAt <= startAt) endAt.setDate(endAt.getDate() + 1);
  return { start: startAt.getTime(), end: endAt.getTime() };
}

export function ItemSheet({ visible, kind, onClose, editingShift, onDelete }: {
  visible: boolean;
  kind: ItemKind;
  onClose: () => void;
  editingShift?: Shift | null;
  onDelete?: () => void;
}) {
  const c = usePalette();
  const countryCode = useAppStore((state) => state.countryCode);
  const currencyCode = getCountry(countryCode).currency;
  const addItem = useAppStore((state) => state.addItem);
  const updateShift = useAppStore((state) => state.updateShift);
  const deleteShift = useAppStore((state) => state.deleteShift);
  const notificationsEnabled = useAppStore((state) => state.notificationsEnabled);
  const setShiftNotification = useAppStore((state) => state.setShiftNotification);
  const setReminderNotification = useAppStore((state) => state.setReminderNotification);
  const setTransactionNotification = useAppStore((state) => state.setTransactionNotification);
  const jobs = useAppStore((state) => state.jobs);
  const shifts = useAppStore((state) => state.shifts);
  const [title, setTitle] = useState(editingShift?.title ?? '');
  const [detail, setDetail] = useState(editingShift?.employer ?? '');
  const [amount, setAmount] = useState(editingShift ? `${editingShift.hourlyRate}` : '');
  const [date, setDate] = useState(editingShift?.date ?? formatDateKey(new Date()));
  const [start, setStart] = useState(editingShift?.start ?? '09:00');
  const [end, setEnd] = useState(editingShift?.end ?? '17:00');
  const [breakMinutes, setBreakMinutes] = useState(`${editingShift?.breakMinutes ?? 30}`);
  const [repeat, setRepeat] = useState<ShiftRepeat>(editingShift?.repeat ?? 'none');
  const [repeatCount, setRepeatCount] = useState(8);
  const [applyToSeries, setApplyToSeries] = useState(Boolean(editingShift?.seriesId));
  const [reminderDate, setReminderDate] = useState(formatDateKey(new Date()));
  const [reminderTime, setReminderTime] = useState(() => {
    const nextHour = new Date(Date.now() + 60 * 60_000);
    return `${`${nextHour.getHours()}`.padStart(2, '0')}:${`${nextHour.getMinutes()}`.padStart(2, '0')}`;
  });
  const [reminderRepeat, setReminderRepeat] = useState<ReminderRepeat>('none');
  const [transactionRepeat, setTransactionRepeat] = useState<'none' | 'weekly' | 'monthly'>('none');
  const [transactionRepeatCount, setTransactionRepeatCount] = useState(12);
  const [billReminder, setBillReminder] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const translateY = useSharedValue(0);

  const reset = () => {
    setTitle('');
    setDetail('');
    setAmount('');
    setDate(formatDateKey(new Date()));
    setStart('09:00');
    setEnd('17:00');
    setBreakMinutes('30');
    setRepeat('none');
    setRepeatCount(8);
    setApplyToSeries(false);
    setReminderDate(formatDateKey(new Date()));
    setReminderTime('09:00');
    setReminderRepeat('none');
    setTransactionRepeat('none');
    setTransactionRepeatCount(12);
    setBillReminder(false);
    setIsSaving(false);
    setError('');
    setConfirmDelete(false);
  };
  const close = () => {
    translateY.value = 0;
    reset();
    onClose();
  };
  const dragGesture = Gesture.Pan()
    .onUpdate((event) => {
      translateY.value = Math.max(0, event.translationY);
    })
    .onEnd((event) => {
      if (event.translationY > 120 || event.velocityY > 1000) {
        scheduleOnRN(close);
      } else {
        translateY.value = withSpring(0, { damping: 22, stiffness: 220 });
      }
    });
  const animatedSheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));
  const submit = async () => {
    if (isSaving) return;
    const parsedAmount = Number(amount);
    if (!title.trim()) {
      setError(kind === 'shift' ? 'Add a shift name to continue.' : 'Add a name to continue.');
      return;
    }
    if (kind === 'shift' && (
      !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || Number.isNaN(new Date(`${date}T12:00:00`).getTime())
      || formatDateKey(new Date(`${date}T12:00:00`)) !== date
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(start)
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end)
      || start === end
    )) {
      setError('Use a valid date (YYYY-MM-DD) and 24-hour times (HH:MM).');
      return;
    }
    if (kind === 'shift' && amount.trim() && (!Number.isFinite(Number(amount)) || Number(amount) <= 0)) {
      setError('Enter an hourly rate greater than zero, or leave it blank.');
      return;
    }
    if (kind === 'shift' && (!/^\d+$/.test(breakMinutes) || Number(breakMinutes) > 240)) {
      setError('Break length must be between 0 and 240 minutes.');
      return;
    }
    if ((kind === 'income' || kind === 'expense') && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if ((kind === 'income' || kind === 'expense') && (
      !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || Number.isNaN(new Date(`${date}T12:00:00`).getTime())
      || formatDateKey(new Date(`${date}T12:00:00`)) !== date
    )) {
      setError('Enter a valid transaction date.');
      return;
    }
    if (kind === 'reminder' && (
      !/^\d{4}-\d{2}-\d{2}$/.test(reminderDate)
      || Number.isNaN(new Date(`${reminderDate}T12:00:00`).getTime())
      || formatDateKey(new Date(`${reminderDate}T12:00:00`)) !== reminderDate
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)
    )) {
      setError('Enter a valid reminder date and time.');
      return;
    }
    if (kind === 'shift') {
      const dateOffset = editingShift
        ? Math.round((dateFromKey(date).getTime() - dateFromKey(editingShift.date).getTime()) / 86_400_000)
        : 0;
      const candidateDates = editingShift
        ? applyToSeries && editingShift.seriesId
          ? shifts.filter((shift) => shift.seriesId === editingShift.seriesId && shift.date >= editingShift.date)
            .map((shift) => shiftDateKey(dateFromKey(shift.date), dateOffset))
          : [date]
        : getShiftRepeatDates(date, repeat, repeatCount);
      const conflictingShift = candidateDates.flatMap((candidateDate) =>
        shifts.filter((shift) => {
          if (shift.status === 'completed') return false;
          if (editingShift && (
            shift.id === editingShift.id ||
            (applyToSeries && editingShift.seriesId && shift.seriesId === editingShift.seriesId && shift.date >= editingShift.date)
          )) return false;
          const candidate = getShiftInterval(candidateDate, start, end);
          const existing = getShiftInterval(shift.date, shift.start, shift.end);
          return candidate.start < existing.end && candidate.end > existing.start;
        }),
      )[0];
      if (conflictingShift) {
        setError(`This overlaps with ${conflictingShift.title} on ${conflictingShift.date}.`);
        return;
      }
    }
    setIsSaving(true);
    try {
    const warnings: string[] = [];
    const cancelShiftAlerts = async (targets: Shift[]) => {
      const cancelled: Shift[] = [];
      for (const shift of targets) {
        if (!shift.notificationId) continue;
        try {
          await cancelLocalNotification(shift.notificationId);
          setShiftNotification(shift.id, undefined);
          cancelled.push(shift);
        } catch (scheduleError) {
          warnings.push(scheduleError instanceof Error ? scheduleError.message : String(scheduleError));
        }
      }
      return cancelled;
    };
    const scheduleShiftAlerts = async (targets: Shift[]) => {
      if (!notificationsEnabled) return;
      for (const shift of targets) {
        try {
          const result = await scheduleShiftNotification(shift);
          if (result.notificationId) setShiftNotification(shift.id, result.notificationId);
          else if (result.reason) warnings.push(`${shift.title}: ${result.reason}`);
        } catch (scheduleError) {
          warnings.push(scheduleError instanceof Error ? scheduleError.message : String(scheduleError));
        }
      }
    };

    if (kind === 'shift' && editingShift) {
      const currentShifts = useAppStore.getState().shifts.filter((shift) =>
        shift.id === editingShift.id ||
        (applyToSeries && editingShift.seriesId && shift.seriesId === editingShift.seriesId && shift.date >= editingShift.date),
      );
      const cancelledShifts = await cancelShiftAlerts(currentShifts);
      if (warnings.length) {
        const cancellationWarnings = warnings.splice(0);
        await scheduleShiftAlerts(cancelledShifts);
        throw new Error(`Could not safely update shift alerts: ${[...cancellationWarnings, ...warnings].join('\n')}`);
      }
      updateShift(editingShift.id, {
        title: title.trim(),
        employer: detail.trim() || 'Independent',
        date,
        start,
        end,
        hourlyRate: amount.trim() ? Number(amount) : editingShift.hourlyRate,
        breakMinutes: Number(breakMinutes),
      }, applyToSeries);
      const updatedShifts = useAppStore.getState().shifts.filter((shift) =>
        shift.id === editingShift.id ||
        (applyToSeries && editingShift.seriesId && shift.seriesId === editingShift.seriesId && shift.date >= date),
      );
      await scheduleShiftAlerts(updatedShifts);
    } else if (kind === 'shift') {
      const item: NewItem = {
        kind,
        title: title.trim(),
        detail: detail.trim(),
        date,
        start,
        end,
        amount: amount.trim() ? Number(amount) : undefined,
        breakMinutes: Number(breakMinutes),
        repeat,
        repeatCount,
      };
      const seriesId = addItem(item);
      const addedShifts = useAppStore.getState().shifts.filter((shift) => shift.id === seriesId || shift.seriesId === seriesId);
      await scheduleShiftAlerts(addedShifts);
    } else if (kind === 'income' || kind === 'expense') {
      const item: NewItem = {
        kind,
        title: title.trim(),
        detail: detail.trim(),
        amount: parsedAmount,
        date,
        repeat: transactionRepeat,
        repeatCount: transactionRepeatCount,
        isBill: kind === 'expense' && billReminder,
      };
      const transactionId = addItem(item);
      if (kind === 'expense' && billReminder && notificationsEnabled) {
        const billTransactions = useAppStore.getState().transactions.filter((transaction) =>
          transaction.id === transactionId || transaction.seriesId === transactionId,
        );
        for (const transaction of billTransactions) {
          try {
            const result = await scheduleBillNotification(transaction);
            if (result.notificationId) setTransactionNotification(transaction.id, result.notificationId);
            else if (result.reason) warnings.push(`${transaction.title}: ${result.reason}`);
          } catch (scheduleError) {
            warnings.push(scheduleError instanceof Error ? scheduleError.message : String(scheduleError));
          }
        }
      }
    } else if (kind === 'reminder') {
      const dueAt = new Date(`${reminderDate}T${reminderTime}:00`);
      const time = `${dueAt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · ${dueAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
      const reminderId = addItem({
        kind,
        title: title.trim(),
        detail: time,
        dueAt: dueAt.toISOString(),
        repeat: reminderRepeat,
      });
      if (notificationsEnabled) {
        try {
          const reminder = useAppStore.getState().reminders.find((item) => item.id === reminderId);
          if (reminder) {
            const result = await scheduleReminderNotification(reminder);
            if (result.notificationId) setReminderNotification(reminderId, result.notificationId);
            else if (result.reason) warnings.push(result.reason);
          }
        } catch (scheduleError) {
          warnings.push(scheduleError instanceof Error ? scheduleError.message : String(scheduleError));
        }
      }
    } else {
      addItem({ kind, title: title.trim(), detail: detail.trim() });
    }
    close();
    if (warnings.length) Alert.alert('Saved, but some alerts could not be scheduled', warnings.join('\n'));
    } catch (saveError) {
      Alert.alert('Could not save', saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const inputStyle = [styles.input, { color: c.text, backgroundColor: c.elevated, borderColor: c.line }];
  const fieldLabel = (label: string) => <Label color={c.secondary} size={11} weight="bold" style={{ marginBottom: 7 }}>{label.toUpperCase()}</Label>;
  const heading = editingShift ? 'Edit shift' : labels[kind].title;
  const primaryLabel = editingShift ? 'Save changes' : labels[kind].primary;

  const removeShift = async () => {
    if (!editingShift) return;
    const state = useAppStore.getState();
    const affected = state.shifts.filter((shift) =>
      shift.id === editingShift.id ||
      (applyToSeries && editingShift.seriesId && shift.seriesId === editingShift.seriesId && shift.date >= editingShift.date),
    );
    const warnings: string[] = [];
    const cancelled: Shift[] = [];
    for (const shift of affected) {
      if (!shift.notificationId) continue;
      try {
        await cancelLocalNotification(shift.notificationId);
        state.setShiftNotification(shift.id, undefined);
        cancelled.push(shift);
      } catch (deleteError) {
        warnings.push(deleteError instanceof Error ? deleteError.message : String(deleteError));
      }
    }
    if (warnings.length) {
      if (notificationsEnabled) {
        for (const shift of cancelled) {
          try {
            const result = await scheduleShiftNotification(shift);
            if (result.notificationId) state.setShiftNotification(shift.id, result.notificationId);
            else if (result.reason) warnings.push(`${shift.title}: ${result.reason}`);
          } catch (scheduleError) {
            warnings.push(scheduleError instanceof Error ? scheduleError.message : String(scheduleError));
          }
        }
      }
      Alert.alert('Could not delete shift', `Some alerts could not be cancelled:\n${warnings.join('\n')}`);
      return;
    }
    deleteShift(editingShift.id, applyToSeries);
    onDelete?.();
    close();
    if (warnings.length) Alert.alert('Shift deleted, but an alert could not be cancelled', warnings.join('\n'));
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <GestureHandlerRootView style={styles.modalRoot}>
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close form" />
          <Animated.View style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.line }, animatedSheetStyle]}>
            {kind === 'shift' ? (
              <GestureDetector gesture={dragGesture}>
                <View style={styles.handleArea} accessible accessibilityLabel="Drag down to close shift form">
                  <View style={styles.handle} />
                </View>
              </GestureDetector>
            ) : <View style={styles.handleArea}><View style={styles.handle} /></View>}
            <View style={styles.header}>
              <View>
                <Label size={22} weight="extra">{heading}</Label>
                <Label size={12} color={c.secondary} style={{ marginTop: 3 }}>{labels[kind].subtitle}</Label>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={[styles.close, { backgroundColor: c.elevated }]}>
                <X size={18} color={c.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={styles.field}>
                {fieldLabel(kind === 'shift' ? 'Shift name' : kind === 'reminder' ? 'What do you need to remember?' : kind === 'record' ? 'Record name' : 'Description')}
                <TextInput value={title} onChangeText={setTitle} placeholder={kind === 'shift' ? 'e.g. Morning shift' : kind === 'reminder' ? 'e.g. Pay electricity bill' : kind === 'record' ? 'e.g. Employment contract' : 'e.g. Weekly groceries'} placeholderTextColor={c.muted} style={inputStyle} />
              </View>
              {kind === 'shift' ? (
                <>
                  <View style={styles.field}>
                    {fieldLabel('Employer / client')}
                    <TextInput value={detail} onChangeText={setDetail} placeholder="e.g. Juniper & Co." placeholderTextColor={c.muted} style={inputStyle} />
                  </View>
                  {jobs.length > 0 ? (
                    <View style={styles.savedJobs}>
                      {fieldLabel('Saved jobs')}
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.savedJobList}>
                        {jobs.map((job) => (
                          <Pressable key={job.id} accessibilityRole="button" onPress={() => {
                            setDetail(job.employer);
                            setAmount(`${job.payType === 'hourly' ? job.payRate : job.payRate / 2080}`);
                          }} style={[styles.savedJob, { backgroundColor: c.elevated, borderColor: c.line }]}>
                            <Label size={10} weight="bold">{job.title}</Label>
                            <Label size={9} color={c.secondary} style={{ marginTop: 2 }}>{job.employer}</Label>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </View>
                  ) : null}
                  <View style={styles.twoFields}>
                    <View style={[styles.field, { flex: 1 }]}>{fieldLabel('Date')}<TextInput value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} style={inputStyle} /></View>
                    <View style={[styles.field, { flex: 1 }]}>{fieldLabel(`Hourly rate · ${currencyCode}/hr`)}<TextInput value={amount} onChangeText={setAmount} placeholder="0.00" keyboardType="decimal-pad" placeholderTextColor={c.muted} style={inputStyle} /></View>
                  </View>
                  <View style={styles.twoFields}>
                    <View style={[styles.field, { flex: 1 }]}>{fieldLabel('Starts')}<TextInput value={start} onChangeText={setStart} placeholder="09:00" placeholderTextColor={c.muted} style={inputStyle} /></View>
                    <View style={[styles.field, { flex: 1 }]}>{fieldLabel('Ends')}<TextInput value={end} onChangeText={setEnd} placeholder="17:00" placeholderTextColor={c.muted} style={inputStyle} /></View>
                  </View>
                  <View style={styles.field}>
                    {fieldLabel('Break · minutes')}
                    <TextInput value={breakMinutes} onChangeText={setBreakMinutes} placeholder="30" keyboardType="number-pad" placeholderTextColor={c.muted} style={inputStyle} />
                  </View>
                  {!editingShift ? (
                    <>
                      <View style={styles.field}>
                        {fieldLabel('Repeats')}
                        <View style={styles.repeatOptions}>
                          {repeatOptions.map((option) => (
                            <Pressable key={option.value} onPress={() => setRepeat(option.value)}
                              style={[styles.repeatOption, { backgroundColor: repeat === option.value ? c.accent : c.elevated, borderColor: repeat === option.value ? c.accent : c.line }]}>
                              <Label size={9} weight="bold" color={repeat === option.value ? c.accentInk : c.secondary}>{option.label}</Label>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                      {repeat !== 'none' ? (
                        <View style={styles.field}>
                          {fieldLabel(repeat === 'rotation' ? 'Rotation cycles' : 'Number of shifts')}
                          <View style={styles.repeatOptions}>
                            {[4, 8, 12].map((count) => (
                              <Pressable key={count} onPress={() => setRepeatCount(count)}
                                style={[styles.repeatOption, { backgroundColor: repeatCount === count ? c.accent : c.elevated, borderColor: repeatCount === count ? c.accent : c.line }]}>
                                <Label size={9} weight="bold" color={repeatCount === count ? c.accentInk : c.secondary}>{count}</Label>
                              </Pressable>
                            ))}
                          </View>
                        </View>
                      ) : null}
                    </>
                  ) : null}
                  {editingShift?.seriesId ? (
                    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: applyToSeries }} onPress={() => setApplyToSeries((value) => !value)} style={styles.seriesToggle}>
                      <View style={[styles.seriesCheck, { borderColor: applyToSeries ? c.accent : c.line, backgroundColor: applyToSeries ? c.accent : 'transparent' }]}>
                        {applyToSeries ? <Label color={c.accentInk} size={11} weight="extra">✓</Label> : null}
                      </View>
                      <Label size={11} color={c.secondary}>Apply changes to this and future shifts</Label>
                    </Pressable>
                  ) : null}
                </>
              ) : null}
              {(kind === 'expense' || kind === 'income') ? (
                <>
                  <View style={styles.field}>{fieldLabel('Category')}<TextInput value={detail} onChangeText={setDetail} placeholder={kind === 'income' ? 'e.g. Paycheck, freelance' : 'e.g. Food, transport'} placeholderTextColor={c.muted} style={inputStyle} /></View>
                  <View style={styles.field}>{fieldLabel(`Amount · ${currencyCode}`)}<TextInput value={amount} onChangeText={setAmount} placeholder="0.00" keyboardType="decimal-pad" placeholderTextColor={c.muted} style={inputStyle} /></View>
                  <View style={styles.field}>
                    {fieldLabel(kind === 'income' ? 'Pay date' : 'Expense date')}
                    <TextInput value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} style={inputStyle} />
                  </View>
                  <View style={styles.field}>
                    {fieldLabel('Repeats')}
                    <View style={styles.repeatOptions}>
                      {transactionRepeatOptions.map((option) => (
                        <Pressable key={option.value} onPress={() => setTransactionRepeat(option.value)}
                          style={[styles.repeatOption, { backgroundColor: transactionRepeat === option.value ? c.accent : c.elevated, borderColor: transactionRepeat === option.value ? c.accent : c.line }]}>
                          <Label size={9} weight="bold" color={transactionRepeat === option.value ? c.accentInk : c.secondary}>{option.label}</Label>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                  {transactionRepeat !== 'none' ? (
                    <View style={styles.field}>
                      {fieldLabel('Number of transactions')}
                      <View style={styles.repeatOptions}>
                        {[3, 6, 12].map((count) => (
                          <Pressable key={count} onPress={() => setTransactionRepeatCount(count)}
                            style={[styles.repeatOption, { backgroundColor: transactionRepeatCount === count ? c.accent : c.elevated, borderColor: transactionRepeatCount === count ? c.accent : c.line }]}>
                            <Label size={9} weight="bold" color={transactionRepeatCount === count ? c.accentInk : c.secondary}>{count}</Label>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  ) : null}
                  {kind === 'expense' ? (
                    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: billReminder }} onPress={() => setBillReminder((value) => !value)}
                      style={[styles.billReminder, { backgroundColor: c.elevated, borderColor: billReminder ? c.accent : c.line }]}>
                      <Bell size={15} color={billReminder ? c.accent : c.secondary} />
                      <View style={{ flex: 1 }}>
                        <Label size={10} weight="bold">Remind me on the due date</Label>
                        <Label size={9} color={c.secondary} style={{ marginTop: 2 }}>A local alert at 9:00 AM, including recurring dates</Label>
                      </View>
                      <View style={[styles.billCheck, { backgroundColor: billReminder ? c.accent : 'transparent', borderColor: billReminder ? c.accent : c.line }]}>
                        {billReminder ? <Label size={9} weight="bold" color={c.accentInk}>✓</Label> : null}
                      </View>
                    </Pressable>
                  ) : null}
                  {kind === 'expense' && billReminder && !notificationsEnabled ? (
                    <Label color={c.muted} size={9} style={{ marginBottom: 10 }}>Enable notifications in Profile to receive bill alerts.</Label>
                  ) : null}
                </>
              ) : null}
              {kind === 'reminder' ? (
                <>
                  <View style={styles.twoFields}>
                    <View style={[styles.field, { flex: 1 }]}>{fieldLabel('Date')}<TextInput value={reminderDate} onChangeText={setReminderDate} placeholder="YYYY-MM-DD" placeholderTextColor={c.muted} style={inputStyle} /></View>
                    <View style={[styles.field, { flex: 1 }]}>{fieldLabel('Time')}<TextInput value={reminderTime} onChangeText={setReminderTime} placeholder="09:00" placeholderTextColor={c.muted} style={inputStyle} /></View>
                  </View>
                  <View style={styles.field}>
                    {fieldLabel('Repeats')}
                    <View style={styles.repeatOptions}>
                      {(['none', 'daily', 'weekly', 'monthly'] as const).map((value) => (
                        <Pressable key={value} onPress={() => setReminderRepeat(value)}
                          style={[styles.repeatOption, { backgroundColor: reminderRepeat === value ? c.accent : c.elevated, borderColor: reminderRepeat === value ? c.accent : c.line }]}>
                          <Label size={9} weight="bold" color={reminderRepeat === value ? c.accentInk : c.secondary}>
                            {value === 'none' ? 'Once' : value[0].toUpperCase() + value.slice(1)}
                          </Label>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                  {!notificationsEnabled ? <Label color={c.muted} size={10} style={{ marginBottom: 12 }}>Alerts are off. Enable notifications in Profile to receive reminders.</Label> : null}
                </>
              ) : null}
              {kind === 'record' ? (
                <View style={styles.field}>{fieldLabel('Category')}<TextInput value={detail} onChangeText={setDetail} placeholder="e.g. Employment, Payslips" placeholderTextColor={c.muted} style={inputStyle} /></View>
              ) : null}
              {error ? <Label color={c.coral} size={12} style={{ marginBottom: 12 }}>{error}</Label> : null}
              <PrimaryButton title={isSaving ? 'Saving…' : primaryLabel} onPress={() => void submit()} icon={false} disabled={isSaving} style={{ marginBottom: editingShift ? 14 : 12 }} />
              {editingShift ? (
                confirmDelete ? (
                  <View style={styles.deleteConfirmation}>
                    <Label size={11} color={c.secondary} style={{ flex: 1 }}>Remove this shift from your schedule?</Label>
                    <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(false)} style={[styles.deleteAction, { backgroundColor: c.elevated }]}>
                      <Label size={10} weight="bold">Keep</Label>
                    </Pressable>
                    <Pressable accessibilityRole="button" onPress={removeShift} style={[styles.deleteAction, { backgroundColor: c.coral }]}>
                      <Label size={10} weight="bold" color={c.accentInk}>Delete</Label>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} style={styles.deleteButton}>
                    <Label color={c.coral} size={12} weight="bold">Delete shift</Label>
                  </Pressable>
                )
              ) : null}
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.54)' },
  sheet: { width: '100%', maxHeight: '90%', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, paddingHorizontal: 22, paddingBottom: 24 },
  handleArea: { width: '100%', height: 38, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#738078' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 21 },
  close: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  field: { marginBottom: 15, width: '100%', minWidth: 0 },
  twoFields: { flexDirection: 'row', gap: 12, width: '100%', minWidth: 0 },
  savedJobs: { marginBottom: 15 },
  savedJobList: { gap: 8 },
  savedJob: { minWidth: 130, borderWidth: 1, borderRadius: 13, paddingVertical: 9, paddingHorizontal: 11 },
  repeatOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  repeatOption: { minHeight: 34, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11 },
  billReminder: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderWidth: 1, borderRadius: 13, marginBottom: 12 },
  billCheck: { width: 20, height: 20, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  seriesToggle: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7, marginBottom: 13 },
  seriesCheck: { width: 19, height: 19, borderWidth: 1, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  input: { width: '100%', minWidth: 0, borderWidth: 1, minHeight: 48, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Manrope_500Medium', fontSize: 13 },
  deleteButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  deleteConfirmation: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 },
  deleteAction: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 11 },
});
