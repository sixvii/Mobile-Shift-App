import { useState } from 'react';
import { router } from 'expo-router';
import { ArrowLeft, ShieldCheck } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Label, Page, PrimaryButton, usePalette } from '@/components/ui';
import { useAppStore } from '@/lib/store';
import { accountApi } from '@/lib/api';

export default function AccountScreen() {
  const c = usePalette();
  const isDark = useAppStore((state) => state.theme === 'dark');
  const profile = useAppStore((state) => state.profile);
  const completeOnboarding = useAppStore((state) => state.completeOnboarding);
  const [name, setName] = useState(profile?.name ?? '');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [error, setError] = useState('');

  const submit = async () => {
    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedName) {
      setError('Enter your name to continue.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    completeOnboarding({ name: normalizedName, email: normalizedEmail });
    const token = useAppStore.getState().authToken;
    if (token) {
      try {
        const result = await accountApi.updateProfile(token, normalizedName, useAppStore.getState().countryCode);
        completeOnboarding({ name: result.user.name, email: result.user.email });
        await useAppStore.getState().syncNow();
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Could not update your account.');
        return;
      }
    }
    router.replace('/(tabs)');
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.topbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.replace('/')}
            style={[styles.backButton, { backgroundColor: c.elevated }]}>
            <ArrowLeft color={c.text} size={20} strokeWidth={2} />
          </Pressable>
          <Label size={15} weight="bold" style={styles.topbarTitle}>
            {profile ? 'Your profile.' : 'Let’s get started.'}
          </Label>
          <View style={styles.topbarSpacer} />
        </View>
        <View style={styles.form}>
          <View style={styles.field}>
            <Label size={10} weight="bold" color={c.secondary} style={styles.fieldLabel}>YOUR NAME</Label>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Maya Chen"
              placeholderTextColor={c.muted}
              selectionColor={isDark ? '#FFFFFF' : c.accent}
              style={[styles.input, { color: c.text, backgroundColor: isDark ? '#141816' : c.elevated }]}
              autoCapitalize="words"
              autoComplete="name"
              returnKeyType="next"
            />
          </View>
          <View style={styles.field}>
            <Label size={10} weight="bold" color={c.secondary} style={styles.fieldLabel}>EMAIL</Label>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={c.muted}
              selectionColor={isDark ? '#FFFFFF' : c.accent}
              style={[styles.input, { color: c.text, backgroundColor: isDark ? '#141816' : c.elevated }]}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          </View>
          {error ? <Label color={c.coral} size={11} style={styles.error}>{error}</Label> : null}
          <PrimaryButton
            title={profile ? 'Save profile' : 'Continue'}
            onPress={submit}
            icon={false}
            titleColor={isDark ? '#1C1C1C' : c.accentInk}
            style={[styles.submit, { backgroundColor: isDark ? '#FFFFFF' : c.accent }]}
          />
        </View>
        <View style={styles.privacy}>
          <ShieldCheck size={16} color={isDark ? '#FFFFFF' : c.accent} />
          <Label size={11} color={c.secondary} style={{ flex: 1, lineHeight: 17 }}>
            {profile
              ? 'Your profile is saved locally and synchronized securely when signed in.'
              : 'This preview profile stays on your device until you create or sign into an account.'}
          </Label>
        </View>
        {profile ? (
          <Pressable accessibilityRole="button" onPress={() => router.replace('./welcome')} style={styles.switchProfile}>
            <Label size={11} weight="bold" color={c.secondary}>Use sample profile instead</Label>
          </Pressable>
        ) : null}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 25, paddingTop: 20, paddingBottom: 32 },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 42 },
  backButton: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  topbarTitle: { position: 'absolute', left: 42, right: 42, textAlign: 'center' },
  topbarSpacer: { width: 42, height: 42 },
  form: { marginTop: 31, width: '100%', minWidth: 0 },
  field: { marginBottom: 19, width: '100%', minWidth: 0 },
  fieldLabel: { marginBottom: 9, letterSpacing: 0.4 },
  input: { width: '100%', maxWidth: '100%', minWidth: 0, borderWidth: 0, minHeight: 58, borderRadius: 16, paddingHorizontal: 17, fontFamily: 'Manrope_500Medium', fontSize: 14 },
  error: { marginTop: -3, marginBottom: 14 },
  submit: { minHeight: 56, borderRadius: 18, marginTop: 2 },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 23 },
  switchProfile: { alignItems: 'center', paddingVertical: 18 },
});
