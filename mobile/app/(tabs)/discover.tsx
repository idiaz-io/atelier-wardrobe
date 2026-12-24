import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAtelier } from '../../src/context/AtelierContext';
import { COLORS, RADII } from '../../src/constants/theme';

export default function DiscoverScreen() {
  const router = useRouter();
  const {
    profiles,
    garments,
    applyLookIds,
    looks,
    aiProvider,
    setAiProvider,
    hfToken,
    setHfToken,
    geminiApiKey,
    setGeminiApiKey,
    resetOnboarding,
  } = useAtelier();

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>COMMUNITY CLOSETS</Text>
        <Text style={styles.title}>Discover</Text>

        {profiles.map((p) => {
          const pieces = garments.filter((g) => g.creatorHandle === p.handle).slice(0, 3);
          return (
            <View key={p.id} style={styles.card}>
              <View style={styles.cardHead}>
                <Image source={{ uri: p.avatarUrl }} style={styles.avatar} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{p.displayName}</Text>
                  <Text style={styles.handle}>@{p.handle}</Text>
                </View>
                <Pressable
                  style={styles.tryBtn}
                  onPress={() => {
                    if (pieces.length) applyLookIds(pieces.map((x) => x.id));
                    router.push('/(tabs)');
                  }}
                >
                  <Text style={styles.tryBtnText}>Try On</Text>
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

        {looks.length > 0 && (
          <View style={{ gap: 10, marginTop: 8 }}>
            <Text style={styles.eyebrow}>CURATED LOOKBOOKS</Text>
            {looks.slice(0, 3).map((l) => (
              <Pressable
                key={l.id}
                style={styles.lookCard}
                onPress={() => {
                  applyLookIds(l.garmentIds);
                  router.push('/(tabs)');
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.lookTitle}>{l.title}</Text>
                  <Text style={styles.lookSub}>
                    {l.occasion} · @{l.creatorHandle}
                  </Text>
                </View>
                <Text style={styles.tryBtnTextDark}>Load →</Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={styles.settingsBox}>
          <Text style={styles.eyebrow}>AI TRY-ON SETUP (SESSION ONLY)</Text>
          <View style={styles.providerRow}>
            <Pressable
              style={[styles.pill, aiProvider === 'huggingface' && styles.pillActive]}
              onPress={() => setAiProvider('huggingface')}
            >
              <Text style={[styles.pillText, aiProvider === 'huggingface' && styles.pillTextActive]}>
                Free (FLUX 3)
              </Text>
            </Pressable>
            <Pressable
              style={[styles.pill, aiProvider === 'gemini' && styles.pillActive]}
              onPress={() => setAiProvider('gemini')}
            >
              <Text style={[styles.pillText, aiProvider === 'gemini' && styles.pillTextActive]}>
                Gemini (Ultra / Paid)
              </Text>
            </Pressable>
          </View>

          {aiProvider === 'huggingface' ? (
            <TextInput
              style={styles.input}
              placeholder="Hugging Face read token (hf_…)"
              placeholderTextColor={COLORS.inkMuted}
              secureTextEntry
              value={hfToken}
              onChangeText={setHfToken}
            />
          ) : (
            <TextInput
              style={styles.input}
              placeholder="Gemini API key (AIza…)"
              placeholderTextColor={COLORS.inkMuted}
              secureTextEntry
              value={geminiApiKey}
              onChangeText={setGeminiApiKey}
            />
          )}

          <Pressable
            style={styles.replayBtn}
            onPress={async () => {
              await resetOnboarding();
              router.replace('/onboarding');
            }}
          >
            <Text style={styles.replayText}>Replay Guided Setup</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.stage },
  scroll: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 110 : 100, gap: 14 },
  eyebrow: { fontSize: 10, fontWeight: '600', letterSpacing: 1.8, color: COLORS.inkMuted },
  title: { fontSize: 30, fontWeight: '400', color: COLORS.ink, letterSpacing: -0.5, marginBottom: 4 },
  card: {
    backgroundColor: 'rgba(255,255,255,0.68)',
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    padding: 16,
    gap: 12,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  name: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  handle: { fontSize: 12, color: COLORS.inkMuted },
  tryBtn: { backgroundColor: COLORS.ink, paddingHorizontal: 14, paddingVertical: 7, borderRadius: RADII.pill },
  tryBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '600' },
  tryBtnTextDark: { color: COLORS.ink, fontSize: 12, fontWeight: '600' },
  strip: { flexDirection: 'row', justifyContent: 'space-around', gap: 8 },
  stripImg: { width: 78, height: 96 },
  lookCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.65)',
    borderRadius: RADII.md,
    padding: 14,
  },
  lookTitle: { fontSize: 15, fontWeight: '500', color: COLORS.ink },
  lookSub: { fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  settingsBox: {
    backgroundColor: 'rgba(255,255,255,0.68)',
    borderRadius: RADII.lg,
    padding: 16,
    gap: 12,
    marginTop: 6,
  },
  providerRow: { flexDirection: 'row', gap: 8 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(18,18,17,0.06)',
  },
  pillActive: { backgroundColor: COLORS.ink },
  pillText: { fontSize: 12, fontWeight: '500', color: COLORS.inkSecondary },
  pillTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.hairline,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.ink,
  },
  replayBtn: { alignItems: 'center', paddingVertical: 8 },
  replayText: { fontSize: 12.5, fontWeight: '500', color: COLORS.inkSecondary, textDecorationLine: 'underline' },
});
