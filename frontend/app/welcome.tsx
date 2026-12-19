import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { ChevronDown, Eye, EyeOff } from 'lucide-react-native';
import { CountryFlag } from '@/components/CountryFlag';
import { Label, Page, PrimaryButton, usePalette } from '@/components/ui';
import { getCountry } from '@/lib/countries';
import { useAppStore } from '@/lib/store';
import { accountApi } from '@/lib/api';
import { setAccountToken } from '@/lib/auth';
import { useGoogleAuthRequest } from '@/lib/googleAuth';

type AuthMode = 'sign-in' | 'create-account' | 'forgot-password';
type Feedback = { type: 'error' | 'info'; text: string } | null;
const countryDisplayOrder = ['US', 'GB', 'AU', 'CA', 'DE', 'NG', 'IT', 'SCT', 'GH'] as const;

export default function WelcomeScreen() {
  const c = usePalette();
  const isDark = useAppStore((state) => state.theme === 'dark');
  const countryCode = useAppStore((state) => state.countryCode);
  const setCountry = useAppStore((state) => state.setCountry);
  const searchParams = useLocalSearchParams<{ resetToken?: string }>();
  const initialResetToken = Array.isArray(searchParams.resetToken) ? searchParams.resetToken[0] : searchParams.resetToken;
  const [mode, setMode] = useState<AuthMode>(initialResetToken ? 'forgot-password' : 'sign-in');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [resetToken, setResetToken] = useState(initialResetToken ?? '');
  const [countryPickerVisible, setCountryPickerVisible] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { request: googleRequest, response: googleResponse, promptAsync: promptGoogle, configured: googleConfigured } = useGoogleAuthRequest();

  const country = getCountry(countryCode);
  const inputBackground = c.background;
  const actionBackground = isDark ? '#FFFFFF' : c.accent;
  const actionText = isDark ? '#1C1C1C' : c.accentInk;
  const updateMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setFeedback(null);
  };

  const submit = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setFeedback({ type: 'error', text: 'Enter a valid email address.' });
      return;
    }
    if (mode === 'create-account' && (phone.replace(/\D/g, '').length < 6 || phone.replace(/\D/g, '').length > 15)) {
      setFeedback({ type: 'error', text: 'Enter a valid phone number.' });
      return;
    }
    if (mode === 'forgot-password') {
      if (resetToken) {
        if (password.length < 8) {
          setFeedback({ type: 'error', text: 'Use a password with at least 8 characters.' });
          return;
        }
        try {
          await accountApi.confirmPasswordReset(resetToken, password);
          setFeedback({ type: 'info', text: 'Password updated. Sign in with your new password.' });
          setResetToken('');
          setPassword('');
          setMode('sign-in');
        } catch (error) {
          setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Could not reset your password.' });
        }
        return;
      }
      try {
        await accountApi.requestPasswordReset(normalizedEmail);
        setFeedback({ type: 'info', text: 'If that account exists, password reset instructions have been sent.' });
      } catch (error) {
        setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Could not request password reset.' });
      }
      return;
    }
    if (!password || (mode === 'create-account' && password.length < 8)) {
      setFeedback({
        type: 'error',
        text: mode === 'create-account' ? 'Use a password with at least 8 characters.' : 'Enter your password.',
      });
      return;
    }
    try {
      setFeedback({ type: 'info', text: mode === 'sign-in' ? 'Signing in...' : 'Creating account...' });
      const result = mode === 'sign-in'
        ? await accountApi.login(normalizedEmail, password)
        : await accountApi.register(normalizedEmail, password, countryCode);
      await setAccountToken(result.token);
      useAppStore.getState().setAuthToken(result.token);
      useAppStore.getState().setCountry(result.user.countryCode as typeof countryCode);
      useAppStore.getState().completeOnboarding({ name: result.user.name, email: result.user.email });
      await useAppStore.getState().pullRemoteState();
      setFeedback(null);
      router.replace('/(tabs)');
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'The account request failed.' });
    }
  };

  useEffect(() => {
    if (googleResponse?.type !== 'success') return;
    const idToken = googleResponse.params.id_token;
    if (!idToken) {
      queueMicrotask(() => {
        setGoogleLoading(false);
        setFeedback({ type: 'error', text: 'Google did not return an identity token.' });
      });
      return;
    }
    void (async () => {
      try {
        setGoogleLoading(true);
        setFeedback({ type: 'info', text: 'Signing in with Google...' });
        const result = await accountApi.googleLogin(idToken);
        await setAccountToken(result.token);
        useAppStore.getState().setAuthToken(result.token);
        useAppStore.getState().setCountry(result.user.countryCode as typeof countryCode);
        useAppStore.getState().completeOnboarding({ name: result.user.name, email: result.user.email });
        await useAppStore.getState().pullRemoteState();
        router.replace('/(tabs)');
      } catch (error) {
        setGoogleLoading(false);
        setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Google sign-in failed.' });
      }
    })();
  }, [googleResponse]);

  useEffect(() => {
    if (googleResponse?.type === 'cancel' || googleResponse?.type === 'dismiss') {
      queueMicrotask(() => setGoogleLoading(false));
    }
  }, [googleResponse]);

  const showPasswordRecoveryMessage = () => {
    updateMode('forgot-password');
  };

  const closeCountryPicker = () => {
    setCountryPickerVisible(false);
  };

  return (
    <Page>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.logoRow}>
            <Image
              source={require('../assets/images/logo.png')}
              resizeMode="contain"
              style={[styles.logo, isDark && styles.lightLogo]}
            />
          </View>
          {mode !== 'sign-in' ? (
            <Label size={25} weight="extra" style={styles.title}>
              {mode === 'create-account' ? 'Create your account.' : 'Forgot password?'}
            </Label>
          ) : null}
          <Label color={c.secondary} size={13} style={styles.subtitle}>
            {mode === 'sign-in'
              ? 'Sign in to continue to your account.'
              : mode === 'create-account'
                ? 'A few details to get your account started.'
                : 'Enter your email address to request a password reset.'}
          </Label>
        </View>

        <View style={styles.form}>
          <View style={styles.field}>
            <Label size={12} weight="bold" color={c.secondary} style={styles.fieldLabel}>EMAIL</Label>
            <TextInput
              accessibilityLabel="Email address"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setFeedback(null);
              }}
              placeholder="you@example.com"
              placeholderTextColor={c.muted}
              selectionColor={isDark ? '#FFFFFF' : c.accent}
              style={[styles.input, { color: c.text, backgroundColor: inputBackground }]}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType={mode === 'forgot-password' ? 'done' : 'next'}
              onSubmitEditing={mode === 'forgot-password' ? submit : undefined}
            />
          </View>

          {mode === 'create-account' ? (
            <View style={styles.field}>
              <Label size={12} weight="bold" color={c.secondary} style={styles.fieldLabel}>PHONE NUMBER</Label>
              <View style={styles.phoneRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Select country. Current country: ${country.name}, ${country.dialCode}`}
                  onPress={() => setCountryPickerVisible(true)}
                  style={[styles.countryButton, { backgroundColor: inputBackground }]}>
                  <CountryFlag countryCode={country.code} width={22} height={15} />
                  <Label size={12} weight="bold">{country.dialCode}</Label>
                  <ChevronDown size={15} color={c.secondary} />
                </Pressable>
                <TextInput
                  accessibilityLabel="Phone number"
                  value={phone}
                  onChangeText={(value) => {
                    setPhone(value);
                    setFeedback(null);
                  }}
                  placeholder="Phone number"
                  placeholderTextColor={c.muted}
                  selectionColor={isDark ? '#FFFFFF' : c.accent}
                  style={[styles.phoneInput, { color: c.text, backgroundColor: inputBackground }]}
                  keyboardType="phone-pad"
                  autoComplete="tel-national"
                  returnKeyType="next"
                />
              </View>
            </View>
          ) : null}

          {mode !== 'forgot-password' || resetToken ? (
            <View style={styles.field}>
              <Label size={12} weight="bold" color={c.secondary} style={styles.fieldLabel}>PASSWORD</Label>
              <View style={[styles.passwordField, { backgroundColor: inputBackground }]}>
                <TextInput
                  accessibilityLabel="Password"
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    setFeedback(null);
                  }}
                  placeholder={mode === 'create-account' ? 'At least 8 characters' : 'Enter your password'}
                  placeholderTextColor={c.muted}
                  selectionColor={isDark ? '#FFFFFF' : c.accent}
                  style={[styles.passwordInput, { color: c.text }]}
                  secureTextEntry={!passwordVisible}
                  autoCapitalize="none"
                  autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                  textContentType={mode === 'sign-in' ? 'password' : 'newPassword'}
                  returnKeyType="done"
                  onSubmitEditing={submit}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
                  accessibilityState={{ checked: passwordVisible }}
                  onPress={() => setPasswordVisible((visible) => !visible)}
                  style={styles.passwordToggle}>
                  {passwordVisible ? <EyeOff size={18} color={c.secondary} /> : <Eye size={18} color={c.secondary} />}
                </Pressable>
              </View>
            </View>
          ) : null}

          {feedback ? (
            <Label color={feedback.type === 'error' ? c.coral : c.secondary} size={11} style={styles.feedback}>
              {feedback.text}
            </Label>
          ) : null}

          <PrimaryButton
            title={mode === 'sign-in' ? 'Sign in' : mode === 'create-account' ? 'Create account' : resetToken ? 'Update password' : 'Send reset link'}
            onPress={submit}
            icon={false}
            titleColor={actionText}
            style={[styles.submit, { backgroundColor: actionBackground }]}
          />
          {mode !== 'forgot-password' ? (
            <>
              <View style={styles.dividerRow}>
                <View style={[styles.dividerLine, { backgroundColor: c.line }]} />
                <Label size={11} color={c.secondary}>OR</Label>
                <View style={[styles.dividerLine, { backgroundColor: c.line }]} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                disabled={!googleRequest || googleLoading}
                onPress={async () => {
                  if (!googleConfigured) {
                    setFeedback({ type: 'error', text: 'Google sign-in is not configured yet.' });
                    return;
                  }
                  setGoogleLoading(true);
                  setFeedback(null);
                  try {
                    await promptGoogle();
                  } catch (error) {
                    setGoogleLoading(false);
                    setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Could not open Google sign-in.' });
                  }
                }}
                style={[
                  styles.googleButton,
                  { borderColor: c.line, backgroundColor: c.surface, opacity: googleLoading ? 0.65 : 1 },
                ]}>
                <Label size={14} weight="bold" color={c.text}>Continue with Google</Label>
                <Image
                  source={require('../assets/icons/google.png')}
                  resizeMode="contain"
                  style={styles.googleIcon}
                />
              </Pressable>
            </>
          ) : null}
          {mode === 'sign-in' ? (
            <Pressable accessibilityRole="button" onPress={showPasswordRecoveryMessage} hitSlop={8} style={styles.forgotPassword}>
              <Label size={14} weight="bold" color={isDark ? '#FFFFFF' : c.accent}>Forgot password?</Label>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.switchMode, mode === 'sign-in' && styles.switchModeLeft]}>
          <Label size={14} color={c.secondary}>
            {mode === 'sign-in' ? 'New here?' : mode === 'create-account' ? 'Already have an account?' : 'Remembered your password?'}
          </Label>
          <Pressable
            accessibilityRole="button"
            onPress={() => updateMode(mode === 'sign-in' ? 'create-account' : 'sign-in')}
            hitSlop={8}>
            <Label size={14} weight="bold" color={isDark ? '#FFFFFF' : c.accent}>
              {mode === 'sign-in' ? 'Create account' : 'Sign in'}
            </Label>
          </Pressable>
        </View>
      </ScrollView>

      {mode === 'create-account' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Choose country. Selected country: ${country.name}, currency ${country.currency}`}
          onPress={() => setCountryPickerVisible(true)}
          style={styles.topCountryButton}>
          <CountryFlag countryCode={country.code} width={34} height={23} />
        </Pressable>
      ) : null}

      <Modal visible={countryPickerVisible} transparent animationType="fade" onRequestClose={closeCountryPicker}>
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close country picker"
            onPress={closeCountryPicker}
            style={styles.modalBackdrop}
          />
          <View style={[styles.countrySheet, { backgroundColor: isDark ? '#1C1C1C' : c.surface, borderColor: c.line }]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {countryDisplayOrder.map((code) => {
              const item = getCountry(code);
                const selected = country.code === item.code;
                return (
                  <Pressable
                    key={item.code}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setCountry(item.code);
                      setFeedback(null);
                      closeCountryPicker();
                    }}
                    style={styles.countryOption}>
                    <View style={styles.countryText}>
                      <CountryFlag countryCode={item.code} width={46} height={31} />
                      <Label size={14} weight={selected ? 'bold' : 'medium'} style={styles.countryName}>{item.name}</Label>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 25, paddingTop: 32, paddingBottom: 32 },
  header: { alignItems: 'center', marginBottom: 27 },
  logoRow: { width: '100%', height: 50, alignItems: 'center', justifyContent: 'center', marginBottom: 19 },
  logo: { width: 50, height: 33 },
  lightLogo: { tintColor: '#FFFFFF' },
  topCountryButton: { position: 'absolute', right: 16, top: 16, width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  title: { textAlign: 'center', letterSpacing: -0.8 },
  subtitle: { textAlign: 'center', marginTop: 8, lineHeight: 20 },
  form: { gap: 17, width: '100%', minWidth: 0 },
  field: { gap: 8, width: '100%', minWidth: 0 },
  fieldLabel: { letterSpacing: 0.4 },
  input: { width: '100%', minWidth: 0, minHeight: 56, borderRadius: 16, borderWidth: 1, borderColor: '#3B3B3B', paddingHorizontal: 16, fontFamily: 'Manrope_500Medium', fontSize: 14 },
  phoneRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  countryButton: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, borderWidth: 1, borderColor: '#3B3B3B', borderRadius: 16 },
  phoneInput: { flex: 1, minWidth: 0, minHeight: 56, borderWidth: 1, borderColor: '#3B3B3B', borderRadius: 16, paddingHorizontal: 14, fontFamily: 'Manrope_500Medium', fontSize: 14 },
  passwordField: { minHeight: 56, borderRadius: 16, borderWidth: 1, borderColor: '#3B3B3B', flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 10 },
  passwordInput: { flex: 1, minWidth: 0, minHeight: 54, paddingVertical: 0, fontFamily: 'Manrope_500Medium', fontSize: 14 },
  passwordToggle: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  feedback: { marginTop: -4, lineHeight: 17 },
  submit: { minHeight: 54, borderRadius: 17, marginTop: 27 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
  dividerLine: { flex: 1, height: 1 },
  googleButton: { minHeight: 54, borderWidth: 1, borderRadius: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  googleIcon: { width: 20, height: 20, marginLeft: 2 },
  forgotPassword: { alignSelf: 'flex-start', paddingVertical: 2 },
  switchMode: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 22 },
  switchModeLeft: { alignSelf: 'flex-start', justifyContent: 'flex-start' },
  modalRoot: { flex: 1, alignItems: 'flex-end', paddingTop: 63, paddingHorizontal: 12 },
  modalBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(28,28,28,0.72)' },
  countrySheet: { width: '55%', maxWidth: 320, maxHeight: '82%', borderRadius: 20, borderWidth: 1, paddingTop: 17, paddingHorizontal: 16, paddingBottom: 17 },
  countryOption: { minHeight: 54, flexDirection: 'row', alignItems: 'center' },
  countryText: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  countryName: { flex: 1, marginLeft: 12 },
});
