import { Ionicons } from '@expo/vector-icons';
import { router, Tabs, usePathname } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Tappable } from '@/components/Tappable';
import { FontFamily, Radius, Spacing, Type } from '@/constants/theme';
import { useResponsive } from '@/hooks/use-responsive';
import { useScreenTitle } from '@/hooks/use-screen-title';
import { useTheme } from '@/hooks/use-theme';
import { useT } from '@/i18n';

type IoniconName = keyof typeof Ionicons.glyphMap;
type TabDef = { name: 'index' | 'explore' | 'money' | 'profile'; href: '/' | '/explore' | '/money' | '/profile'; label: string; icon: IoniconName; iconOutline: IoniconName };

/** Four destinations with Ionicons; a left rail replaces the bottom bar on wide web (≥ 900 px). */
export default function TabsLayout() {
  const t = useT();
  const theme = useTheme();
  const { isWide } = useResponsive();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  const tabs: TabDef[] = [
    { name: 'index', href: '/', label: t.tabs.home, icon: 'home', iconOutline: 'home-outline' },
    { name: 'explore', href: '/explore', label: t.tabs.explore, icon: 'compass', iconOutline: 'compass-outline' },
    { name: 'money', href: '/money', label: t.tabs.money, icon: 'wallet', iconOutline: 'wallet-outline' },
    { name: 'profile', href: '/profile', label: t.tabs.profile, icon: 'person', iconOutline: 'person-outline' },
  ];

  const activeTab = tabs.find((tab) => (tab.href === '/' ? pathname === '/' : pathname.startsWith(tab.href)));
  useScreenTitle(activeTab ? `${activeTab.label} · ${t.appName}` : t.appName, { header: false });

  return (
    <View style={styles.row}>
      {isWide ? (
        <View style={[styles.rail, { backgroundColor: theme.surface, borderColor: theme.border, paddingTop: insets.top + Spacing.x6 }]} accessibilityRole="tablist">
          <AppText variant="heading" style={styles.brand}>
            {t.appName}
          </AppText>
          {tabs.map((tab) => {
            const active = tab.href === '/' ? pathname === '/' : pathname.startsWith(tab.href);
            return (
              <Tappable
                key={tab.name}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected: active }}
                pressScale={false}
                onPress={() => router.navigate(tab.href)}
                style={[styles.railItem, active && { backgroundColor: theme.primarySoft }]}>
                <Ionicons name={active ? tab.icon : tab.iconOutline} size={22} color={active ? theme.primary : theme.textSecondary} />
                <Text style={[Type.label, { color: active ? theme.primary : theme.text, fontFamily: FontFamily }]}>{tab.label}</Text>
              </Tappable>
            );
          })}
        </View>
      ) : null}
      <View style={styles.content}>
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: theme.primary,
            tabBarInactiveTintColor: theme.textSecondary,
            tabBarLabelStyle: { fontSize: 12, fontWeight: '500', fontFamily: FontFamily },
            tabBarStyle: isWide ? { display: 'none' } : { backgroundColor: theme.surface, borderTopColor: theme.border },
            sceneStyle: { backgroundColor: theme.bg },
          }}>
          {tabs.map((tab) => (
            <Tabs.Screen
              key={tab.name}
              name={tab.name}
              options={{
                title: tab.label,
                tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? tab.icon : tab.iconOutline} size={24} color={typeof color === 'string' ? color : theme.text} />,
              }}
            />
          ))}
        </Tabs>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  content: { flex: 1 },
  rail: { width: 232, borderRightWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.x3, gap: Spacing.x1 },
  brand: { paddingHorizontal: Spacing.x3, paddingBottom: Spacing.x4 },
  railItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.x3, paddingHorizontal: Spacing.x3, minHeight: 48, borderRadius: Radius.md },
});
