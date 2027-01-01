import { useEffect, useMemo, useState } from 'react';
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
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { ModelStage } from '../../src/components/ModelStage';
import { useAtelier } from '../../src/context/AtelierContext';
import { runVirtualTryOn } from '../../src/services/api';
import { RADII } from '../../src/constants/theme';
import { writeTempShareImage } from '../../src/utils/mediaStorage';
import {
  buildOutfitComboKey,
  buildOutfitTryOnInstructions,
  resolveGarmentFit,
} from '../../src/utils/outfitLogic';
import type { Garment, GarmentCategory, GarmentSilhouette, SavedLook } from '../../src/types';

type RackTab = 'outerwear' | 'top' | 'bottom' | 'footwear' | 'extras';

const RACK_TABS: Array<{ id: RackTab; label: string }> = [
  { id: 'outerwear', label: 'Coat' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Pants' },
  { id: 'footwear', label: 'Shoes' },
  { id: 'extras', label: 'Bag' },
];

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
  const { height: winHeight } = useWindowDimensions();
  const {
    model,
    studioModels,
    saveModel,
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
    serverAiReady,
    authToken,
    aiProvider,
    hfToken,
    geminiApiKey,
    theme,
    isDark,
    toggleTheme,
    getCachedComboRender,
    saveComboRender,
  } = useAtelier();

  const [activeTab, setActiveTab] = useState<RackTab>('outerwear');
  const [aiLoading, setAiLoading] = useState(false);
  const [freshRenderUrl, setFreshRenderUrl] = useState<string | null>(null);
  const [preferLiveOverlay, setPreferLiveOverlay] = useState(false);
  const [activeFlank, setActiveFlank] = useState<Garment | null>(null);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [showModelModal, setShowModelModal] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Maximize vertical model real estate (~60% of total screen height!)
  const stageHeight = Math.max(380, Math.min(540, Math.round(winHeight * 0.58)));

  // Deterministic combo key -> instant realistic cached render when revisiting any combo!
  const comboKey = useMemo(
    () => buildOutfitComboKey(model.id, model.photoUrl, equipped, fitOverrides),
    [model.id, model.photoUrl, equipped, fitOverrides]
  );

  const cachedComboUrl = useMemo(() => getCachedComboRender(comboKey), [comboKey, getCachedComboRender]);

  // Reset per-combo transient state whenever the outfit combo changes
  useEffect(() => {
    setFreshRenderUrl(null);
    setPreferLiveOverlay(false);
    setStatusMsg('');
  }, [comboKey]);

  const activeAiRenderUrl = freshRenderUrl || cachedComboUrl;
  const showAiRender = Boolean(activeAiRenderUrl) && !preferLiveOverlay;
  const isCachedHit = Boolean(cachedComboUrl) && !freshRenderUrl;

  const activeCategoryItems = useMemo(() => {
    if (activeTab === 'outerwear') return garments.filter((g) => g.category === 'outerwear');
    if (activeTab === 'top') return garments.filter((g) => g.category === 'top' || g.category === 'dress');
    if (activeTab === 'bottom') return garments.filter((g) => g.category === 'bottom');
    if (activeTab === 'footwear') return garments.filter((g) => g.category === 'footwear');
    return garments.filter((g) => g.category === 'accessory' || g.category === 'headwear');
  }, [garments, activeTab]);

  const activeIdForTab = useMemo(() => {
    if (activeTab === 'outerwear') return equipped.outerwear?.id || null;
    if (activeTab === 'top') return equipped.top?.id || equipped.dress?.id || null;
    if (activeTab === 'bottom') return equipped.bottom?.id || null;
    if (activeTab === 'footwear') return equipped.footwear?.id || null;
    return equipped.accessory?.id || equipped.headwear?.id || null;
  }, [equipped, activeTab]);

  const tabHasEquipped = (tab: RackTab): boolean => {
    if (tab === 'outerwear') return Boolean(equipped.outerwear);
    if (tab === 'top') return Boolean(equipped.top || equipped.dress);
    if (tab === 'bottom') return Boolean(equipped.bottom);
    if (tab === 'footwear') return Boolean(equipped.footwear);
    return Boolean(equipped.accessory || equipped.headwear);
  };

  const handleSelectGarment = (g: Garment | null) => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    if (!g) {
      if (activeTab === 'outerwear') setSlot('outerwear', null);
      else if (activeTab === 'top') {
        setSlot('top', null);
        setSlot('dress', null);
      } else if (activeTab === 'bottom') setSlot('bottom', null);
      else if (activeTab === 'footwear') setSlot('footwear', null);
      else {
        setSlot('accessory', null);
        setSlot('headwear', null);
      }
      return;
    }
    if (g.category === 'dress') {
      setSlot('top', null);
      setSlot('bottom', null);
      setSlot('dress', g);
    } else if (g.category === 'top') {
      setSlot('dress', null);
      setSlot('top', g);
    } else if (g.category === 'bottom') {
      setSlot('dress', null);
      setSlot('bottom', g);
    } else {
      setSlot(g.category as GarmentCategory, g);
    }
  };

  const handleAiTryOn = async (forceRefresh = false) => {
    const activeList = Object.values(equipped).filter((g): g is Garment => Boolean(g));
    if (!activeList.length) return;

    // Instant realistic hit if already cached and not forcing re-render
    if (!forceRefresh && cachedComboUrl) {
      setPreferLiveOverlay(false);
      setStatusMsg('');
      return;
    }

    if (!serverAiReady && !geminiApiKey && !hfToken) {
      setStatusMsg('Studio AI is warming up — try again in a moment.');
      return;
    }
    const useGemini = serverAiReady || (Boolean(geminiApiKey) && (aiProvider === 'gemini' || !hfToken));
    setAiLoading(true);
    setStatusMsg('Rendering 3D studio portrait…');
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
        authToken,
        serverAiReady,
      });
      if (res.ok && res.imageUrl) {
        // Persist into combo cache so revisiting this combo is always instant & realistic!
        const savedUri = comboKey ? await saveComboRender(comboKey, res.imageUrl) : res.imageUrl;
        setFreshRenderUrl(savedUri);
        setPreferLiveOverlay(false);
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
    if (!activeList.length && !activeAiRenderUrl) return;
    const primaryNames = activeList
      .slice(0, 2)
      .map((g) => g.title)
      .join(' + ');
    await saveLook({
      title: primaryNames || 'Saved Studio Look',
      garmentIds: activeList.map((g) => g.id),
      aiRenderUrl: activeAiRenderUrl || undefined,
      modelPhotoUrl: model.photoUrl,
    });
    setStatusMsg('Saved to Lookbook.');
  };

  const handleShareRender = async (uriToShare?: string | null) => {
    const target = uriToShare || activeAiRenderUrl;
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
      setFreshRenderUrl(look.aiRenderUrl);
      setPreferLiveOverlay(false);
    }
    setShowSavedModal(false);
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.stage }]}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Floating Minimal Editorial Header */}
        <View style={styles.header}>
          <Pressable
            style={[styles.headerPill, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}
            onPress={() => setShowModelModal(true)}
          >
            <Image source={{ uri: model.photoUrl }} style={styles.modelAvatar} resizeMode="cover" />
            <Text style={[styles.headerPillText, { color: theme.ink }]}>Model</Text>
          </Pressable>

          <Text style={[styles.brandWord, { color: theme.ink }]}>ATELIER</Text>

          <View style={styles.headerRightGroup}>
            <Pressable
              style={[styles.themeIconPill, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}
              onPress={toggleTheme}
              accessibilityLabel={isDark ? 'Switch to Light Alabaster theme' : 'Switch to Dark Obsidian theme'}
            >
              <Ionicons name={isDark ? 'sunny-outline' : 'moon-outline'} size={14} color={theme.ink} />
            </Pressable>
            <Pressable
              style={[styles.savedPill, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}
              onPress={() => setShowSavedModal(true)}
            >
              <Ionicons name="bookmark-outline" size={13} color={theme.ink} />
              <Text style={[styles.savedPillText, { color: theme.ink }]}>{savedLooks.length}</Text>
            </Pressable>
          </View>
        </View>

        {catalogError && (
          <Pressable style={[styles.offlineBanner, { backgroundColor: theme.warnBg }]} onPress={refreshCatalog}>
            <Ionicons name="cloud-offline-outline" size={13} color={theme.warn} />
            <Text style={[styles.offlineText, { color: theme.warn }]}>Catalog waking up · Tap to retry</Text>
          </Pressable>
        )}

        {/* Full-Bleed 3D Studio Stage (Maximum Model Real Estate) */}
        <View style={styles.stageContainer}>
          <ModelStage
            model={model}
            equipped={equipped}
            fitOverrides={fitOverrides}
            aiRenderUrl={activeAiRenderUrl}
            showAiRender={showAiRender}
            isCachedRender={isCachedHit}
            onPressFlank={(g) => setActiveFlank(g)}
            stageHeight={stageHeight}
            fullBleed
            theme={theme}
          />
        </View>

        {/* Compact Single-Row Floating Studio Dock (Concept B1 Light / Concept A Dark) */}
        <View style={styles.bottomDockWrap}>
          <View
            style={[
              styles.dockSurface,
              {
                backgroundColor: theme.glass,
                borderColor: theme.glassBorder,
              },
            ]}
          >
            <BlurView intensity={60} tint={theme.blurTint} style={StyleSheet.absoluteFill} />

            {/* Category Selector Strip */}
            <View style={styles.catStrip}>
              {RACK_TABS.map((t) => {
                const active = activeTab === t.id;
                const equippedHere = tabHasEquipped(t.id);
                return (
                  <Pressable
                    key={t.id}
                    style={[
                      styles.catPill,
                      { backgroundColor: active ? theme.ctaBg : 'transparent' },
                    ]}
                    onPress={() => setActiveTab(t.id)}
                  >
                    <Text
                      style={[
                        styles.catText,
                        { color: active ? theme.ctaText : theme.inkSecondary },
                      ]}
                    >
                      {t.label}
                    </Text>
                    {equippedHere && (
                      <View
                        style={[
                          styles.catDot,
                          { backgroundColor: active ? theme.ctaText : theme.valid },
                        ]}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* Generous Single-Row Garment Cutout Carousel */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.rackRow}
            >
              {/* Clear / None slot */}
              <Pressable
                style={[
                  styles.garmentTile,
                  {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.72)',
                    borderColor: activeIdForTab === null ? theme.ink : theme.hairline,
                    borderWidth: activeIdForTab === null ? 1.5 : 1,
                  },
                ]}
                onPress={() => handleSelectGarment(null)}
              >
                <Ionicons name="close-outline" size={20} color={theme.inkMuted} />
                <Text style={[styles.noneLabel, { color: theme.inkMuted }]}>None</Text>
              </Pressable>

              {activeCategoryItems.map((g) => {
                const selected = activeIdForTab === g.id;
                return (
                  <Pressable
                    key={g.id}
                    style={[
                      styles.garmentTile,
                      {
                        backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF',
                        borderColor: selected ? theme.ink : theme.hairline,
                        borderWidth: selected ? 1.8 : 1,
                      },
                    ]}
                    onPress={() => handleSelectGarment(g)}
                  >
                    <Image source={{ uri: g.cutoutUrl }} style={styles.garmentTileImg} resizeMode="contain" />
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Crisp Action Bar (Shuffle · AI Try-On / Cached Re-render · Save/Share) */}
            <View style={styles.actionRow}>
              <Pressable
                style={[styles.circleAction, { backgroundColor: theme.pillBg, borderColor: theme.hairline }]}
                onPress={() => shuffleOutfit()}
                accessibilityLabel="Shuffle outfit"
              >
                <Ionicons name="shuffle-outline" size={16} color={theme.ink} />
              </Pressable>

              <Pressable
                style={[styles.primaryCta, { backgroundColor: theme.ctaBg }]}
                onPress={() => handleAiTryOn(showAiRender)}
                disabled={aiLoading}
              >
                {aiLoading ? (
                  <ActivityIndicator size="small" color={theme.ctaText} />
                ) : (
                  <Ionicons name={showAiRender ? 'refresh' : 'sparkles'} size={14} color={theme.ctaText} />
                )}
                <Text style={[styles.primaryCtaText, { color: theme.ctaText }]}>
                  {aiLoading ? 'Rendering…' : showAiRender ? 'Re-render AI' : 'Try On My Model'}
                </Text>
              </Pressable>

              {activeAiRenderUrl ? (
                <>
                  <Pressable
                    style={[styles.miniPillAction, { backgroundColor: theme.pillBg, borderColor: theme.hairline }]}
                    onPress={() => setPreferLiveOverlay((v) => !v)}
                  >
                    <Text style={[styles.miniPillText, { color: theme.ink }]}>
                      {showAiRender ? 'Flat-Lay' : 'On Me'}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[styles.circleAction, { backgroundColor: theme.pillBg, borderColor: theme.hairline }]}
                    onPress={() => handleShareRender()}
                    accessibilityLabel="Share portrait"
                  >
                    <Ionicons name="share-outline" size={15} color={theme.ink} />
                  </Pressable>
                </>
              ) : (
                <Pressable
                  style={[styles.circleAction, { backgroundColor: theme.pillBg, borderColor: theme.hairline }]}
                  onPress={handleSaveLook}
                  accessibilityLabel="Save look"
                >
                  <Ionicons name="bookmark-outline" size={15} color={theme.ink} />
                </Pressable>
              )}
            </View>

            {statusMsg ? (
              <Text style={[styles.statusLine, { color: theme.inkSecondary }]} numberOfLines={1}>
                {statusMsg}
              </Text>
            ) : null}
          </View>
        </View>
      </SafeAreaView>

      {/* Model & Theme Quick Sheet */}
      <Modal visible={showModelModal} transparent animationType="fade" onRequestClose={() => setShowModelModal(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowModelModal(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: theme.surface }]} onPress={() => {}}>
            <View style={styles.savedHead}>
              <View>
                <Text style={[styles.sheetCat, { color: theme.inkMuted }]}>3D STUDIO MODEL</Text>
                <Text style={[styles.sheetTitle, { color: theme.ink }]}>Choose your avatar</Text>
              </View>
              <Pressable onPress={() => setShowModelModal(false)}>
                <Ionicons name="close" size={20} color={theme.inkMuted} />
              </Pressable>
            </View>

            <View style={styles.modelGrid}>
              {studioModels.map((tpl) => {
                const isActive = model.id === tpl.id;
                return (
                  <Pressable
                    key={tpl.id}
                    style={[
                      styles.modelCard,
                      {
                        backgroundColor: theme.surfaceMuted,
                        borderColor: isActive ? theme.ink : 'transparent',
                      },
                    ]}
                    onPress={async () => {
                      await saveModel(tpl);
                      setShowModelModal(false);
                    }}
                  >
                    <Image source={{ uri: tpl.photoUrl }} style={styles.modelCardImg} resizeMode="contain" />
                    <Text style={[styles.modelCardLabel, { color: theme.ink }]}>{tpl.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              style={[styles.primaryCta, { backgroundColor: theme.ctaBg, marginTop: 12, flex: 0 }]}
              onPress={() => {
                setShowModelModal(false);
                router.push('/(tabs)/scan');
              }}
            >
              <Ionicons name="camera-outline" size={15} color={theme.ctaText} />
              <Text style={[styles.primaryCtaText, { color: theme.ctaText }]}>Scan or Update My Avatar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Styling & Silhouette Fit Sheet */}
      <Modal visible={Boolean(activeFlank)} transparent animationType="fade" onRequestClose={() => setActiveFlank(null)}>
        <Pressable style={styles.backdrop} onPress={() => setActiveFlank(null)}>
          <Pressable style={[styles.sheet, { backgroundColor: theme.surface }]} onPress={() => {}}>
            {activeFlank && (() => {
              const resolved = resolveGarmentFit(activeFlank, equipped, fitOverrides);
              const currentOverride =
                fitOverrides[activeFlank.id] ||
                activeFlank.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: resolved.tuck };
              const options = activeFlank.category === 'bottom' ? BOTTOM_SILHOUETTES : UPPER_SILHOUETTES;

              const patchFit = (patch: Partial<typeof currentOverride>) => {
                updateFit(activeFlank.id, {
                  ...currentOverride,
                  tuck: resolved.tuck,
                  silhouette: resolved.silhouette,
                  ...patch,
                });
              };

              return (
                <>
                  <Text style={[styles.sheetCat, { color: theme.inkMuted }]}>
                    {activeFlank.category.toUpperCase()} · {resolved.silhouette.toUpperCase()}
                  </Text>
                  <Text style={[styles.sheetTitle, { color: theme.ink }]}>{activeFlank.title}</Text>
                  <Text style={[styles.sheetMeta, { color: theme.inkSecondary }]}>
                    {activeFlank.colorName} · {activeFlank.brand}
                  </Text>

                  <Text style={[styles.fitLabel, { color: theme.inkMuted }]}>SILHOUETTE / SHAPE</Text>
                  <View style={styles.pillRow}>
                    {options.map((opt) => {
                      const active = resolved.silhouette === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          style={[
                            styles.fitPill,
                            { backgroundColor: active ? theme.ctaBg : theme.pillBg },
                          ]}
                          onPress={() => patchFit({ silhouette: opt.id })}
                        >
                          <Text
                            style={[
                              styles.fitPillText,
                              { color: active ? theme.ctaText : theme.inkSecondary },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {activeFlank.category === 'top' && (
                    <>
                      <Text style={[styles.fitLabel, { color: theme.inkMuted }]}>HOW IT&apos;S WORN</Text>
                      <View style={styles.pillRow}>
                        <Pressable
                          style={[styles.fitPill, { backgroundColor: resolved.tuck ? theme.ctaBg : theme.pillBg }]}
                          onPress={() => patchFit({ tuck: true })}
                        >
                          <Text style={[styles.fitPillText, { color: resolved.tuck ? theme.ctaText : theme.inkSecondary }]}>
                            Tucked in
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[styles.fitPill, { backgroundColor: !resolved.tuck ? theme.ctaBg : theme.pillBg }]}
                          onPress={() => patchFit({ tuck: false })}
                        >
                          <Text style={[styles.fitPillText, { color: !resolved.tuck ? theme.ctaText : theme.inkSecondary }]}>
                            Untucked
                          </Text>
                        </Pressable>
                      </View>
                    </>
                  )}

                  <View style={styles.sheetFooter}>
                    <View style={styles.scaleRow}>
                      <Pressable
                        style={[styles.scaleBtn, { backgroundColor: theme.pillBg }]}
                        onPress={() =>
                          patchFit({ scale: Math.max(0.75, Number((resolved.scale - 0.08).toFixed(2))) })
                        }
                      >
                        <Text style={[styles.scaleBtnText, { color: theme.ink }]}>−</Text>
                      </Pressable>
                      <Text style={[styles.scaleVal, { color: theme.ink }]}>{Math.round(resolved.scale * 100)}%</Text>
                      <Pressable
                        style={[styles.scaleBtn, { backgroundColor: theme.pillBg }]}
                        onPress={() =>
                          patchFit({ scale: Math.min(1.4, Number((resolved.scale + 0.08).toFixed(2))) })
                        }
                      >
                        <Text style={[styles.scaleBtnText, { color: theme.ink }]}>+</Text>
                      </Pressable>
                    </View>

                    <Pressable
                      style={[styles.removeBtn, { backgroundColor: theme.warnBg }]}
                      onPress={() => {
                        setSlot(activeFlank.category, null);
                        setActiveFlank(null);
                      }}
                    >
                      <Text style={[styles.removeBtnText, { color: theme.warn }]}>Remove</Text>
                    </Pressable>
                  </View>
                </>
              );
            })()}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Saved Looks Drawer */}
      <Modal visible={showSavedModal} transparent animationType="fade" onRequestClose={() => setShowSavedModal(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowSavedModal(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: theme.surface, maxHeight: '72%' }]} onPress={() => {}}>
            <View style={styles.savedHead}>
              <View>
                <Text style={[styles.sheetCat, { color: theme.inkMuted }]}>LOOKBOOK ARCHIVE</Text>
                <Text style={[styles.sheetTitle, { color: theme.ink }]}>Saved Looks ({savedLooks.length})</Text>
              </View>
              <Pressable onPress={() => setShowSavedModal(false)}>
                <Ionicons name="close" size={20} color={theme.inkMuted} />
              </Pressable>
            </View>

            {savedLooks.length === 0 ? (
              <Text style={[styles.sheetMeta, { color: theme.inkSecondary, paddingVertical: 18 }]}>
                Save any favorite outfit combo or AI portrait to revisit it instantly.
              </Text>
            ) : (
              <ScrollView
                style={{ marginTop: 10 }}
                contentContainerStyle={{ gap: 10 }}
                showsVerticalScrollIndicator={false}
              >
                {savedLooks.map((look) => (
                  <View key={look.id} style={[styles.savedCard, { backgroundColor: theme.surfaceMuted }]}>
                    <Pressable style={styles.savedCardMain} onPress={() => handleLoadSavedLook(look)}>
                      <Image
                        source={{ uri: look.aiRenderUrl || look.modelPhotoUrl || model.photoUrl }}
                        style={styles.savedThumb}
                        resizeMode="cover"
                      />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.savedTitle, { color: theme.ink }]} numberOfLines={1}>
                          {look.title}
                        </Text>
                        <Text style={[styles.savedSub, { color: theme.inkSecondary }]}>
                          {look.garmentIds.length} pieces{look.aiRenderUrl ? ' · Realistic Render' : ''}
                        </Text>
                      </View>
                    </Pressable>
                    <View style={styles.savedBtns}>
                      {look.aiRenderUrl && (
                        <Pressable
                          style={[styles.smallIconBtn, { backgroundColor: theme.surface }]}
                          onPress={() => handleShareRender(look.aiRenderUrl)}
                        >
                          <Ionicons name="share-outline" size={16} color={theme.ink} />
                        </Pressable>
                      )}
                      <Pressable
                        style={[styles.smallIconBtn, { backgroundColor: theme.surface }]}
                        onPress={() => deleteSavedLook(look.id)}
                      >
                        <Ionicons name="trash-outline" size={16} color={theme.warn} />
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
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: Platform.OS === 'ios' ? 88 : 78,
  },
  header: {
    width: '100%',
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 20,
  },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 4,
    paddingRight: 11,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  modelAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  headerPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  brandWord: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 4.2,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  themeIconPill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  savedPillText: { fontSize: 12, fontWeight: '700' },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  offlineText: { fontSize: 11, fontWeight: '600' },
  stageContainer: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
  },
  bottomDockWrap: {
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  dockSurface: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 10,
    gap: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 5,
  },
  catStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  catPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  catText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  catDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
  },
  rackRow: {
    gap: 9,
    paddingHorizontal: 2,
  },
  garmentTile: {
    width: 66,
    height: 76,
    borderRadius: 15,
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  garmentTileImg: {
    width: '100%',
    height: '100%',
  },
  noneLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  primaryCta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 42,
    borderRadius: RADII.pill,
  },
  primaryCtaText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  circleAction: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPillAction: {
    height: 42,
    paddingHorizontal: 13,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statusLine: {
    fontSize: 11,
    textAlign: 'center',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,12,11,0.42)',
    justifyContent: 'flex-end',
    padding: 18,
  },
  sheet: {
    borderRadius: RADII.lg,
    padding: 20,
    gap: 4,
  },
  sheetCat: { fontSize: 10, letterSpacing: 1.5, fontWeight: '700' },
  sheetTitle: { fontSize: 20, fontWeight: '600' },
  sheetMeta: { fontSize: 13 },
  modelGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  modelCard: {
    flex: 1,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    padding: 10,
    alignItems: 'center',
    gap: 6,
  },
  modelCardImg: {
    width: '100%',
    height: 146,
  },
  modelCardLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  fitLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.4,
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
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  fitPillText: {
    fontSize: 11.5,
    fontWeight: '600',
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
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleBtnText: { fontSize: 16, fontWeight: '600' },
  scaleVal: { fontSize: 12, fontWeight: '600', minWidth: 38, textAlign: 'center' },
  removeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  removeBtnText: { fontSize: 12, fontWeight: '600' },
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
  },
  savedTitle: { fontSize: 13.5, fontWeight: '600' },
  savedSub: { fontSize: 11.5 },
  savedBtns: { flexDirection: 'row', gap: 6 },
  smallIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
