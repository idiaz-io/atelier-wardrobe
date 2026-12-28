import { Redirect, Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useAtelier } from '../../src/context/AtelierContext';

const TAB_META: Record<
  string,
  { label: string; activeIcon: keyof typeof Ionicons.glyphMap; inactiveIcon: keyof typeof Ionicons.glyphMap }
> = {
  index: { label: 'Fitting', activeIcon: 'sparkles', inactiveIcon: 'sparkles-outline' },
  closet: { label: 'Closet', activeIcon: 'grid', inactiveIcon: 'grid-outline' },
  scan: { label: 'Scan', activeIcon: 'scan', inactiveIcon: 'scan-outline' },
  discover: { label: 'Discover', activeIcon: 'compass', inactiveIcon: 'compass-outline' },
};

function FloatingGlassTabBar({ state, emitter, navigateToTab, navigation }: any) {
  const { theme } = useAtelier();
  return (
    <View style={styles.outerDock} pointerEvents="box-none">
      <View
        style={[
          styles.pillContainer,
          {
            backgroundColor: theme.tabBg,
            borderColor: theme.glassBorder,
          },
        ]}
      >
        <BlurView intensity={65} tint={theme.blurTint} style={StyleSheet.absoluteFill} />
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
                style={[
                  styles.tabBtn,
                  focused && { backgroundColor: theme.tabActiveBg },
                ]}
              >
                <Ionicons
                  name={focused ? meta.activeIcon : meta.inactiveIcon}
                  size={17}
                  color={focused ? theme.tabActiveText : theme.tabInactiveText}
                />
                <Text
                  style={[
                    styles.tabLabel,
                    { color: focused ? theme.tabActiveText : theme.tabInactiveText },
                  ]}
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
  const { ready, user, isDark } = useAtelier();
  if (ready && !user) {
    return <Redirect href="/login" />;
  }
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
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
    </>
  );
}

const styles = StyleSheet.create({
  outerDock: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: Platform.OS === 'ios' ? 20 : 12,
    alignItems: 'center',
  },
  pillContainer: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 32,
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 8,
  },
  pillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 5,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 26,
    gap: 2,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
