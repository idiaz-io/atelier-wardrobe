import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import * as Updates from 'expo-updates';
import { Ionicons } from '@expo/vector-icons';
import { useAtelier } from '../context/AtelierContext';
import { RADII } from '../constants/theme';

type UpdateState = 'idle' | 'available' | 'downloading' | 'ready' | 'restarting';

export function UpdateBanner() {
  const insets = useSafeAreaInsets();
  const { theme } = useAtelier();
  const [status, setStatus] = useState<UpdateState>('idle');
  const [dismissed, setDismissed] = useState(false);

  const lastCheckedRef = useRef<number>(0);
  const fetchPromiseRef = useRef<Promise<boolean> | null>(null);
  const reloadAfterFetchRef = useRef<boolean>(false);

  const downloadUpdate = useCallback(async (): Promise<boolean> => {
    if (fetchPromiseRef.current) return fetchPromiseRef.current;
    setStatus('downloading');
    const p = (async () => {
      try {
        const res = await Updates.fetchUpdateAsync();
        if (res.isNew) {
          setStatus('ready');
          if (reloadAfterFetchRef.current) {
            setStatus('restarting');
            await Updates.reloadAsync();
          }
          return true;
        }
        setStatus('idle');
        return false;
      } catch {
        setStatus('available');
        return false;
      } finally {
        fetchPromiseRef.current = null;
      }
    })();
    fetchPromiseRef.current = p;
    return p;
  }, []);

  const checkForUpdates = useCallback(
    async (force = false) => {
      if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return;
      const now = Date.now();
      if (!force && now - lastCheckedRef.current < 30_000) return;
      lastCheckedRef.current = now;

      try {
        const check = await Updates.checkForUpdateAsync();
        if (check.isAvailable) {
          setDismissed(false);
          setStatus('available');
          // Pre-download automatically in background so tapping Restart is instant
          void downloadUpdate();
        }
      } catch {
        // Silent fail when offline or temporarily unreachable
      }
    },
    [downloadUpdate]
  );

  useEffect(() => {
    void checkForUpdates(true);

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        if (status === 'ready' || status === 'available') {
          setDismissed(false);
        } else {
          void checkForUpdates(false);
        }
      }
    });

    return () => sub.remove();
  }, [checkForUpdates, status]);

  const handlePressRestart = async () => {
    if (status === 'restarting') return;
    if (status === 'ready') {
      setStatus('restarting');
      try {
        await Updates.reloadAsync();
      } catch {
        setStatus('ready');
      }
      return;
    }
    // If still downloading or queued, download and immediately restart when ready
    reloadAfterFetchRef.current = true;
    const ok = await downloadUpdate();
    if (ok) {
      setStatus('restarting');
      try {
        await Updates.reloadAsync();
      } catch {
        setStatus('ready');
      }
    }
  };

  if (dismissed || status === 'idle') return null;

  const isWorking = status === 'downloading' || status === 'restarting';
  const label =
    status === 'restarting'
      ? 'Restarting ATELIER…'
      : status === 'downloading'
        ? 'Downloading new update…'
        : 'New update ready · Tap to restart';

  return (
    <Animated.View
      entering={FadeInUp.duration(260)}
      exiting={FadeOutUp.duration(200)}
      style={[styles.host, { top: insets.top + 8 }]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.pill,
          {
            backgroundColor: theme.ctaBg,
            borderColor: theme.glassBorder,
          },
        ]}
      >
        <Pressable
          style={styles.mainTap}
          onPress={handlePressRestart}
          disabled={status === 'restarting'}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          {isWorking ? (
            <ActivityIndicator size="small" color={theme.ctaText} />
          ) : (
            <Ionicons name="refresh-circle" size={18} color={theme.ctaText} />
          )}
          <Text style={[styles.text, { color: theme.ctaText }]} numberOfLines={1}>
            {label}
          </Text>
        </Pressable>

        {!isWorking && (
          <Pressable
            style={styles.closeBtn}
            onPress={() => setDismissed(true)}
            hitSlop={10}
            accessibilityLabel="Dismiss update notice"
          >
            <Ionicons name="close" size={15} color={theme.ctaText} />
          </Pressable>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 10,
    paddingVertical: 10,
    gap: 8,
    maxWidth: 380,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 10,
  },
  mainTap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  text: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  closeBtn: {
    paddingLeft: 4,
    opacity: 0.72,
  },
});
