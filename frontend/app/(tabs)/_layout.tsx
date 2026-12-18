import { Tabs } from 'expo-router';
import { Image } from 'react-native';
import { usePalette } from '@/lib/theme';

const icons = {
  index: require('../../assets/menu/home.png'),
  schedule: require('../../assets/menu/schedule.png'),
  finance: require('../../assets/menu/analytics.png'),
  records: require('../../assets/menu/records.png'),
  profile: require('../../assets/menu/profile.png'),
} as const;

export default function TabLayout() {
  const colors = usePalette();

  return (
    <Tabs
      screenOptions={({ route }) => {
        const icon = icons[route.name as keyof typeof icons] ?? icons.index;
        return {
          headerShown: false,
          tabBarShowLabel: false,
          tabBarActiveTintColor: colors.text,
          tabBarInactiveTintColor: colors.text,
          tabBarStyle: {
            width: '98%',
            alignSelf: 'center',
            backgroundColor: colors.background,
            borderTopWidth: 0,
            borderTopLeftRadius: 0,
            borderTopRightRadius: 0,
            borderBottomLeftRadius: 42,
            borderBottomRightRadius: 42,
            height: 84,
            marginBottom: 4,
            paddingTop: 9,
            paddingBottom: 9,
            elevation: 0,
          },
          tabBarIcon: ({ color }) => (
            <Image source={icon} resizeMode="contain" style={{ width: 23, height: 23, tintColor: color }} />
          ),
        };
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarLabel: '', tabBarAccessibilityLabel: 'Home' }} />
      <Tabs.Screen name="schedule" options={{ title: 'Schedule', tabBarLabel: '', tabBarAccessibilityLabel: 'Schedule' }} />
      <Tabs.Screen name="finance" options={{ title: 'Finance', tabBarLabel: '', tabBarAccessibilityLabel: 'Finance' }} />
      <Tabs.Screen name="records" options={{ title: 'Records', tabBarLabel: '', tabBarAccessibilityLabel: 'Records' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarLabel: '', tabBarAccessibilityLabel: 'Profile' }} />
    </Tabs>
  );
}
