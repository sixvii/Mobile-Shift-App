import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, Check, Circle, Plus, Trash2 } from 'lucide-react-native';
import { ItemSheet } from '@/components/ItemSheet';
import { Card, IconButton, Label, Page, Pill, ScreenTitle, SectionTitle, usePalette } from '@/components/ui';
import { cancelLocalNotification, scheduleReminderNotification } from '@/lib/notifications';
import { Reminder, useAppStore } from '@/lib/store';

type ReminderFilter = 'Upcoming' | 'Completed';

function ReminderRow({ item, onToggle, onDelete }: {
  item: Reminder;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const c = usePalette();
  return (
    <View style={styles.reminderRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.done ? `Mark ${item.title} incomplete` : `Complete ${item.title}`}
        onPress={onToggle}
        style={[styles.check, { backgroundColor: item.done ? c.accent : c.elevated }]}
      >
        {item.done ? <Check size={15} color={c.accentInk} strokeWidth={2.5} /> : <Circle size={16} color={c.muted} />}
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onToggle} style={styles.reminderContent}>
        <Label size={12} weight="bold" style={item.done ? styles.completedTitle : undefined}>{item.title}</Label>
        <Label color={c.secondary} size={10} style={{ marginTop: 4 }}>{item.time}</Label>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.title}`} onPress={onDelete} style={[styles.deleteButton, { backgroundColor: c.elevated }]}>
        <Trash2 size={15} color={c.muted} />
      </Pressable>
    </View>
  );
}

export default function RemindersScreen() {
  const c = usePalette();
  const [filter, setFilter] = useState<ReminderFilter>('Upcoming');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const reminders = useAppStore((state) => state.reminders);
  const completeReminder = useAppStore((state) => state.completeReminder);
  const deleteReminder = useAppStore((state) => state.deleteReminder);
  const notificationsEnabled = useAppStore((state) => state.notificationsEnabled);
  const setReminderNotification = useAppStore((state) => state.setReminderNotification);
  const visibleReminders = useMemo(
    () => reminders.filter((reminder) => filter === 'Completed' ? reminder.done : !reminder.done),
    [filter, reminders],
  );
  const activeCount = reminders.filter((reminder) => !reminder.done).length;

  const removeReminder = async (id: string) => {
    const reminder = reminders.find((item) => item.id === id);
    if (reminder?.notificationId) {
      try {
        await cancelLocalNotification(reminder.notificationId);
      } catch (error) {
        Alert.alert('Could not delete reminder', `Its notification could not be cancelled: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
    }
    deleteReminder(id);
    setConfirmDeleteId(null);
  };

  const toggleReminder = async (item: Reminder) => {
    if (!item.done && item.notificationId) {
      try {
        await cancelLocalNotification(item.notificationId);
        setReminderNotification(item.id, undefined);
      } catch (error) {
        Alert.alert('Reminder updated', `Its notification could not be cancelled: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
    } else if (item.done && notificationsEnabled) {
      try {
        const result = await scheduleReminderNotification(item);
        if (result.notificationId) setReminderNotification(item.id, result.notificationId);
        else if (result.reason) Alert.alert('Reminder updated', result.reason);
      } catch (error) {
        Alert.alert('Reminder updated', `Its notification could not be scheduled: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    completeReminder(item.id);
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle
          eyebrow="Keep life in rhythm"
          title="Reminders"
          action={<IconButton icon={Plus} label="Add a reminder" onPress={() => setSheetOpen(true)} />}
        />

        <Card style={styles.summary}>
          <View style={[styles.summaryIcon, { backgroundColor: c.elevated }]}>
            <Bell size={18} color={c.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Label size={13} weight="bold">{activeCount} {activeCount === 1 ? 'thing' : 'things'} on your mind</Label>
            <Label color={c.secondary} size={10} style={{ marginTop: 4 }}>{notificationsEnabled ? 'Local alerts are enabled on this device.' : 'Enable local alerts from Profile to get notified.'}</Label>
          </View>
          {!notificationsEnabled ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/profile')} style={[styles.enableButton, { backgroundColor: c.elevated }]}>
              <Label size={9} weight="bold" color={c.accent}>Enable</Label>
            </Pressable>
          ) : null}
        </Card>

        <View style={styles.filters}>
          {(['Upcoming', 'Completed'] as const).map((value) => (
            <Pill key={value} active={filter === value} onPress={() => {
              setFilter(value);
              setConfirmDeleteId(null);
            }}>
              {value}
            </Pill>
          ))}
        </View>

        <SectionTitle
          title={filter === 'Upcoming' ? 'Coming up' : 'Completed'}
          action={`${visibleReminders.length} ${visibleReminders.length === 1 ? 'reminder' : 'reminders'}`}
        />

        {visibleReminders.length > 0 ? (
          <Card style={styles.listCard}>
            {visibleReminders.map((item, index) => (
              <View key={item.id}>
                {index > 0 ? <View style={[styles.separator, { backgroundColor: c.line }]} /> : null}
                <ReminderRow
                  item={item}
                  onToggle={() => {
                  void toggleReminder(item);
                    setConfirmDeleteId(null);
                  }}
                  onDelete={() => setConfirmDeleteId(confirmDeleteId === item.id ? null : item.id)}
                />
                {confirmDeleteId === item.id ? (
                  <View style={[styles.confirmation, { borderTopColor: c.line }]}>
                    <Label size={10} color={c.secondary} style={{ flex: 1 }}>Delete this reminder?</Label>
                    <Pressable accessibilityRole="button" onPress={() => setConfirmDeleteId(null)} style={[styles.confirmButton, { backgroundColor: c.elevated }]}>
                      <Label size={10} weight="bold">Keep</Label>
                    </Pressable>
                    <Pressable accessibilityRole="button" onPress={() => void removeReminder(item.id)} style={[styles.confirmButton, { backgroundColor: c.coral }]}>
                      <Label size={10} weight="bold" color={c.accentInk}>Delete</Label>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
          </Card>
        ) : (
          <Card style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: c.elevated }]}>
              {filter === 'Upcoming' ? <Bell size={18} color={c.accent} /> : <Check size={18} color={c.accent} />}
            </View>
            <Label size={13} weight="bold">{filter === 'Upcoming' ? 'Nothing to remember right now' : 'Nothing completed yet'}</Label>
            <Label color={c.secondary} size={10} style={{ marginTop: 5, textAlign: 'center' }}>
              {filter === 'Upcoming' ? 'Add a reminder when something comes up.' : 'Completed reminders will be kept here.'}
            </Label>
          </Card>
        )}
        <View style={{ height: 85 }} />
      </ScrollView>

      <Pressable accessibilityRole="button" onPress={() => setSheetOpen(true)} style={({ pressed }) => [styles.fab, { backgroundColor: c.accent, opacity: pressed ? 0.8 : 1 }]}>
        <Plus size={19} color={c.accentInk} strokeWidth={2.2} />
        <Label color={c.accentInk} size={12} weight="bold">Add reminder</Label>
      </Pressable>
      <ItemSheet visible={sheetOpen} kind="reminder" onClose={() => setSheetOpen(false)} />
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 21, paddingTop: 22, paddingBottom: 105 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  enableButton: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  summaryIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  filters: { flexDirection: 'row', gap: 8, paddingVertical: 17 },
  listCard: { paddingHorizontal: 13, paddingVertical: 3 },
  reminderRow: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 11 },
  check: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  reminderContent: { flex: 1, paddingVertical: 12 },
  completedTitle: { textDecorationLine: 'line-through' },
  deleteButton: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 43 },
  confirmation: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 7 },
  confirmButton: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  empty: { alignItems: 'center', paddingVertical: 27, paddingHorizontal: 20 },
  emptyIcon: { height: 40, width: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 11 },
  fab: { position: 'absolute', right: 22, bottom: 17, minHeight: 48, borderRadius: 17, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 8, elevation: 3 },
});
