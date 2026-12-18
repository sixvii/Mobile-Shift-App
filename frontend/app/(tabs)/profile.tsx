import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, BriefcaseBusiness, ChevronRight, CircleHelp, CreditCard, Fingerprint, Globe2, Moon, Shield, Sparkles, Sun, Vibrate } from 'lucide-react-native';
import { Card, Label, Page, ScreenTitle, SectionTitle, sharedStyles, usePalette } from '@/components/ui';
import { getCountry } from '@/lib/countries';
import { cancelLocalNotification, enableLocalNotifications, scheduleAppointmentNotification, scheduleBillNotification, scheduleReminderNotification, scheduleShiftNotification } from '@/lib/notifications';
import { useAppStore } from '@/lib/store';
import { accountApi } from '@/lib/api';
import { setAccountToken } from '@/lib/auth';

function PreferenceRow({ icon: Icon, title, detail, onPress, trailing }: {
  icon: React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;
  title: string;
  detail?: string;
  onPress?: () => void;
  trailing?: React.ReactNode;
}) {
  const c = usePalette();
  const contents = (
    <>
      <View style={[styles.prefIcon, { backgroundColor: c.elevated }]}><Icon size={16} color={c.secondary} strokeWidth={1.9} /></View>
      <View style={{ flex: 1 }}>
        <Label size={12} weight="semibold">{title}</Label>
        {detail ? <Label color={c.secondary} size={10} style={{ marginTop: 2 }}>{detail}</Label> : null}
      </View>
      {trailing ?? <ChevronRight size={15} color={c.muted} />}
    </>
  );
  if (!onPress) return <View style={styles.preferenceRow}>{contents}</View>;
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.preferenceRow, { opacity: pressed ? 0.7 : 1 }]}>{contents}</Pressable>;
}

export default function ProfileScreen() {
  const c = usePalette();
  const theme = useAppStore((state) => state.theme);
  const countryCode = useAppStore((state) => state.countryCode);
  const country = getCountry(countryCode);
  const toggleTheme = useAppStore((state) => state.toggleTheme);
  const jobs = useAppStore((state) => state.jobs);
  const profile = useAppStore((state) => state.profile);
  const storageError = useAppStore((state) => state.storageError);
  const notifications = useAppStore((state) => state.notificationsEnabled);
  const setNotificationsEnabled = useAppStore((state) => state.setNotificationsEnabled);
  const [haptics, setHaptics] = useState(true);

  const showInfo = (title: string) => Alert.alert(title, 'This setting will be connected to your account when the backend phase is ready.');
  const changeNotifications = async (enabled: boolean) => {
    if (!enabled) {
      const state = useAppStore.getState();
      const notificationsToCancel = [
        ...state.shifts.map((item) => item.notificationId),
        ...state.reminders.map((item) => item.notificationId),
        ...state.appointments.map((item) => item.notificationId),
        ...state.transactions.map((item) => item.notificationId),
      ].filter((id): id is string => Boolean(id));
      const failures: string[] = [];
      for (const id of notificationsToCancel) {
        try {
          await cancelLocalNotification(id);
          state.shifts.forEach((item) => { if (item.notificationId === id) state.setShiftNotification(item.id, undefined); });
          state.reminders.forEach((item) => { if (item.notificationId === id) state.setReminderNotification(item.id, undefined); });
          state.appointments.forEach((item) => { if (item.notificationId === id) state.setAppointmentNotification(item.id, undefined); });
          state.transactions.forEach((item) => { if (item.notificationId === id) state.setTransactionNotification(item.id, undefined); });
        } catch (error) {
          failures.push(error instanceof Error ? error.message : String(error));
        }
      }
      setNotificationsEnabled(false);
      if (failures.length) Alert.alert('Notifications turned off', `Some scheduled alerts could not be cancelled:\n${failures.join('\n')}`);
      return;
    }

    let permission: Awaited<ReturnType<typeof enableLocalNotifications>>;
    try {
      permission = await enableLocalNotifications();
    } catch (error) {
      Alert.alert('Notifications unavailable', error instanceof Error ? error.message : String(error));
      return;
    }
    if (!permission.enabled) {
      Alert.alert('Notifications unavailable', permission.reason);
      return;
    }

    setNotificationsEnabled(true);
    const state = useAppStore.getState();
    const warnings: string[] = [];
    for (const shift of state.shifts) {
      if (shift.status === 'completed' || shift.notificationId) continue;
      try {
        const result = await scheduleShiftNotification(shift);
        if (result.notificationId) state.setShiftNotification(shift.id, result.notificationId);
        else if (result.reason) warnings.push(`${shift.title}: ${result.reason}`);
      } catch (error) {
        warnings.push(error instanceof Error ? error.message : String(error));
      }
    }
    for (const reminder of state.reminders) {
      if (reminder.done || reminder.notificationId) continue;
      try {
        const result = await scheduleReminderNotification(reminder);
        if (result.notificationId) state.setReminderNotification(reminder.id, result.notificationId);
        else if (result.reason) warnings.push(`${reminder.title}: ${result.reason}`);
      } catch (error) {
        warnings.push(error instanceof Error ? error.message : String(error));
      }
    }
    for (const appointment of state.appointments) {
      if (appointment.notificationId) continue;
      try {
        const result = await scheduleAppointmentNotification(appointment);
        if (result.notificationId) state.setAppointmentNotification(appointment.id, result.notificationId);
        else if (result.reason) warnings.push(`${appointment.title}: ${result.reason}`);
      } catch (error) {
        warnings.push(error instanceof Error ? error.message : String(error));
      }
    }
    for (const transaction of state.transactions) {
      if (transaction.kind !== 'expense' || !transaction.isBill || transaction.notificationId) continue;
      try {
        const result = await scheduleBillNotification(transaction);
        if (result.notificationId) state.setTransactionNotification(transaction.id, result.notificationId);
        else if (result.reason) warnings.push(`${transaction.title}: ${result.reason}`);
      } catch (error) {
        warnings.push(error instanceof Error ? error.message : String(error));
      }
    }
    if (warnings.length) Alert.alert('Some alerts could not be scheduled', warnings.join('\n'));
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle eyebrow="Make it yours" title="Profile" />
        <Card style={styles.profileCard}>
          <View style={[styles.avatar, { backgroundColor: c.accent }]}><Label color={c.accentInk} size={22} weight="extra">{(profile?.name ?? 'Maya Chen').split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</Label></View>
          <View style={{ flex: 1 }}>
            <Label size={16} weight="extra">{profile?.name ?? 'Maya Chen'}</Label>
            <Label color={c.secondary} size={11} style={{ marginTop: 3 }}>{profile?.email ?? 'maya.chen@email.com'}</Label>
            <View style={[sharedStyles.row, { gap: 5, marginTop: 8 }]}>
              <BriefcaseBusiness size={12} color={c.accent} />
              <Label size={10} color={c.secondary}>Shift worker · Freelancer</Label>
            </View>
          </View>
          <Pressable accessibilityRole="button" onPress={() => router.push('../../account')} style={[styles.editButton, { backgroundColor: c.elevated }]}>
            <Label size={10} weight="bold">Edit</Label>
          </Pressable>
        </Card>

        <Card style={styles.localStatus}>
          <View style={[styles.localDot, { backgroundColor: storageError ? c.coral : c.accent }]} />
          <View style={{ flex: 1 }}>
            <Label size={11} weight="bold">{storageError ? 'Local storage needs attention' : 'Offline-ready on this device'}</Label>
            <Label color={c.secondary} size={10} style={{ marginTop: 3, lineHeight: 15 }}>
              {storageError ?? (useAppStore.getState().authToken
                ? useAppStore.getState().syncStatus === 'syncing'
                  ? 'Your account is syncing...'
                  : useAppStore.getState().syncError ?? 'Your account data is synchronized.'
                : 'Your data is saved locally. Sign in to enable account sync.')}
            </Label>
          </View>
        </Card>

        <Card style={[styles.planCard, { backgroundColor: c.elevated }]}>
          <View style={[sharedStyles.row, { justifyContent: 'space-between' }]}>
            <View style={[styles.planBadge, { backgroundColor: c.accent }]}><Sparkles size={12} color={c.accentInk} /><Label color={c.accentInk} size={9} weight="extra">SHIFTLY PLUS</Label></View>
            <Label size={10} color={c.secondary}>Your space, in sync</Label>
          </View>
          <Label size={14} weight="bold" style={{ marginTop: 13 }}>Make every moving part feel simpler.</Label>
          <Label color={c.secondary} size={10} style={{ marginTop: 4, lineHeight: 16 }}>Explore what a little more organization can do.</Label>
          <Pressable onPress={() => showInfo('Shiftly Plus')} style={[styles.planButton, { backgroundColor: c.surface }]}>
            <Label size={10} weight="bold">Explore membership</Label>
            <ChevronRight size={14} color={c.text} />
          </Pressable>
        </Card>

        <SectionTitle title="Your work" />
        <Card style={styles.settingsCard}>
          <PreferenceRow
            icon={BriefcaseBusiness}
            title="Jobs & employers"
            detail={jobs.map((job) => job.employer).filter((employer, index, list) => list.indexOf(employer) === index).join(' · ') || 'Add your first role'}
            onPress={() => router.push('/jobs')}
          />
          <View style={[styles.separator, { backgroundColor: c.line }]} />
          <PreferenceRow icon={CreditCard} title="Pay & currency" detail={`${country.name} · ${country.currency} · Hourly`} onPress={() => showInfo('Pay & currency')} />
          <View style={[styles.separator, { backgroundColor: c.line }]} />
          <PreferenceRow icon={Globe2} title="Time zone" detail={Intl.DateTimeFormat().resolvedOptions().timeZone} onPress={() => showInfo('Time zone')} />
        </Card>

        <SectionTitle title="Preferences" />
        <Card style={styles.settingsCard}>
          <PreferenceRow icon={Bell} title="Reminders & notifications" detail="Shift and life nudges"
            trailing={<Switch accessibilityLabel="Reminders and notifications" value={notifications} onValueChange={changeNotifications} trackColor={{ false: c.line, true: c.accent }} thumbColor={notifications ? c.accentInk : c.muted} />} />
          <View style={[styles.separator, { backgroundColor: c.line }]} />
          <PreferenceRow icon={Vibrate} title="Haptic feedback" detail="Little touches, when they help"
            trailing={<Switch accessibilityLabel="Haptic feedback" value={haptics} onValueChange={setHaptics} trackColor={{ false: c.line, true: c.accent }} thumbColor={haptics ? c.accentInk : c.muted} />} />
          <View style={[styles.separator, { backgroundColor: c.line }]} />
          <PreferenceRow icon={theme === 'dark' ? Moon : Sun} title="Appearance" detail={`${theme === 'dark' ? 'Dark' : 'Light'} mode`}
            trailing={<Switch accessibilityLabel="Dark appearance" value={theme === 'dark'} onValueChange={toggleTheme} trackColor={{ false: c.line, true: c.accent }} thumbColor={theme === 'dark' ? c.accentInk : c.muted} />} />
        </Card>

        <SectionTitle title="Support & privacy" />
        <Card style={styles.settingsCard}>
          <PreferenceRow icon={Shield} title="Privacy & security" onPress={() => showInfo('Privacy & security')} />
          <View style={[styles.separator, { backgroundColor: c.line }]} />
          <PreferenceRow icon={CircleHelp} title="Help & feedback" onPress={() => showInfo('Help & feedback')} />
          <View style={[styles.separator, { backgroundColor: c.line }]} />
          <PreferenceRow icon={Fingerprint} title="Sign in & account" detail={useAppStore.getState().authToken ? 'Signed in · account sync enabled' : 'Local profile · sign in for sync'} onPress={() => router.push('../../account')} />
        </Card>
        {profile ? (
          <Pressable accessibilityRole="button" onPress={async () => {
            const token = useAppStore.getState().authToken;
            if (token) {
              try {
                await accountApi.logout(token);
              } catch {
                // Clear the local session even if the server is temporarily unavailable.
              }
            }
            await setAccountToken(null);
            useAppStore.getState().setAuthToken(null);
            useAppStore.getState().signOut();
            router.replace('../../welcome');
          }} style={[styles.signOut, { borderColor: c.line }]}>
            <Label color={c.secondary} size={11} weight="bold">Sign out of this device</Label>
          </Pressable>
        ) : null}
        <Label color={c.muted} size={9} style={{ textAlign: 'center', marginTop: 22, marginBottom: 8 }}>SHIFTLY · YOUR WORK. YOUR MONEY. YOUR LIFE.</Label>
        <Label color={c.muted} size={9} style={{ textAlign: 'center', marginBottom: 10 }}>{useAppStore.getState().authToken ? 'Signed in · Stored locally and in your account' : 'Stored locally on this device'}</Label>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 21, paddingTop: 22, paddingBottom: 35 },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 16 },
  localStatus: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, marginTop: 12 },
  localDot: { width: 8, height: 8, borderRadius: 4 },
  avatar: { width: 54, height: 54, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  editButton: { paddingVertical: 8, paddingHorizontal: 13, borderRadius: 11 },
  planCard: { marginTop: 14, padding: 17 },
  planBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 9 },
  planButton: { marginTop: 14, height: 38, borderRadius: 12, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settingsCard: { paddingHorizontal: 13, paddingVertical: 2 },
  preferenceRow: { minHeight: 59, flexDirection: 'row', alignItems: 'center', gap: 11 },
  prefIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 45 },
  signOut: { minHeight: 43, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 13 },
});
