import { Tabs } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../../src/constants/theme';

const TAB_META: Record<
  string,
  { label: string; activeIcon: keyof typeof Ionicons.glyphMap; inactiveIcon: keyof typeof Ionicons.glyphMap }
> = {
  index: { label: 'Fitting', activeIcon: 'sparkles', inactiveIcon: 'sparkles-outline' },
  closet: { label: 'Closet', activeIcon: 'grid', inactiveIcon: 'grid-outline' },
  scan: { label: 'Scan', activeIcon: 'camera', inactiveIcon: 'camera-outline' },
  discover: { label: 'Discover', activeIcon: 'compass', inactiveIcon: 'compass-outline' },
};

function FloatingGlassTabBar({ state, emitter, navigateToTab, navigation }: any) {
  return (
    <View style={styles.outerDock} pointerEvents="box-none">
      <View style={styles.pillContainer}>
        <BlurView intensity={65} tint="light" style={StyleSheet.absoluteFill} />
        <View style={styles.pillInner} role="tablist">
          {state.routes.map((route: any, index: number) => {
            const focused = state.index === index;
            const meta = TAB_META[route.name] || {
              label: route.name,
              activeIcon: 'ellipse',
              inactiveIcon: 'ellipse-outline',
            };
            const onPress = () => {
              const event = emitter?.emit
                ? emitter.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  })
                : navigation?.emit?.({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
              if (!focused && !event?.defaultPrevented) {
                if (typeof navigateToTab === 'function') {
                  navigateToTab(route.key);
                } else {
                  navigation?.navigate?.(route.name);
                }
              }
            };
            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                accessibilityRole="tab"
                accessibilityLabel={meta.label}
                accessibilityState={{ selected: focused }}
                style={[styles.tabBtn, focused && styles.tabBtnActive]}
              >
                <Ionicons
                  name={focused ? meta.activeIcon : meta.inactiveIcon}
                  size={18}
                  color={focused ? '#FFFFFF' : COLORS.inkMuted}
                />
                <Text
                  style={[styles.tabLabel, { color: focused ? '#FFFFFF' : COLORS.inkMuted }]}
                  numberOfLines={1}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const renderTabBar = (props: any) => <FloatingGlassTabBar {...props} />;

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={renderTabBar}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Fitting' }} />
      <Tabs.Screen name="closet" options={{ title: 'Closet' }} />
      <Tabs.Screen name="scan" options={{ title: 'Scan' }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  outerDock: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: Platform.OS === 'ios' ? 22 : 14,
    alignItems: 'center',
  },
  pillContainer: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 34,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.92)',
    shadowColor: '#121211',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 8,
  },
  pillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 5,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabBtnActive: {
    backgroundColor: COLORS.ink,
  },
  tabLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
