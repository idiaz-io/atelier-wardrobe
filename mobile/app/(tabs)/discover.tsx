import { useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { Ionicons } from '@expo/vector-icons';
import { useAtelier } from '../../src/context/AtelierContext';
import { RADII } from '../../src/constants/theme';

export default function DiscoverScreen() {
  const router = useRouter();
  const {
    user,
    signOut,
    profiles,
    garments,
    applyLookIds,
    looks,
    resetOnboarding,
    theme,
    isDark,
    setThemeMode,
    comboCacheCount,
  } = useAtelier();
  const [updateMsg, setUpdateMsg] = useState('');

  const handleManualUpdateCheck = async () => {
    if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) {
      setUpdateMsg('OTA updates run automatically in TestFlight / App Store builds.');
      return;
    }
    setUpdateMsg('Checking for updates…');
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        setUpdateMsg("You're on the latest version.");
        return;
      }
      setUpdateMsg('Downloading update & restarting…');
      const res = await Updates.fetchUpdateAsync();
      if (res.isNew) {
        await Updates.reloadAsync();
      } else {
        setUpdateMsg("You're on the latest version.");
      }
    } catch {
      setUpdateMsg('Could not check for updates right now.');
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.stage }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Editorial Concept B Header + Light/Dark Theme Switcher */}
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.ink }]}>Discover</Text>

          <View style={[styles.themeSwitch, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <Pressable
              style={[styles.themeBtn, !isDark && { backgroundColor: theme.ctaBg }]}
              onPress={() => setThemeMode('light')}
            >
              <Ionicons name="sunny-outline" size={13} color={!isDark ? theme.ctaText : theme.inkSecondary} />
              <Text style={[styles.themeText, { color: !isDark ? theme.ctaText : theme.inkSecondary }]}>Light</Text>
            </Pressable>
            <Pressable
              style={[styles.themeBtn, isDark && { backgroundColor: theme.ctaBg }]}
              onPress={() => setThemeMode('dark')}
            >
              <Ionicons name="moon-outline" size={13} color={isDark ? theme.ctaText : theme.inkSecondary} />
              <Text style={[styles.themeText, { color: isDark ? theme.ctaText : theme.inkSecondary }]}>Dark</Text>
            </Pressable>
          </View>
        </View>

        {/* Signed-In Account Summary Bar (no sign-in option on Discover) */}
        {user && (
          <View style={[styles.accountBar, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <View style={[styles.accountAvatar, { backgroundColor: theme.ctaBg }]}>
              <Text style={[styles.accountInitial, { color: theme.ctaText }]}>
                {(user.displayName || user.email || 'A').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.accountName, { color: theme.ink }]} numberOfLines={1}>
                {user.displayName || 'ATELIER Member'}
              </Text>
              <Text style={[styles.accountMeta, { color: theme.inkSecondary }]} numberOfLines={1}>
                {user.email || `@${user.handle || 'member'}`} · Cloud Synced
              </Text>
            </View>
            <Pressable
              style={[styles.signOutPill, { backgroundColor: theme.pillBg }]}
              onPress={async () => {
                await signOut();
                router.replace('/login');
              }}
            >
              <Text style={[styles.signOutText, { color: theme.ink }]}>Sign Out</Text>
            </Pressable>
          </View>
        )}

        {comboCacheCount > 0 && (
          <View style={[styles.cacheBanner, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
            <Ionicons name="sparkles" size={14} color={theme.valid} />
            <Text style={[styles.cacheText, { color: theme.inkSecondary }]}>
              {comboCacheCount} realistic outfit {comboCacheCount === 1 ? 'combo' : 'combos'} cached for instant try-on
            </Text>
          </View>
        )}

        {/* Curated Lookbooks 2-Column Editorial Portrait Cards */}
        {looks.length > 0 && (
          <View style={{ gap: 10 }}>
            <Text style={[styles.eyebrow, { color: theme.inkMuted }]}>CURATED LOOKBOOKS</Text>
            <View style={styles.lookGrid}>
              {looks.slice(0, 4).map((l) => {
                const lookPieces = l.garmentIds
                  .map((id) => garments.find((g) => g.id === id))
                  .filter((g): g is NonNullable<typeof g> => Boolean(g));
                const mainPiece = lookPieces[0];
                const sidePieces = lookPieces.slice(1, 3);
                return (
                  <View
                    key={l.id}
                    style={[styles.lookCard, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}
                  >
                    <View style={[styles.lookVisual, { backgroundColor: theme.surfaceMuted }]}>
                      {mainPiece ? (
                        <Image source={{ uri: mainPiece.cutoutUrl }} style={styles.lookMainPiece} resizeMode="contain" />
                      ) : null}
                      {sidePieces.length > 0 && (
                        <View style={styles.lookSideStack}>
                          {sidePieces.map((sp) => (
                            <View
                              key={sp.id}
                              style={[styles.lookSideChip, { backgroundColor: theme.glassStrong, borderColor: theme.glassBorder }]}
                            >
                              <Image source={{ uri: sp.cutoutUrl }} style={styles.lookFloatImg} resizeMode="contain" />
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                    <View style={styles.lookInfo}>
                      <Text style={[styles.lookTitle, { color: theme.ink }]} numberOfLines={1}>
                        {l.title}
                      </Text>
                      <View style={styles.lookFooter}>
                        <Text style={[styles.lookHandle, { color: theme.inkMuted }]} numberOfLines={1}>
                          @{l.creatorHandle}
                        </Text>
                        <Pressable
                          style={[styles.trySmallBtn, { backgroundColor: theme.ctaBg }]}
                          onPress={() => {
                            applyLookIds(l.garmentIds);
                            router.push('/(tabs)');
                          }}
                        >
                          <Text style={[styles.trySmallText, { color: theme.ctaText }]}>Try Look</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Community Closets */}
        {profiles.length > 0 && (
          <View style={{ gap: 10 }}>
            <Text style={[styles.eyebrow, { color: theme.inkMuted }]}>COMMUNITY CLOSETS</Text>
            {profiles.map((p) => {
              const pieces = garments.filter((g) => g.creatorHandle === p.handle).slice(0, 3);
              return (
                <View key={p.id} style={[styles.card, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
                  <View style={styles.cardHead}>
                    <Image source={{ uri: p.avatarUrl }} style={styles.avatar} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.name, { color: theme.ink }]}>{p.displayName}</Text>
                      <Text style={[styles.handle, { color: theme.inkMuted }]}>@{p.handle}</Text>
                    </View>
                    <Pressable
                      style={[styles.tryBtn, { backgroundColor: theme.ctaBg }]}
                      onPress={() => {
                        if (pieces.length) applyLookIds(pieces.map((x) => x.id));
                        router.push('/(tabs)');
                      }}
                    >
                      <Text style={[styles.tryBtnText, { color: theme.ctaText }]}>Try On</Text>
                    </Pressable>
                  </View>
                  <View style={styles.strip}>
                    {pieces.map((g) => (
                      <Image key={g.id} source={{ uri: g.cutoutUrl }} style={styles.stripImg} resizeMode="contain" />
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <View style={styles.footerBox}>
          <Pressable style={styles.replayBtn} onPress={handleManualUpdateCheck}>
            <Text style={[styles.replayText, { color: theme.inkSecondary }]}>Check for Updates</Text>
          </Pressable>
          {updateMsg ? (
            <Text style={{ fontSize: 11.5, color: theme.inkMuted, textAlign: 'center' }}>{updateMsg}</Text>
          ) : null}
          <Pressable
            style={styles.replayBtn}
            onPress={async () => {
              await resetOnboarding();
              router.replace('/onboarding');
            }}
          >
            <Text style={[styles.replayText, { color: theme.inkSecondary }]}>Replay Guided Setup</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 112 : 100,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 30, fontWeight: '500', letterSpacing: -0.6 },
  themeSwitch: {
    flexDirection: 'row',
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  themeText: { fontSize: 11.5, fontWeight: '600' },
  accountBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  accountAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountInitial: { fontSize: 15, fontWeight: '700' },
  accountName: { fontSize: 14.5, fontWeight: '600' },
  accountMeta: { fontSize: 11.5, marginTop: 1 },
  signOutPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  signOutText: { fontSize: 11.5, fontWeight: '600' },
  cacheBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  cacheText: { fontSize: 12, fontWeight: '500' },
  eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.8 },
  lookGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  lookCard: {
    width: '48%',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  lookVisual: {
    width: '100%',
    height: 168,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  lookMainPiece: { width: '72%', height: '94%' },
  lookSideStack: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    gap: 6,
  },
  lookSideChip: {
    width: 40,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lookFloatImg: { width: '100%', height: '100%' },
  lookInfo: {
    padding: 11,
    gap: 8,
  },
  lookTitle: { fontSize: 13, fontWeight: '600' },
  lookFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  lookHandle: { fontSize: 11, flex: 1 },
  trySmallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  trySmallText: { fontSize: 10.5, fontWeight: '700' },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  name: { fontSize: 14.5, fontWeight: '600' },
  handle: { fontSize: 12 },
  tryBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: RADII.pill },
  tryBtnText: { fontSize: 11.5, fontWeight: '700' },
  strip: { flexDirection: 'row', justifyContent: 'space-around', gap: 8 },
  stripImg: { width: 78, height: 96 },
  footerBox: { alignItems: 'center', paddingTop: 4 },
  replayBtn: { alignItems: 'center', paddingVertical: 8 },
  replayText: { fontSize: 12.5, fontWeight: '500', textDecorationLine: 'underline' },
});
