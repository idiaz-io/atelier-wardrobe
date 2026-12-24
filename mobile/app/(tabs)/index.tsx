import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ModelStage } from '../../src/components/ModelStage';
import { GarmentDial, type MobileDialRow } from '../../src/components/GarmentDial';
import { useAtelier } from '../../src/context/AtelierContext';
import { runVirtualTryOn } from '../../src/services/api';
import { COLORS, RADII } from '../../src/constants/theme';
import type { Garment } from '../../src/types';

export default function FittingScreen() {
  const router = useRouter();
  const {
    model,
    garments,
    equipped,
    setSlot,
    shuffleOutfit,
    fitOverrides,
    aiProvider,
    hfToken,
    geminiApiKey,
  } = useAtelier();

  const [aiLoading, setAiLoading] = useState(false);
  const [aiRenderUrl, setAiRenderUrl] = useState<string | null>(null);
  const [showAiRender, setShowAiRender] = useState(false);
  const [activeFlank, setActiveFlank] = useState<Garment | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const uppers = useMemo(
    () => garments.filter((g) => g.category === 'outerwear' || g.category === 'top' || g.category === 'dress'),
    [garments]
  );
  const bottoms = useMemo(() => garments.filter((g) => g.category === 'bottom'), [garments]);
  const shoes = useMemo(() => garments.filter((g) => g.category === 'footwear'), [garments]);

  const activeUpper = equipped.outerwear || equipped.top || equipped.dress || null;
  const activeBottom = equipped.bottom || null;
  const activeShoe = equipped.footwear || null;

  const dialRows: MobileDialRow[] = [
    {
      id: 'upper',
      items: uppers,
      activeId: activeUpper?.id || null,
      onSelect: (g) => {
        setShowAiRender(false);
        if (!g) {
          setSlot('outerwear', null);
          setSlot('top', null);
          setSlot('dress', null);
          return;
        }
        if (g.category === 'outerwear') setSlot('outerwear', g);
        else {
          setSlot('outerwear', null);
          setSlot(g.category, g);
        }
      },
    },
    {
      id: 'bottom',
      items: bottoms,
      activeId: activeBottom?.id || null,
      onSelect: (g) => {
        setShowAiRender(false);
        setSlot('bottom', g);
      },
    },
    {
      id: 'footwear',
      items: shoes,
      activeId: activeShoe?.id || null,
      compact: true,
      onSelect: (g) => {
        setShowAiRender(false);
        setSlot('footwear', g);
      },
    },
  ];

  const handleAiTryOn = async () => {
    const activeList = Object.values(equipped).filter((g): g is Garment => Boolean(g));
    if (!activeList.length) return;
    if (!hfToken && !geminiApiKey) {
      setStatusMsg('Add a free Hugging Face token or Gemini key in Discover → AI Setup.');
      setTimeout(() => router.push('/(tabs)/discover'), 900);
      return;
    }
    setAiLoading(true);
    setStatusMsg('Generating photorealistic try-on…');
    try {
      const res = await runVirtualTryOn({
        provider: aiProvider === 'gemini' && geminiApiKey ? 'gemini' : 'huggingface',
        modelImageBase64: model.photoUrl,
        garments: activeList.slice(0, 5).map((g) => ({
          imageBase64: g.cutoutUrl,
          category: g.category,
          title: g.title,
          colorName: g.colorName,
        })),
        outfitSummary: activeList.map((g) => `${g.colorName} ${g.title}`).join(', '),
        hfToken: hfToken || undefined,
        geminiApiKey: geminiApiKey || undefined,
      });
      if (res.ok && res.imageUrl) {
        setAiRenderUrl(res.imageUrl);
        setShowAiRender(true);
        setStatusMsg('');
      } else {
        setStatusMsg(res.message || 'Could not generate AI try-on right now.');
      }
    } catch {
      setStatusMsg('Unable to reach AI try-on service.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.screen}>
        {/* Minimal Parc Studio Centered Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>YOUR WARDROBE ({garments.length})</Text>
        </View>

        {/* Full-Body Model Stage with Floating Frosted Flank Pills */}
        <View style={styles.stageArea}>
          <ModelStage
            model={model}
            equipped={equipped}
            fitOverrides={fitOverrides}
            aiRenderUrl={aiRenderUrl}
            showAiRender={showAiRender}
            onPressFlank={(g) => setActiveFlank(g)}
            stageHeight={370}
          />
        </View>

        {/* Exact Parc Studio 3-Row Center-Locked Garment Dial */}
        <GarmentDial rows={dialRows} />

        {/* Subtle Floating Actions Row */}
        <View style={styles.actionsBar}>
          <Pressable style={styles.primaryAction} onPress={handleAiTryOn} disabled={aiLoading}>
            {aiLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="sparkles" size={13} color="#FFFFFF" />
            )}
            <Text style={styles.primaryActionText}>{aiLoading ? 'Rendering…' : 'AI Try-On'}</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryAction}
            onPress={() => {
              setShowAiRender(false);
              shuffleOutfit();
            }}
          >
            <Ionicons name="shuffle-outline" size={15} color={COLORS.ink} />
            <Text style={styles.secondaryActionText}>Shuffle</Text>
          </Pressable>

          {aiRenderUrl && (
            <Pressable style={styles.secondaryAction} onPress={() => setShowAiRender((v) => !v)}>
              <Text style={styles.secondaryActionText}>{showAiRender ? 'Live' : 'Render'}</Text>
            </Pressable>
          )}
        </View>

        {statusMsg ? <Text style={styles.status}>{statusMsg}</Text> : null}

        {/* Minimal Detail Sheet when tapping a floating flank pill */}
        <Modal visible={Boolean(activeFlank)} transparent animationType="fade" onRequestClose={() => setActiveFlank(null)}>
          <Pressable style={styles.backdrop} onPress={() => setActiveFlank(null)}>
            <View style={styles.sheet}>
              {activeFlank && (
                <>
                  <Text style={styles.sheetCat}>{activeFlank.category.toUpperCase()}</Text>
                  <Text style={styles.sheetTitle}>{activeFlank.title}</Text>
                  <Text style={styles.sheetMeta}>
                    {activeFlank.colorName} · {activeFlank.brand}
                  </Text>
                  <Pressable
                    style={[styles.secondaryAction, { alignSelf: 'flex-start', marginTop: 14 }]}
                    onPress={() => {
                      setSlot(activeFlank.category, null);
                      setActiveFlank(null);
                    }}
                  >
                    <Text style={[styles.secondaryActionText, { color: COLORS.warn }]}>Remove from outfit</Text>
                  </Pressable>
                </>
              )}
            </View>
          </Pressable>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.stage },
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: Platform.OS === 'ios' ? 92 : 84,
  },
  header: { paddingVertical: 6, alignItems: 'center' },
  headerTitle: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.ink,
  },
  stageArea: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  primaryActionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  secondaryActionText: { color: COLORS.ink, fontSize: 12, fontWeight: '500' },
  status: { fontSize: 11.5, color: COLORS.inkSecondary, marginTop: 4, textAlign: 'center', paddingHorizontal: 20 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,18,17,0.32)',
    justifyContent: 'flex-end',
    padding: 18,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 20,
    gap: 4,
  },
  sheetCat: { fontSize: 10, letterSpacing: 1.5, color: COLORS.inkMuted, fontWeight: '600' },
  sheetTitle: { fontSize: 20, fontWeight: '500', color: COLORS.ink },
  sheetMeta: { fontSize: 13, color: COLORS.inkSecondary },
});
