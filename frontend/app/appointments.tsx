import { useMemo, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { CalendarClock, CalendarDays, ChevronLeft, ChevronRight, Plus, UserRound, X } from 'lucide-react-native';
import { AppointmentSheet } from '@/components/AppointmentSheet';
import { IconButton, Label, Page, ScreenTitle, SectionTitle, usePalette } from '@/components/ui';
import { dateFromKey, formatDateKey } from '@/lib/date';
import { cancelLocalNotification } from '@/lib/notifications';
import { Appointment, useAppStore } from '@/lib/store';

const DAY_START_HOUR = 8;
const DAY_END_HOUR = 21;
const HOUR_HEIGHT = 100;

function getWeek(dateKey: string) {
  const monday = dateFromKey(dateKey);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });
}

function formatHour(hour: number) {
  return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
}

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
}

function AppointmentCard({ appointment, top, confirmCancel, onReschedule, onCancel, onKeep, onConfirmCancel }: {
  appointment: Appointment;
  top: number;
  confirmCancel: boolean;
  onReschedule: () => void;
  onCancel: () => void;
  onKeep: () => void;
  onConfirmCancel: () => void;
}) {
  const c = usePalette();
  return (
    <View style={[styles.appointmentCard, { top, minHeight: 92, backgroundColor: c.surface, borderColor: c.line }]}>
      <View style={styles.cardHeading}>
        <View style={[styles.avatar, { backgroundColor: c.elevated }]}>
          <Label size={10} weight="bold" color={c.accent}>{initials(appointment.provider)}</Label>
        </View>
        <View style={{ flex: 1 }}>
          <Label size={11} weight="bold" numberOfLines={1}>{appointment.provider}</Label>
          <Label size={10} color={c.secondary} style={{ marginTop: 2 }} numberOfLines={1}>{appointment.title}</Label>
        </View>
        <Label size={10} weight="bold" color={c.accent}>{appointment.start}</Label>
      </View>
      <View style={styles.cardMeta}>
        <View style={[styles.categoryTag, { backgroundColor: c.elevated }]}>
          <Label size={9} weight="semibold" color={c.secondary}>{appointment.category}</Label>
        </View>
        <View style={styles.duration}>
          <CalendarClock size={12} color={c.muted} />
          <Label size={9} color={c.secondary}>{appointment.durationMinutes} minutes</Label>
        </View>
      </View>
      {confirmCancel ? (
        <View style={[styles.confirmation, { borderTopColor: c.line }]}>
          <Label size={9} color={c.secondary} style={{ flex: 1 }}>Cancel this appointment?</Label>
          <Pressable accessibilityRole="button" onPress={onKeep} style={[styles.actionButton, { backgroundColor: c.elevated }]}>
            <Label size={9} weight="bold">Keep</Label>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onConfirmCancel} style={[styles.actionButton, { backgroundColor: c.coral }]}>
            <Label size={9} weight="bold" color={c.accentInk}>Cancel</Label>
          </Pressable>
        </View>
      ) : (
        <View style={styles.cardActions}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Reschedule ${appointment.title}`} onPress={onReschedule} style={[styles.textAction, { backgroundColor: c.elevated }]}>
            <CalendarDays size={12} color={c.accent} />
            <Label size={9} weight="bold">Reschedule</Label>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Cancel ${appointment.title}`} onPress={onCancel} style={[styles.textAction, { backgroundColor: c.elevated }]}>
            <X size={12} color={c.coral} />
            <Label size={9} weight="bold" color={c.coral}>Cancel</Label>
          </Pressable>
        </View>
      )}
    </View>
  );
}

export default function AppointmentsScreen() {
  const c = usePalette();
  const [selectedDate, setSelectedDate] = useState(formatDateKey(new Date()));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const appointments = useAppStore((state) => state.appointments);
  const cancelAppointment = useAppStore((state) => state.cancelAppointment);
  const week = useMemo(() => getWeek(selectedDate), [selectedDate]);
  const selected = dateFromKey(selectedDate);
  const dayAppointments = appointments
    .filter((appointment) => appointment.date === selectedDate)
    .sort((a, b) => a.start.localeCompare(b.start));

  const shiftWeek = (offset: number) => {
    const next = dateFromKey(selectedDate);
    next.setDate(next.getDate() + offset * 7);
    setSelectedDate(formatDateKey(next));
    setConfirmCancelId(null);
  };

  const openNewAppointment = () => {
    setEditing(null);
    setSheetOpen(true);
  };

  const closeSheet = () => {
    setSheetOpen(false);
    setEditing(null);
  };

  const confirmCancel = async (id: string) => {
    const appointment = appointments.find((item) => item.id === id);
    if (appointment?.notificationId) {
      try {
        await cancelLocalNotification(appointment.notificationId);
      } catch (error) {
        Alert.alert('Could not cancel appointment', `Its notification could not be cancelled: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
    }
    cancelAppointment(id);
    setConfirmCancelId(null);
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle
          title="Appointments"
          action={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Book an appointment"
              hitSlop={8}
              onPress={openNewAppointment}
              style={({ pressed }) => ({ width: 42, height: 42, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
              <Image source={require('../assets/icons/plus.png')} resizeMode="contain" style={{ width: 22, height: 22, tintColor: c.text }} />
            </Pressable>
          }
        />

        <View style={styles.dateHeader}>
          <View style={{ flex: 1 }}>
            <Label size={11} color={c.secondary} weight="semibold">{selected.toLocaleDateString('en-US', { month: 'long' }).toUpperCase()}</Label>
            <View style={styles.dateTitle}>
              <Label size={42} weight="extra" style={{ letterSpacing: -1.5 }}>{selected.getDate()}</Label>
              <Label size={13} color={c.secondary} weight="semibold">{selected.toLocaleDateString('en-US', { weekday: 'long' })}</Label>
            </View>
          </View>
          <View style={styles.weekActions}>
            <IconButton icon={ChevronLeft} label="Previous week" size={36} onPress={() => shiftWeek(-1)} />
            <IconButton icon={ChevronRight} label="Next week" size={36} onPress={() => shiftWeek(1)} />
          </View>
        </View>

        <View style={styles.dateStrip}>
          {week.map((date) => {
            const key = formatDateKey(date);
            const active = selectedDate === key;
            const hasAppointment = appointments.some((appointment) => appointment.date === key);
            return (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
                onPress={() => { setSelectedDate(key); setConfirmCancelId(null); }}
                style={[styles.dateItem, { backgroundColor: active ? c.accent : 'transparent' }]}>
                <Label size={9} weight="semibold" color={active ? c.accentInk : c.muted}>{date.toLocaleDateString('en-US', { weekday: 'short' })}</Label>
                <Label size={14} weight="bold" color={active ? c.accentInk : c.text} style={{ marginTop: 7 }}>{date.getDate()}</Label>
                <View style={[styles.dateDot, { backgroundColor: hasAppointment ? (active ? c.accentInk : c.accent) : 'transparent' }]} />
              </Pressable>
            );
          })}
        </View>

        <SectionTitle title="Your day" action={`${dayAppointments.length} ${dayAppointments.length === 1 ? 'appointment' : 'appointments'}`} />
        <View style={[styles.timeline, { height: (DAY_END_HOUR - DAY_START_HOUR) * HOUR_HEIGHT }]}>
          {Array.from({ length: DAY_END_HOUR - DAY_START_HOUR + 1 }, (_, index) => {
            const hour = DAY_START_HOUR + index;
            return (
              <View key={hour} style={[styles.hourMarker, { top: index * HOUR_HEIGHT }]}>
                <Label size={9} color={c.muted} style={styles.hourLabel}>{formatHour(hour)}</Label>
                <View style={[styles.hourRule, { backgroundColor: c.line }]} />
              </View>
            );
          })}
          {dayAppointments.map((appointment) => {
            const [hour, minute] = appointment.start.split(':').map(Number);
            const top = ((hour * 60 + minute - DAY_START_HOUR * 60) / 60) * HOUR_HEIGHT + 7;
            return (
              <AppointmentCard
                key={appointment.id}
                appointment={appointment}
                top={top}
                confirmCancel={confirmCancelId === appointment.id}
                onReschedule={() => { setEditing(appointment); setSheetOpen(true); setConfirmCancelId(null); }}
                onCancel={() => setConfirmCancelId(confirmCancelId === appointment.id ? null : appointment.id)}
                onKeep={() => setConfirmCancelId(null)}
                onConfirmCancel={() => confirmCancel(appointment.id)}
              />
            );
          })}
          {dayAppointments.length === 0 ? (
            <View style={[styles.emptyTimeline, { backgroundColor: c.surface, borderColor: c.line }]}>
              <UserRound size={18} color={c.accent} />
              <View style={{ flex: 1 }}>
                <Label size={11} weight="bold">A little space for you</Label>
                <Label size={9} color={c.secondary} style={{ marginTop: 3 }}>No appointments planned for this day.</Label>
              </View>
            </View>
          ) : null}
        </View>
        <View style={{ height: 85 }} />
      </ScrollView>

      <Pressable accessibilityRole="button" onPress={openNewAppointment}
        style={({ pressed }) => [styles.fab, { backgroundColor: c.accent, opacity: pressed ? 0.8 : 1 }]}>
        <Plus size={19} color={c.accentInk} strokeWidth={2.2} />
        <Label color={c.accentInk} size={12} weight="bold">Book appointment</Label>
      </Pressable>

      <AppointmentSheet
        key={`${editing?.id ?? 'new'}-${sheetOpen ? 'open' : 'closed'}`}
        visible={sheetOpen}
        editing={editing}
        onClose={closeSheet}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 21, paddingTop: 22, paddingBottom: 105 },
  dateHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 1, marginBottom: 13 },
  dateTitle: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 1 },
  weekActions: { flexDirection: 'row', gap: 7 },
  dateStrip: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -5 },
  dateItem: { width: '13.5%', minHeight: 65, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dateDot: { position: 'absolute', bottom: 5, width: 4, height: 4, borderRadius: 2 },
  timeline: { position: 'relative', marginTop: 2 },
  hourMarker: { position: 'absolute', left: 0, right: 0, height: 1 },
  hourLabel: { position: 'absolute', top: -6, left: 0, width: 43 },
  hourRule: { position: 'absolute', left: 48, right: 0, height: StyleSheet.hairlineWidth, top: 0 },
  appointmentCard: { position: 'absolute', left: 52, right: 0, zIndex: 2, borderWidth: 1, borderRadius: 18, padding: 8 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 26, height: 26, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 5 },
  categoryTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 9 },
  duration: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardActions: { flexDirection: 'row', gap: 7, marginTop: 5 },
  textAction: { minHeight: 22, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, borderRadius: 9 },
  confirmation: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 5, paddingTop: 5, flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionButton: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
  emptyTimeline: { position: 'absolute', top: 45, left: 52, right: 0, borderWidth: 1, borderRadius: 17, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
  fab: { position: 'absolute', right: 22, bottom: 17, minHeight: 48, borderRadius: 17, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 8, elevation: 3 },
});
