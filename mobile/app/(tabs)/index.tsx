import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { ModelStage } from '../../src/components/ModelStage';
import { GarmentDial, type MobileDialRow } from '../../src/components/GarmentDial';
import { useAtelier } from '../../src/context/AtelierContext';
import { runVirtualTryOn } from '../../src/services/api';
import { COLORS, RADII } from '../../src/constants/theme';
import { writeTempShareImage } from '../../src/utils/mediaStorage';
import { buildOutfitTryOnInstructions, resolveGarmentFit } from '../../src/utils/outfitLogic';
import type { Garment, GarmentSilhouette, SavedLook } from '../../src/types';

type DialMode = 'outerwear' | 'tops' | 'accessories';

const BOTTOM_SILHOUETTES: Array<{ id: GarmentSilhouette; label: string }> = [
  { id: 'fitted', label: 'Fitted' },
  { id: 'tailored', label: 'Tailored' },
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'wide-leg', label: 'Wide-Leg' },
  { id: 'baggy', label: 'Baggy' },
];

const UPPER_SILHOUETTES: Array<{ id: GarmentSilhouette; label: string }> = [
  { id: 'fitted', label: 'Fitted' },
  { id: 'tailored', label: 'Tailored' },
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'oversized', label: 'Oversized' },
  { id: 'cropped', label: 'Cropped' },
];

export default function FittingScreen() {
  const router = useRouter();
  const {
    model,
    garments,
    equipped,
    setSlot,
    applyLookIds,
    shuffleOutfit,
    fitOverrides,
    updateFit,
    savedLooks,
    saveLook,
    deleteSavedLook,
    catalogError,
    refreshCatalog,
    aiProvider,
    hfToken,
    geminiApiKey,
  } = useAtelier();

  const [dialMode, setDialMode] = useState<DialMode>('outerwear');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRenderUrl, setAiRenderUrl] = useState<string | null>(null);
  const [showAiRender, setShowAiRender] = useState(false);
  const [activeFlank, setActiveFlank] = useState<Garment | null>(null);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const outerwearList = useMemo(() => garments.filter((g) => g.category === 'outerwear'), [garments]);
  const topsList = useMemo(
    () => garments.filter((g) => g.category === 'top' || g.category === 'dress'),
    [garments]
  );
  const bottoms = useMemo(() => garments.filter((g) => g.category === 'bottom'), [garments]);
  const shoes = useMemo(() => garments.filter((g) => g.category === 'footwear'), [garments]);
  const headwearList = useMemo(() => garments.filter((g) => g.category === 'headwear'), [garments]);
  const accessoryList = useMemo(() => garments.filter((g) => g.category === 'accessory'), [garments]);

  const activeOuter = equipped.outerwear || null;
  const activeInnerTop = equipped.top || equipped.dress || null;
  const activeBottom = equipped.bottom || null;
  const activeShoe = equipped.footwear || null;
  const activeHat = equipped.headwear || null;
  const activeAccessory = equipped.accessory || null;

  const dialRows: MobileDialRow[] = useMemo(() => {
    if (dialMode === 'accessories') {
      return [
        {
          id: 'headwear',
          items: headwearList,
          activeId: activeHat?.id || null,
          compact: true,
          onSelect: (g) => {
            setShowAiRender(false);
            setSlot('headwear', g);
          },
        },
        {
          id: 'accessory',
          items: accessoryList,
          activeId: activeAccessory?.id || null,
          onSelect: (g) => {
            setShowAiRender(false);
            setSlot('accessory', g);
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
    }

    const row1: MobileDialRow =
      dialMode === 'outerwear'
        ? {
            id: 'outerwear',
            items: outerwearList,
            activeId: activeOuter?.id || null,
            onSelect: (g) => {
              setShowAiRender(false);
              setSlot('outerwear', g);
            },
          }
        : {
            id: 'tops',
            items: topsList,
            activeId: activeInnerTop?.id || null,
            onSelect: (g) => {
              setShowAiRender(false);
              if (!g) {
                setSlot('top', null);
                setSlot('dress', null);
                return;
              }
              if (g.category === 'dress') {
                setSlot('top', null);
                setSlot('bottom', null);
                setSlot('dress', g);
              } else {
                setSlot('dress', null);
                setSlot('top', g);
              }
            },
          };

    return [
      row1,
      {
        id: 'bottom',
        items: bottoms,
        activeId: activeBottom?.id || null,
        onSelect: (g) => {
          setShowAiRender(false);
          if (g) setSlot('dress', null);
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
  }, [
    dialMode,
    outerwearList,
    topsList,
    bottoms,
    shoes,
    headwearList,
    accessoryList,
    activeOuter,
    activeInnerTop,
    activeBottom,
    activeShoe,
    activeHat,
    activeAccessory,
    setSlot,
  ]);

  const handleAiTryOn = async () => {
    const activeList = Object.values(equipped).filter((g): g is Garment => Boolean(g));
    if (!activeList.length) return;
    if (!geminiApiKey && !hfToken) {
      setStatusMsg('Add your Gemini API key (Nano Banana) in Discover → AI Setup.');
      setTimeout(() => router.push('/(tabs)/discover'), 900);
      return;
    }
    const useGemini = Boolean(geminiApiKey) && (aiProvider === 'gemini' || !hfToken);
    setAiLoading(true);
    setStatusMsg(useGemini ? 'Rendering outfit with Nano Banana…' : 'Generating photorealistic try-on…');
    try {
      const wearingInstructions = buildOutfitTryOnInstructions(activeList.slice(0, 5), equipped, fitOverrides);
      const res = await runVirtualTryOn({
        provider: useGemini ? 'gemini' : 'huggingface',
        modelImageBase64: model.photoUrl,
        garments: activeList.slice(0, 5).map((g) => ({
          imageBase64: g.cutoutUrl,
          category: g.category,
          title: g.title,
          colorName: g.colorName,
        })),
        outfitSummary: activeList.map((g) => `${g.colorName} ${g.title}`).join(', '),
        wearingInstructions,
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

  const handleSaveLook = async () => {
    const activeList = Object.values(equipped).filter((g): g is Garment => Boolean(g));
    if (!activeList.length && !aiRenderUrl) return;
    const primaryNames = activeList
      .slice(0, 2)
      .map((g) => g.title)
      .join(' + ');
    await saveLook({
      title: primaryNames || 'Saved Studio Look',
      garmentIds: activeList.map((g) => g.id),
      aiRenderUrl: aiRenderUrl || undefined,
      modelPhotoUrl: model.photoUrl,
    });
    setStatusMsg('Look saved to your Saved Looks.');
  };

  const handleShareRender = async (uriToShare?: string | null) => {
    const target = uriToShare || aiRenderUrl;
    if (!target) return;
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        setStatusMsg('Sharing is not available on this device.');
        return;
      }
      const localPath = await writeTempShareImage(target, 'atelier-tryon');
      if (!localPath) {
        setStatusMsg('Could not prepare image for sharing.');
        return;
      }
      await Sharing.shareAsync(localPath, {
        mimeType: 'image/png',
        dialogTitle: 'Share or Save ATELIER Look',
      });
    } catch {
      setStatusMsg('Sharing cancelled.');
    }
  };

  const handleLoadSavedLook = (look: SavedLook) => {
    if (look.garmentIds.length) {
      applyLookIds(look.garmentIds);
    }
    if (look.aiRenderUrl) {
      setAiRenderUrl(look.aiRenderUrl);
      setShowAiRender(true);
    } else {
      setShowAiRender(false);
    }
    setShowSavedModal(false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.screen}>
        {/* Minimal Parc Studio Header + Saved Looks Trigger */}
        <View style={styles.header}>
          <View style={styles.headerSide} />
          <Text style={styles.headerTitle}>YOUR WARDROBE ({garments.length})</Text>
          <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>
            <Pressable style={styles.savedPill} onPress={() => setShowSavedModal(true)}>
              <Ionicons name="bookmark-outline" size={12} color={COLORS.ink} />
              <Text style={styles.savedPillText}>{savedLooks.length}</Text>
            </Pressable>
          </View>
        </View>

        {catalogError && (
          <Pressable style={styles.offlineBanner} onPress={refreshCatalog}>
            <Ionicons name="cloud-offline-outline" size={13} color={COLORS.warn} />
            <Text style={styles.offlineText}>Catalog waking up · Tap to retry</Text>
          </Pressable>
        )}

        {/* Full-Body Model Stage with Floating Frosted Flank Pills */}
        <View style={styles.stageArea}>
          <ModelStage
            model={model}
            equipped={equipped}
            fitOverrides={fitOverrides}
            aiRenderUrl={aiRenderUrl}
            showAiRender={showAiRender}
            onPressFlank={(g) => setActiveFlank(g)}
            stageHeight={348}
          />
        </View>

        {/* Independent Layering Mode Selector */}
        <View style={styles.layerBar}>
          {(
            [
              { id: 'outerwear', label: activeOuter ? 'Outerwear •' : 'Outerwear' },
              { id: 'tops', label: activeInnerTop ? 'Tops •' : 'Tops' },
              { id: 'accessories', label: activeHat || activeAccessory ? 'Hats & Bags •' : 'Hats & Bags' },
            ] as Array<{ id: DialMode; label: string }>
          ).map((tab) => {
            const active = dialMode === tab.id;
            return (
              <Pressable
                key={tab.id}
                style={[styles.layerPill, active && styles.layerPillActive]}
                onPress={() => setDialMode(tab.id)}
              >
                <Text style={[styles.layerPillText, active && styles.layerPillTextActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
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

          <Pressable style={styles.iconAction} onPress={handleSaveLook} accessibilityLabel="Save look">
            <Ionicons name="bookmark-outline" size={15} color={COLORS.ink} />
          </Pressable>

          {aiRenderUrl && (
            <>
              <Pressable style={styles.iconAction} onPress={() => handleShareRender()} accessibilityLabel="Share or save photo">
                <Ionicons name="share-outline" size={15} color={COLORS.ink} />
              </Pressable>
              <Pressable style={styles.secondaryAction} onPress={() => setShowAiRender((v) => !v)}>
                <Text style={styles.secondaryActionText}>{showAiRender ? 'Live' : 'Render'}</Text>
              </Pressable>
            </>
          )}
        </View>

        {statusMsg ? <Text style={styles.status}>{statusMsg}</Text> : null}

        {/* Styling & Fit Adjustment Sheet when tapping a floating flank pill */}
        <Modal visible={Boolean(activeFlank)} transparent animationType="fade" onRequestClose={() => setActiveFlank(null)}>
          <Pressable style={styles.backdrop} onPress={() => setActiveFlank(null)}>
            <Pressable style={styles.sheet} onPress={() => {}}>
              {activeFlank && (() => {
                const resolved = resolveGarmentFit(activeFlank, equipped, fitOverrides);
                const currentOverride = fitOverrides[activeFlank.id] || activeFlank.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: resolved.tuck };
                const options = activeFlank.category === 'bottom' ? BOTTOM_SILHOUETTES : UPPER_SILHOUETTES;

                const patchFit = (patch: Partial<typeof currentOverride>) => {
                  setShowAiRender(false);
                  updateFit(activeFlank.id, {
                    ...currentOverride,
                    tuck: resolved.tuck,
                    silhouette: resolved.silhouette,
                    ...patch,
                  });
                };

                return (
                  <>
                    <Text style={styles.sheetCat}>
                      {activeFlank.category.toUpperCase()} · {resolved.silhouette.toUpperCase()}
                    </Text>
                    <Text style={styles.sheetTitle}>{activeFlank.title}</Text>
                    <Text style={styles.sheetMeta}>
                      {activeFlank.colorName} · {activeFlank.brand}
                    </Text>

                    <Text style={styles.fitLabel}>SILHOUETTE / SHAPE</Text>
                    <View style={styles.pillRow}>
                      {options.map((opt) => {
                        const active = resolved.silhouette === opt.id;
                        return (
                          <Pressable
                            key={opt.id}
                            style={[styles.fitPill, active && styles.fitPillActive]}
                            onPress={() => patchFit({ silhouette: opt.id })}
                          >
                            <Text style={[styles.fitPillText, active && styles.fitPillTextActive]}>
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {activeFlank.category === 'top' && (
                      <>
                        <Text style={styles.fitLabel}>HOW IT&apos;S WORN</Text>
                        <View style={styles.pillRow}>
                          <Pressable
                            style={[styles.fitPill, resolved.tuck && styles.fitPillActive]}
                            onPress={() => patchFit({ tuck: true })}
                          >
                            <Text style={[styles.fitPillText, resolved.tuck && styles.fitPillTextActive]}>
                              Tucked in
                            </Text>
                          </Pressable>
                          <Pressable
                            style={[styles.fitPill, !resolved.tuck && styles.fitPillActive]}
                            onPress={() => patchFit({ tuck: false })}
                          >
                            <Text style={[styles.fitPillText, !resolved.tuck && styles.fitPillTextActive]}>
                              Untucked
                            </Text>
                          </Pressable>
                        </View>
                      </>
                    )}

                    <View style={styles.sheetFooter}>
                      <View style={styles.scaleRow}>
                        <Pressable
                          style={styles.scaleBtn}
                          onPress={() => patchFit({ scale: Math.max(0.75, Number((resolved.scale - 0.08).toFixed(2))) })}
                        >
                          <Text style={styles.scaleBtnText}>−</Text>
                        </Pressable>
                        <Text style={styles.scaleVal}>{Math.round(resolved.scale * 100)}%</Text>
                        <Pressable
                          style={styles.scaleBtn}
                          onPress={() => patchFit({ scale: Math.min(1.4, Number((resolved.scale + 0.08).toFixed(2))) })}
                        >
                          <Text style={styles.scaleBtnText}>+</Text>
                        </Pressable>
                      </View>

                      <Pressable
                        style={styles.secondaryAction}
                        onPress={() => {
                          setSlot(activeFlank.category, null);
                          setActiveFlank(null);
                        }}
                      >
                        <Text style={[styles.secondaryActionText, { color: COLORS.warn }]}>Remove</Text>
                      </Pressable>
                    </View>
                  </>
                );
              })()}
            </Pressable>
          </Pressable>
        </Modal>

        {/* Saved Looks & AI Renders Drawer */}
        <Modal visible={showSavedModal} transparent animationType="fade" onRequestClose={() => setShowSavedModal(false)}>
          <Pressable style={styles.backdrop} onPress={() => setShowSavedModal(false)}>
            <Pressable style={[styles.sheet, { maxHeight: '72%' }]} onPress={() => {}}>
              <View style={styles.savedHead}>
                <View>
                  <Text style={styles.sheetCat}>LOOKBOOK ARCHIVE</Text>
                  <Text style={styles.sheetTitle}>Saved Looks ({savedLooks.length})</Text>
                </View>
                <Pressable onPress={() => setShowSavedModal(false)}>
                  <Ionicons name="close" size={20} color={COLORS.inkMuted} />
                </Pressable>
              </View>

              {savedLooks.length === 0 ? (
                <Text style={[styles.sheetMeta, { paddingVertical: 18 }]}>
                  Tap the bookmark icon below the Fitting Room to save outfits and Nano Banana AI Try-On portraits here.
                </Text>
              ) : (
                <ScrollView style={{ marginTop: 10 }} contentContainerStyle={{ gap: 10 }} showsVerticalScrollIndicator={false}>
                  {savedLooks.map((look) => (
                    <View key={look.id} style={styles.savedCard}>
                      <Pressable style={styles.savedCardMain} onPress={() => handleLoadSavedLook(look)}>
                        <Image
                          source={{ uri: look.aiRenderUrl || look.modelPhotoUrl || model.photoUrl }}
                          style={styles.savedThumb}
                          resizeMode="cover"
                        />
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.savedTitle} numberOfLines={1}>
                            {look.title}
                          </Text>
                          <Text style={styles.savedSub}>
                            {look.garmentIds.length} pieces{look.aiRenderUrl ? ' · AI Render' : ''}
                          </Text>
                        </View>
                      </Pressable>
                      <View style={styles.savedBtns}>
                        {look.aiRenderUrl && (
                          <Pressable style={styles.smallIconBtn} onPress={() => handleShareRender(look.aiRenderUrl)}>
                            <Ionicons name="share-outline" size={16} color={COLORS.ink} />
                          </Pressable>
                        )}
                        <Pressable style={styles.smallIconBtn} onPress={() => deleteSavedLook(look.id)}>
                          <Ionicons name="trash-outline" size={16} color={COLORS.warn} />
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </ScrollView>
              )}
            </Pressable>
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
    paddingTop: 4,
    paddingBottom: Platform.OS === 'ios' ? 92 : 84,
  },
  header: {
    width: '100%',
    paddingHorizontal: 18,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSide: { width: 58 },
  headerTitle: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.ink,
  },
  savedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  savedPillText: { fontSize: 11, fontWeight: '600', color: COLORS.ink },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.warnBg,
  },
  offlineText: { fontSize: 11, fontWeight: '600', color: COLORS.warn },
  stageArea: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  layerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  layerPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.62)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  layerPillActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  layerPillText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  layerPillTextActive: {
    color: '#FFFFFF',
  },
  actionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 6,
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 15,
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
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  secondaryActionText: { color: COLORS.ink, fontSize: 12, fontWeight: '500' },
  iconAction: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  fitLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.inkMuted,
    marginTop: 12,
    marginBottom: 4,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fitPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(18,18,17,0.06)',
  },
  fitPillActive: {
    backgroundColor: COLORS.ink,
  },
  fitPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  fitPillTextActive: {
    color: '#FFFFFF',
  },
  sheetFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  scaleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scaleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(18,18,17,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  scaleVal: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
    minWidth: 38,
    textAlign: 'center',
  },
  savedHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  savedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(234,236,235,0.65)',
  },
  savedCardMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  savedThumb: {
    width: 48,
    height: 64,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.stage,
  },
  savedTitle: { fontSize: 13.5, fontWeight: '600', color: COLORS.ink },
  savedSub: { fontSize: 11.5, color: COLORS.inkSecondary },
  savedBtns: { flexDirection: 'row', gap: 6 },
  smallIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
