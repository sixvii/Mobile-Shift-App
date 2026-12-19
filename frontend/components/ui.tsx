import { ReactNode } from 'react';
import { Pressable, PressableProps, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ArrowLeft, Plus } from 'lucide-react-native';
import { usePalette } from '@/lib/theme';
import { useAppStore } from '@/lib/store';

export function Page({ children }: { children: ReactNode }) {
  const c = usePalette();
  return (
    <View style={[styles.page, { backgroundColor: c.background }]}>
      {children}
    </View>
  );
}

export function ScreenTitle({ eyebrow, title, action, showBack = true }: {
  eyebrow?: string;
  title: string;
  action?: ReactNode;
  showBack?: boolean;
}) {
  const c = usePalette();
  return (
    <View style={styles.titleRow}>
      {showBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go to Home"
          onPress={() => router.replace('/')}
          style={styles.titleSide}>
          <ArrowLeft color={c.text} size={21} strokeWidth={2} />
        </Pressable>
      ) : null}
      <View style={styles.titleContent}>
        {eyebrow ? <Text style={[styles.eyebrow, { color: c.muted }]}>{eyebrow.toUpperCase()}</Text> : null}
        <Text style={[styles.screenTitle, { color: c.text }]}>{title}</Text>
      </View>
      <View style={styles.titleSide}>{action}</View>
    </View>
  );
}

export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const c = usePalette();
  const isDark = useAppStore((state) => state.theme === 'dark');
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionTitle, { color: c.text }]}>{title}</Text>
      {action ? <Pressable onPress={onAction}><Text style={[styles.actionText, { color: isDark ? '#FFFFFF' : c.accent }]}>{action}</Text></Pressable> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  return <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }, style]}>{children}</View>;
}

export function Label({ children, color, size = 13, weight = 'regular', style, numberOfLines }: {
  children: ReactNode;
  color?: string;
  size?: number;
  weight?: 'regular' | 'medium' | 'semibold' | 'bold' | 'extra';
  style?: object;
  numberOfLines?: number;
}) {
  const c = usePalette();
  const font = {
    regular: 'Manrope_400Regular',
    medium: 'Manrope_500Medium',
    semibold: 'Manrope_600SemiBold',
    bold: 'Manrope_700Bold',
    extra: 'Manrope_800ExtraBold',
  }[weight];
  return <Text numberOfLines={numberOfLines} style={[{ color: color ?? c.text, fontSize: size, fontFamily: font }, style]}>{children}</Text>;
}

export function IconButton({ icon: Icon, onPress, label, size = 42 }: {
  icon: React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;
  onPress: () => void;
  label: string;
  size?: number;
}) {
  const c = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { width: size, height: size, backgroundColor: c.surface, borderColor: c.line, opacity: pressed ? 0.7 : 1 }]}>
      <Icon color={c.text} size={19} strokeWidth={1.9} />
    </Pressable>
  );
}

export function PrimaryButton({ title, onPress, icon = true, style, titleColor, disabled = false }: {
  title: string;
  onPress: () => void;
  icon?: boolean;
  style?: StyleProp<ViewStyle>;
  titleColor?: string;
  disabled?: boolean;
}) {
  const c = usePalette();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.primaryButton, { backgroundColor: c.accent, opacity: disabled ? 0.55 : pressed ? 0.86 : 1 }, style]}>
      {icon ? <Plus size={18} color={c.accentInk} strokeWidth={2.2} /> : null}
      <Label color={titleColor ?? c.accentInk} size={13} weight="bold">{title}</Label>
    </Pressable>
  );
}

export function Pill({ children, active, onPress, color }: { children: ReactNode; active?: boolean; onPress?: () => void; color?: string }) {
  const c = usePalette();
  return (
    <Pressable onPress={onPress} disabled={!onPress}
      style={[styles.pill, { backgroundColor: active ? (color ?? c.accent) : c.elevated, borderColor: active ? (color ?? c.accent) : c.line }]}>
      <Label size={11} weight="semibold" color={active ? c.accentInk : c.secondary}>{children}</Label>
    </Pressable>
  );
}

export function MotionCard({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: ViewStyle }) {
  return <Animated.View entering={FadeInDown.delay(delay).duration(450)} style={style}>{children}</Animated.View>;
}

export function RoundAdd({ onPress }: { onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Add new item" onPress={onPress}
      style={({ pressed }) => [styles.roundAdd, { backgroundColor: c.accent, opacity: pressed ? 0.8 : 1 }]}>
      <Plus size={21} color={c.accentInk} strokeWidth={2.3} />
    </Pressable>
  );
}

export const sharedStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  divider: { height: StyleSheet.hairlineWidth, width: '100%' },
});

export function MutedText({ children, style }: { children: ReactNode; style?: object }) {
  const c = usePalette();
  return <Text style={[{ color: c.secondary, fontSize: 12, fontFamily: 'Manrope_500Medium' }, style]}>{children}</Text>;
}

export type ButtonProps = PressableProps;
export { usePalette };

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: '100%', minWidth: 0, overflow: 'hidden' },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 22 },
  titleSide: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  titleContent: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  eyebrow: { fontFamily: 'Manrope_700Bold', fontSize: 10, letterSpacing: 1.4, marginBottom: 5, textAlign: 'center' },
  screenTitle: { fontFamily: 'Manrope_800ExtraBold', fontSize: 15, letterSpacing: -0.6, textAlign: 'center' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginTop: 25 },
  sectionTitle: { fontFamily: 'Manrope_700Bold', fontSize: 13, letterSpacing: -0.3 },
  actionText: { fontFamily: 'Manrope_700Bold', fontSize: 12 },
  card: { borderWidth: 1, borderRadius: 22, padding: 17 },
  iconButton: { borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { minHeight: 48, borderRadius: 16, paddingHorizontal: 17, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 30, borderWidth: 1 },
  roundAdd: { height: 42, width: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
