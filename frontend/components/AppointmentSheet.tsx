import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { Appointment, useAppStore } from '@/lib/store';
import { dateFromKey, formatDateKey } from '@/lib/date';
import { cancelLocalNotification, scheduleAppointmentNotification } from '@/lib/notifications';
import { Label, PrimaryButton, usePalette } from './ui';

const slotGroups = [
  { title: 'Morning', slots: ['09:00', '10:00', '11:00', '12:00'] },
  { title: 'Afternoon', slots: ['13:00', '14:00', '15:00', '16:00'] },
  { title: 'Evening', slots: ['17:00', '18:00', '19:00'] },
];

function toMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function formatTime(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  return `${hours % 12 || 12}:${`${minutes}`.padStart(2, '0')} ${suffix}`;
}

export function AppointmentSheet({ visible, onClose, editing }: {
  visible: boolean;
  onClose: () => void;
  editing?: Appointment | null;
}) {
  const c = usePalette();
  const appointments = useAppStore((state) => state.appointments);
  const addAppointment = useAppStore((state) => state.addAppointment);
  const updateAppointment = useAppStore((state) => state.updateAppointment);
  const notificationsEnabled = useAppStore((state) => state.notificationsEnabled);
  const setAppointmentNotification = useAppStore((state) => state.setAppointmentNotification);
  const [step, setStep] = useState<0 | 1>(0);
  const [selectedDate, setSelectedDate] = useState(editing?.date ?? formatDateKey(new Date()));
  const [selectedTime, setSelectedTime] = useState(editing?.start ?? '09:00');
  const [title, setTitle] = useState(editing?.title ?? '');
  const [provider, setProvider] = useState(editing?.provider ?? '');
  const [category, setCategory] = useState(editing?.category ?? 'Personal');
  const [duration, setDuration] = useState(editing?.durationMinutes ?? 30);
  const [error, setError] = useState('');
  const week = useMemo(() => {
    const selected = dateFromKey(selectedDate);
    const monday = new Date(selected);
    monday.setDate(selected.getDate() - ((selected.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return date;
    });
  }, [selectedDate]);
  const selected = useMemo(() => dateFromKey(selectedDate), [selectedDate]);

  const isSlotAvailable = (date: string, start: string, length: number) => {
    const startMinutes = toMinutes(start);
    const endMinutes = startMinutes + length;
    return !appointments.some((appointment) => {
      if (appointment.id === editing?.id || appointment.date !== date) return false;
      const appointmentStart = toMinutes(appointment.start);
      const appointmentEnd = appointmentStart + appointment.durationMinutes;
      return startMinutes < appointmentEnd && endMinutes > appointmentStart;
    });
  };

  const selectDate = (date: string) => {
    setSelectedDate(date);
    if (!selectedTime || !isSlotAvailable(date, selectedTime, duration)) {
      const nextAvailable = slotGroups.flatMap((group) => group.slots)
        .find((slot) => isSlotAvailable(date, slot, duration));
      setSelectedTime(nextAvailable ?? '');
    }
    setError('');
  };

  const shiftWeek = (offset: number) => {
    const next = dateFromKey(selectedDate);
    next.setDate(next.getDate() + offset * 7);
    selectDate(formatDateKey(next));
  };

  const close = () => {
    setStep(0);
    setError('');
    onClose();
  };

  const continueToDetails = () => {
    if (!selectedTime || !isSlotAvailable(selectedDate, selectedTime, duration)) {
      setError('That time is no longer available. Choose another appointment time.');
      return;
    }
    setError('');
    setStep(1);
  };

  const save = async () => {
    if (!title.trim() || !provider.trim()) {
      setError('Enter an appointment type and who it is with.');
      return;
    }
    if (!isSlotAvailable(selectedDate, selectedTime, duration)) {
      setStep(0);
      setError('That time is no longer available. Choose another appointment time.');
      return;
    }
    const appointment: Omit<Appointment, 'id'> = {
      title: title.trim(),
      provider: provider.trim(),
      category: category.trim() || 'Personal',
      date: selectedDate,
      start: selectedTime,
      durationMinutes: duration,
      color: editing?.color ?? c.accent,
    };
    const warnings: string[] = [];
    if (editing?.notificationId) {
      try {
        await cancelLocalNotification(editing.notificationId);
      } catch (error) {
        Alert.alert('Could not update appointment', `Its existing alert could not be cancelled: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
    }
    const appointmentId = editing
      ? (updateAppointment(editing.id, appointment), editing.id)
      : addAppointment(appointment);
    if (notificationsEnabled) {
      try {
        const result = await scheduleAppointmentNotification({ ...appointment, id: appointmentId });
        if (result.notificationId) setAppointmentNotification(appointmentId, result.notificationId);
        else if (result.reason) warnings.push(result.reason);
      } catch (error) {
        warnings.push(error instanceof Error ? error.message : String(error));
      }
    }
    close();
    if (warnings.length) Alert.alert('Appointment saved, but its alert could not be scheduled', warnings.join('\n'));
  };

  const inputStyle = [styles.input, { color: c.text, backgroundColor: c.elevated, borderColor: c.line }];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close appointment form" />
        <View style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.line }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View>
              <Label size={22} weight="extra">{step === 0 ? 'Select Date' : 'Appointment details'}</Label>
              <Label size={12} color={c.secondary} style={{ marginTop: 3 }}>
                {step === 0 ? 'Choose a date and time that works for you.' : 'Add a few details for your calendar.'}
              </Label>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={[styles.close, { backgroundColor: c.elevated }]}>
              <X size={18} color={c.text} />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {step === 0 ? (
              <>
                <View style={styles.monthHeader}>
                  <Label size={13} weight="bold">{selected.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Label>
                  <View style={styles.monthActions}>
                    <Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={() => shiftWeek(-1)} style={[styles.monthButton, { backgroundColor: c.elevated }]}>
                      <ChevronLeft size={16} color={c.text} />
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel="Next week" onPress={() => shiftWeek(1)} style={[styles.monthButton, { backgroundColor: c.elevated }]}>
                      <ChevronRight size={16} color={c.text} />
                    </Pressable>
                  </View>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateRow}>
                  {week.map((date) => {
                    const key = formatDateKey(date);
                    const active = selectedDate === key;
                    return (
                      <Pressable key={key} accessibilityRole="button" accessibilityLabel={date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
                        onPress={() => selectDate(key)}
                        style={[styles.dateChip, { backgroundColor: active ? c.accent : c.elevated, borderColor: active ? c.accent : c.line }]}>
                        <Label size={10} weight="semibold" color={active ? c.accentInk : c.secondary}>{date.toLocaleDateString('en-US', { weekday: 'short' })}</Label>
                        <Label size={15} weight="bold" color={active ? c.accentInk : c.text} style={{ marginTop: 4 }}>{date.getDate()}</Label>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {slotGroups.map((group) => (
                  <View key={group.title} style={styles.slotGroup}>
                    <Label size={12} weight="bold" style={{ marginBottom: 9 }}>{group.title}</Label>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.slotRow}>
                      {group.slots.map((slot) => {
                        const active = selectedTime === slot;
                        const available = isSlotAvailable(selectedDate, slot, duration);
                        return (
                          <Pressable key={slot} accessibilityRole="button" accessibilityLabel={`${formatTime(slot)}${available ? '' : ', unavailable'}`}
                            disabled={!available}
                            onPress={() => { setSelectedTime(slot); setError(''); }}
                            style={[styles.timeChip, { backgroundColor: active ? c.accent : c.elevated, borderColor: active ? c.accent : c.line, opacity: available ? 1 : 0.4 }]}>
                            <Label size={10} weight={active ? 'bold' : 'medium'} color={active ? c.accentInk : c.text}>{formatTime(slot)}</Label>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </View>
                ))}
              </>
            ) : (
              <>
                <View style={styles.field}>
                  <Label color={c.secondary} size={11} weight="bold" style={{ marginBottom: 7 }}>APPOINTMENT TYPE</Label>
                  <TextInput value={title} onChangeText={setTitle} placeholder="e.g. Consultation" placeholderTextColor={c.muted} style={inputStyle} />
                </View>
                <View style={styles.field}>
                  <Label color={c.secondary} size={11} weight="bold" style={{ marginBottom: 7 }}>WITH</Label>
                  <TextInput value={provider} onChangeText={setProvider} placeholder="e.g. Dr. Taylor Morgan" placeholderTextColor={c.muted} style={inputStyle} />
                </View>
                <View style={styles.field}>
                  <Label color={c.secondary} size={11} weight="bold" style={{ marginBottom: 7 }}>CATEGORY</Label>
                  <TextInput value={category} onChangeText={setCategory} placeholder="Personal, work, or other" placeholderTextColor={c.muted} style={inputStyle} />
                </View>
                <View style={styles.field}>
                  <Label color={c.secondary} size={11} weight="bold" style={{ marginBottom: 9 }}>DURATION</Label>
                  <View style={styles.durationRow}>
                    {[30, 60, 90].map((minutes) => (
                      <Pressable key={minutes} onPress={() => setDuration(minutes)}
                        style={[styles.durationChip, { backgroundColor: duration === minutes ? c.accent : c.elevated, borderColor: duration === minutes ? c.accent : c.line }]}>
                        <Label size={10} weight="bold" color={duration === minutes ? c.accentInk : c.secondary}>{minutes} min</Label>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <View style={[styles.selectionSummary, { backgroundColor: c.elevated, borderColor: c.line }]}>
                  <Label size={11} weight="bold">{selected.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Label>
                  <Label size={11} color={c.secondary} style={{ marginTop: 3 }}>{formatTime(selectedTime)} · {duration} minutes</Label>
                </View>
              </>
            )}
            {error ? <Label color={c.coral} size={11} style={{ marginTop: 12, marginBottom: 8 }}>{error}</Label> : null}
            {step === 0 ? (
              <PrimaryButton title="Continue" onPress={continueToDetails} icon={false} style={{ marginTop: 17, marginBottom: 14 }} />
            ) : (
              <View style={styles.footerActions}>
                <Pressable accessibilityRole="button" onPress={() => { setError(''); setStep(0); }} style={[styles.backButton, { backgroundColor: c.elevated }]}>
                  <Label size={11} weight="bold">Back</Label>
                </Pressable>
                <PrimaryButton title={editing ? 'Save changes' : 'Confirm appointment'} onPress={save} icon={false} style={{ flex: 1 }} />
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.54)' },
  sheet: { width: '100%', maxHeight: '94%', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, paddingHorizontal: 22, paddingBottom: 24 },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', backgroundColor: '#738078', marginTop: 10, marginBottom: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  close: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  monthActions: { flexDirection: 'row', gap: 7 },
  monthButton: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dateRow: { gap: 6, paddingBottom: 4 },
  dateChip: { width: 40, minHeight: 62, borderWidth: 1, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  slotGroup: { marginTop: 16 },
  slotRow: { gap: 8, paddingBottom: 2 },
  timeChip: { minWidth: 77, minHeight: 37, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  field: { marginBottom: 15, width: '100%', minWidth: 0 },
  input: { width: '100%', maxWidth: '100%', minWidth: 0, borderWidth: 1, minHeight: 47, borderRadius: 14, paddingHorizontal: 14, fontFamily: 'Manrope_500Medium', fontSize: 13 },
  durationRow: { flexDirection: 'row', gap: 8 },
  durationChip: { minHeight: 38, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15 },
  selectionSummary: { padding: 13, borderRadius: 14, borderWidth: 1, marginBottom: 5 },
  footerActions: { flexDirection: 'row', gap: 9, marginTop: 12, marginBottom: 12 },
  backButton: { minHeight: 48, borderRadius: 16, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center' },
});
