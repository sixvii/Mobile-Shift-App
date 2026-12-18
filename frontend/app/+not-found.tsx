import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Label, usePalette } from '@/components/ui';

export default function NotFoundScreen() {
  const c = usePalette();
  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <Label size={22} weight="extra">This screen isn’t here.</Label>
      <Link href="/" style={[styles.link, { color: c.accent }]}>Back to Shiftly</Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  link: { fontFamily: 'Manrope_700Bold', fontSize: 13, marginTop: 16 },
});
