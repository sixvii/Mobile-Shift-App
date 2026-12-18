import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';
import { useAppStore } from '@/lib/store';
import { getAccountToken } from '@/lib/auth';
import { colors } from '@/lib/theme';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const mode = useAppStore((state) => state.theme);
  const hasHydrated = useAppStore((state) => state.hasHydrated);
  const onboardingComplete = useAppStore((state) => state.onboardingComplete);
  const pathname = usePathname();
  const [showLogoIntro, setShowLogoIntro] = useState(true);
  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [logoScale] = useState(() => new Animated.Value(0.82));
  const useNativeDriver = Platform.OS !== 'web';

  useEffect(() => {
    if ((loaded || error) && hasHydrated) void SplashScreen.hideAsync();
  }, [loaded, error, hasHydrated]);

  useEffect(() => {
    if (!hasHydrated) return;
    void getAccountToken().then((token) => {
      if (!token) return;
      useAppStore.getState().setAuthToken(token);
      void useAppStore.getState().pullRemoteState();
    });
  }, [hasHydrated]);

  useEffect(() => {
    if ((!loaded && !error) || !hasHydrated) return;

    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, { toValue: 1, duration: 350, useNativeDriver }),
        Animated.sequence([
          Animated.timing(logoScale, { toValue: 1.08, duration: 500, useNativeDriver }),
          Animated.timing(logoScale, { toValue: 1, duration: 180, useNativeDriver }),
        ]),
      ]),
      Animated.delay(350),
      Animated.timing(logoOpacity, { toValue: 0, duration: 300, useNativeDriver }),
    ]);

    animation.start(({ finished }) => {
      if (finished) setShowLogoIntro(false);
    });

    return () => animation.stop();
  }, [loaded, error, hasHydrated, logoOpacity, logoScale, useNativeDriver]);

  useEffect(() => {
    if (hasHydrated && !onboardingComplete && pathname !== '/welcome' && pathname !== '/account') {
      router.replace('./welcome');
    }
  }, [hasHydrated, onboardingComplete, pathname]);

  if ((!loaded && !error) || !hasHydrated) return null;

  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors[mode].background } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="welcome" />
        <Stack.Screen name="account" />
        <Stack.Screen name="jobs" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="appointments" />
        <Stack.Screen name="timesheets" />
      </Stack>
      {showLogoIntro ? (
        <View pointerEvents="auto" style={[styles.logoIntro, { backgroundColor: colors[mode].background }]}>
          <Animated.Image
            source={require('../assets/images/logo.png')}
            resizeMode="contain"
            style={[
              styles.logoIntroImage,
              mode === 'dark' && styles.logoIntroImageDark,
              { opacity: logoOpacity, transform: [{ scale: logoScale }] },
            ]}
          />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  logoIntro: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    elevation: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoIntroImage: { width: 96, height: 64 },
  logoIntroImageDark: { tintColor: '#FFFFFF' },
});
