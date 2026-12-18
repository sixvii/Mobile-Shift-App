import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Appointment, Reminder, Shift, Transaction } from './store';
import { dateFromKey } from './date';

type NotificationResult = { notificationId?: string; reason?: string };

export async function enableLocalNotifications() {
  if (Platform.OS === 'web') {
    return { enabled: false, reason: 'Scheduled notifications are available in the iOS and Android apps.' };
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Shiftly reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
  return permission.granted
    ? { enabled: true }
    : { enabled: false, reason: 'Notification permission was not granted. You can enable it in device settings.' };
}

async function scheduleNotification(title: string, body: string, dueAt: Date, repeat: Reminder['repeat'] = 'none'): Promise<NotificationResult> {
  if (Platform.OS === 'web') {
    return { reason: 'Scheduled notifications are available in the iOS and Android apps.' };
  }
  if (dueAt.getTime() <= Date.now() && repeat === 'none') {
    return { reason: 'Choose a future time to schedule this notification.' };
  }
  const permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted) {
    return { reason: 'Enable notifications in your profile before scheduling alerts.' };
  }

  const trigger: Notifications.NotificationTriggerInput = repeat === 'daily'
    ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: dueAt.getHours(), minute: dueAt.getMinutes() }
    : repeat === 'weekly'
      ? { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: dueAt.getDay() + 1, hour: dueAt.getHours(), minute: dueAt.getMinutes() }
      : repeat === 'monthly'
        ? { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: dueAt.getDate(), hour: dueAt.getHours(), minute: dueAt.getMinutes() }
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: dueAt };

  const notificationId = await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: 'default' },
    trigger,
  });
  return { notificationId };
}

export async function scheduleReminderNotification(reminder: Reminder): Promise<NotificationResult> {
  if (!reminder.dueAt) return { reason: 'Add a date and time to schedule this reminder.' };
  return scheduleNotification(
    reminder.title,
    'Your Shiftly reminder is due.',
    new Date(reminder.dueAt),
    reminder.repeat ?? 'none',
  );
}

function subtractMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() - minutes * 60_000);
}

export function scheduleShiftNotification(shift: Shift) {
  const dueAt = dateFromKey(shift.date);
  const [hours, minutes] = shift.start.split(':').map(Number);
  dueAt.setHours(hours, minutes, 0, 0);
  return scheduleNotification(shift.title, `${shift.employer} · Your shift starts in 15 minutes.`, subtractMinutes(dueAt, 15));
}

export function scheduleAppointmentNotification(appointment: Appointment) {
  const dueAt = dateFromKey(appointment.date);
  const [hours, minutes] = appointment.start.split(':').map(Number);
  dueAt.setHours(hours, minutes, 0, 0);
  return scheduleNotification(appointment.title, `${appointment.provider} · Your appointment starts in 15 minutes.`, subtractMinutes(dueAt, 15));
}

export function scheduleBillNotification(transaction: Transaction) {
  const dueAt = dateFromKey(transaction.date);
  dueAt.setHours(9, 0, 0, 0);
  return scheduleNotification(`Bill due: ${transaction.title}`, `${transaction.category} · Payment is due today.`, dueAt);
}

export function cancelLocalNotification(notificationId: string) {
  return Notifications.cancelScheduledNotificationAsync(notificationId);
}
