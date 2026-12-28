import { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraScanner, type CapturedPhotoMeta } from '../../src/components/CameraScanner';
import {
  DetectedGarmentsPicker,
  type ItemCutStatus,
} from '../../src/components/DetectedGarmentsPicker';
import { useAtelier } from '../../src/context/AtelierContext';
import { API_BASE_URL, RADII } from '../../src/constants/theme';
import {
  cleanModelBackdrop,
  detectGarmentsInPhoto,
  pressGarmentPhoto,
  validateModelPhoto,
  type DetectedGarmentCandidate,
} from '../../src/services/api';
import type { Garment, GarmentCategory, ModelValidationResult } from '../../src/types';

export default function ScanScreen() {
  const router = useRouter();
  const { addGarment, saveModel, model, studioModels, geminiApiKey, authToken, serverAiReady, theme, isDark } = useAtelier();
  const hasAi = serverAiReady || Boolean(geminiApiKey.trim());
  const [mode, setMode] = useState<'garment' | 'model'>('garment');
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [status, setStatus] = useState('');
  const [validation, setValidation] = useState<ModelValidationResult | null>(null);
  const [recentGarments, setRecentGarments] = useState<Garment[]>([]);
  const [capturedModelRaw, setCapturedModelRaw] = useState<string | null>(null);

  // Multi-garment detection state
  const [pendingSourcePhoto, setPendingSourcePhoto] = useState<string | null>(null);
  const [detectedItems, setDetectedItems] = useState<DetectedGarmentCandidate[]>([]);
  const [itemStatuses, setItemStatuses] = useState<Record<string, ItemCutStatus>>({});

  const clearResults = () => {
    setStatus('');
    setValidation(null);
    setRecentGarments([]);
    setDetectedItems([]);
    setPendingSourcePhoto(null);
    setItemStatuses({});
  };

  const hasResultSheet =
    Boolean(pendingSourcePhoto && detectedItems.length > 0) ||
    recentGarments.length > 0 ||
    Boolean(validation) ||
    Boolean(status);

  const cutAndAddSingleItem = async (
    sourceDataUrl: string,
    fallbackLabel: string,
    target?: DetectedGarmentCandidate
  ): Promise<{ piece: Garment; usedNanoBanana: boolean }> => {
    const res = await pressGarmentPhoto({
      imageBase64: sourceDataUrl,
      pressStrength: 62,
      geminiApiKey: geminiApiKey || undefined,
      authToken,
      serverAiReady,
      targetItem: target,
    });
    const cat = (target?.category || res.category || 'outerwear') as GarmentCategory;
    const piece: Garment = {
      id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: 'local',
      creatorHandle: 'me',
      title: target?.title || res.aiMeta?.title || fallbackLabel,
      brand: target?.brand || res.aiMeta?.brand || 'My Closet',
      category: cat,
      colorHex: target?.colorHex || res.dominantColorHex || '#62684B',
      colorName: target?.colorName || res.dominantColorName || 'Olive',
      season: target?.season || res.aiMeta?.season || 'All-Season',
      priceUsd: 0,
      storeName: 'Personal Closet',
      sourceUrl: '',
      size: 'M',
      fitNotes: target?.fitNotes || res.aiMeta?.fitNotes || 'Scanned directly in ATELIER mobile camera.',
      cutoutUrl: res.cutoutUrl,
      originalUrl: '',
      pressedScore: res.pressedScore || 98,
      silhouette: target?.silhouette || res.aiMeta?.silhouette,
      lengthStyle: target?.lengthStyle || res.aiMeta?.lengthStyle,
      fitAdjust: res.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: cat === 'top' },
      isPublic: false,
      isFeatured: false,
      isWishlist: false,
    };
    await addGarment(piece);
    return { piece, usedNanoBanana: Boolean(res.usedNanoBanana) };
  };

  const handleAddSelectedDetected = async (selected: DetectedGarmentCandidate[]) => {
    if (!pendingSourcePhoto || !selected.length) return;
    setBusy(true);
    setStatus('');
    let addedCount = 0;
    let failedCount = 0;
    try {
      for (let i = 0; i < selected.length; i++) {
        const item = selected[i];
        setBusyLabel(`Cutting out ${i + 1} of ${selected.length}: ${item.title}…`);
        setItemStatuses((prev) => ({ ...prev, [item.id]: 'processing' }));
        try {
          const { piece } = await cutAndAddSingleItem(pendingSourcePhoto, item.title, item);
          addedCount++;
          setRecentGarments((prev) => [piece, ...prev]);
          setItemStatuses((prev) => ({ ...prev, [item.id]: 'added' }));
        } catch {
          failedCount++;
          setItemStatuses((prev) => ({ ...prev, [item.id]: 'error' }));
        }
      }
      if (addedCount > 0 && failedCount === 0) {
        setStatus(`Added ${addedCount} ${addedCount === 1 ? 'piece' : 'pieces'} to your closet — ready in Fitting.`);
      } else if (addedCount > 0) {
        setStatus(`Added ${addedCount} ${addedCount === 1 ? 'piece' : 'pieces'}; ${failedCount} failed — tap any failed item to retry.`);
      } else {
        setStatus('Could not cut out the selected items — please try again.');
      }
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleCapture = async (dataUrl: string, label: string, meta?: CapturedPhotoMeta) => {
    setBusy(true);
    clearResults();
    try {
      if (mode === 'model') {
        setBusyLabel(hasAi ? 'Creating 3D studio avatar & calibrating landmarks…' : 'Checking photo quality…');
        setCapturedModelRaw(dataUrl);
        const res = await validateModelPhoto(dataUrl, {
          geminiApiKey: geminiApiKey || undefined,
          authToken,
          serverAiReady,
          width: meta?.width,
          height: meta?.height,
          onProgress: setBusyLabel,
        });
        setValidation(res);
        if (res.processed) {
          await saveModel({
            id: 'custom-model',
            label: 'My Avatar',
            photoUrl: res.processed.photoUrl,
            heightCm: 172,
            bodyFit: 'Tailored',
            landmarks: res.processed.landmarks,
          });
        }
        setStatus(res.summary);
      } else {
        if (hasAi) {
          setBusyLabel('Detecting all garments in photo…');
          const detection = await detectGarmentsInPhoto(dataUrl, {
            geminiApiKey: geminiApiKey || undefined,
            authToken,
            serverAiReady,
          });
          if (detection.ok) {
            if (detection.items.length === 0) {
              setStatus('No clothing items detected in this photo — try framing the garment or outfit clearly.');
              return;
            }
            if (detection.items.length > 1) {
              setPendingSourcePhoto(dataUrl);
              setDetectedItems(detection.items);
              setStatus(`Found ${detection.items.length} garments — select which ones to add to your closet.`);
              return;
            }
            const sole = detection.items[0];
            setBusyLabel(`Cutting out "${sole.title}"…`);
            const { piece } = await cutAndAddSingleItem(dataUrl, sole.title, sole);
            setRecentGarments([piece]);
            setStatus(`Cut out "${piece.title}" (${piece.category}) — ready to wear in Fitting.`);
            return;
          }
        }

        setBusyLabel('Cutting out & pressing garment…');
        const { piece } = await cutAndAddSingleItem(dataUrl, label);
        setRecentGarments([piece]);
        setStatus(`Added "${piece.title}" (${piece.category}) — ready to wear in Fitting.`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Processing failed — try again.');
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleCleanBackdrop = async () => {
    const source = capturedModelRaw || model.photoUrl;
    if (!hasAi || !source) return;
    setBusy(true);
    setBusyLabel('Relighting & cutting out 3D studio avatar…');
    try {
      const res = await cleanModelBackdrop(source, {
        geminiApiKey: geminiApiKey || undefined,
        authToken,
        serverAiReady,
        onProgress: setBusyLabel,
      });
      if (res.ok) {
        await saveModel({ ...model, photoUrl: res.photoUrl, landmarks: res.landmarks });
        setStatus('3D studio avatar regenerated — ready in Fitting.');
      } else {
        setStatus(res.message);
      }
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleDemo = async () => {
    if (mode === 'model') {
      await saveModel(studioModels[0]);
      setStatus(`Activated ${studioModels[0].label}.`);
      return;
    }
    const piece: Garment = {
      id: `demo_${Date.now()}`,
      ownerId: 'local',
      creatorHandle: 'me',
      title: 'Pressed Olive Chore Jacket',
      brand: 'Demo Scan',
      category: 'outerwear',
      colorHex: '#62684B',
      colorName: 'Olive',
      season: 'All-Season',
      priceUsd: 0,
      storeName: 'Personal Closet',
      sourceUrl: '',
      size: 'M',
      fitNotes: 'Demo cutout from wrinkled bedroom photo.',
      cutoutUrl: `${API_BASE_URL}/assets/cutouts/garment_olive_chore.webp`,
      originalUrl: `${API_BASE_URL}/assets/studio/sample_wrinkled_jacket.jpg`,
      pressedScore: 97,
      fitAdjust: { scale: 1, offsetX: 0, offsetY: 0, tuck: false },
      isPublic: false,
      isFeatured: false,
      isWishlist: false,
    };
    await addGarment(piece);
    setRecentGarments([piece]);
    setStatus('Demo jacket added — open Fitting to try it on.');
  };

  const handleModeChange = (next: 'garment' | 'model') => {
    setMode(next);
    clearResults();
  };

  return (
    <View style={styles.root}>
      {/* True 100% Full-Screen Edge-to-Edge Camera Studio (Concept B3 / Concept A) */}
      <CameraScanner
        mode={mode}
        onModeChange={handleModeChange}
        busy={busy}
        busyLabel={busyLabel}
        onCaptureDataUrl={handleCapture}
        onUseDemo={handleDemo}
        demoLabel={mode === 'garment' ? 'Demo' : 'Studio I'}
        fullScreen
        isDark={isDark}
      />

      {/* Sleek Floating Result / Multi-Garment Sheet Over Full-Screen Camera */}
      <Modal
        visible={hasResultSheet && !busy}
        transparent
        animationType="slide"
        onRequestClose={clearResults}
      >
        <Pressable style={styles.modalBackdrop} onPress={clearResults}>
          <Pressable
            style={[styles.resultSheet, { backgroundColor: theme.surface }]}
            onPress={() => {}}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetEyebrow, { color: theme.inkMuted }]}>
                {detectedItems.length > 1
                  ? `${detectedItems.length} GARMENTS DETECTED`
                  : validation
                    ? '3D AVATAR SCAN'
                    : 'STUDIO CUTOUT READY'}
              </Text>
              <Pressable onPress={clearResults} style={[styles.closeBtn, { backgroundColor: theme.pillBg }]}>
                <Ionicons name="close" size={18} color={theme.ink} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetScroll}
            >
              {pendingSourcePhoto && detectedItems.length > 0 && (
                <DetectedGarmentsPicker
                  sourceImageUrl={pendingSourcePhoto}
                  items={detectedItems}
                  busy={busy}
                  itemStatuses={itemStatuses}
                  onAddSelected={handleAddSelectedDetected}
                  onDismiss={clearResults}
                />
              )}

              {recentGarments.length === 1 && (
                <View style={[styles.previewCard, { backgroundColor: theme.surfaceMuted }]}>
                  <View style={[styles.previewStage, { backgroundColor: theme.surface }]}>
                    <Image source={{ uri: recentGarments[0].cutoutUrl }} style={styles.previewImg} resizeMode="contain" />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.resultBadgeRow}>
                      <View style={[styles.swatchDot, { backgroundColor: recentGarments[0].colorHex }]} />
                      <Text style={[styles.sheetEyebrow, { color: theme.inkMuted }]}>
                        {recentGarments[0].category.toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[styles.previewTitle, { color: theme.ink }]}>{recentGarments[0].title}</Text>
                    <Text style={[styles.previewSub, { color: theme.inkSecondary }]}>
                      {recentGarments[0].colorName} · {recentGarments[0].brand}
                    </Text>
                    <Pressable
                      style={[styles.primaryBtn, { backgroundColor: theme.ctaBg }]}
                      onPress={() => {
                        clearResults();
                        router.push('/(tabs)');
                      }}
                    >
                      <Text style={[styles.primaryBtnText, { color: theme.ctaText }]}>Try On in Fitting</Text>
                      <Ionicons name="arrow-forward" size={14} color={theme.ctaText} />
                    </Pressable>
                  </View>
                </View>
              )}

              {recentGarments.length > 1 && (
                <View style={{ gap: 10 }}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {recentGarments.map((g) => (
                      <View key={g.id} style={styles.multiItem}>
                        <View style={[styles.multiStage, { backgroundColor: theme.surfaceMuted }]}>
                          <Image source={{ uri: g.cutoutUrl }} style={styles.previewImg} resizeMode="contain" />
                        </View>
                        <Text style={[styles.multiTitle, { color: theme.ink }]} numberOfLines={1}>
                          {g.title}
                        </Text>
                      </View>
                    ))}
                  </ScrollView>
                  <Pressable
                    style={[styles.primaryBtn, { backgroundColor: theme.ctaBg, alignSelf: 'stretch', justifyContent: 'center' }]}
                    onPress={() => {
                      clearResults();
                      router.push('/(tabs)');
                    }}
                  >
                    <Text style={[styles.primaryBtnText, { color: theme.ctaText }]}>Open Fitting</Text>
                    <Ionicons name="arrow-forward" size={14} color={theme.ctaText} />
                  </Pressable>
                </View>
              )}

              {validation && (
                <View style={{ gap: 10 }}>
                  {capturedModelRaw && (
                    <View style={[styles.previewCard, { backgroundColor: theme.surfaceMuted }]}>
                      <View style={[styles.previewStage, { backgroundColor: theme.surface }]}>
                        <Image source={{ uri: model.photoUrl }} style={styles.previewImg} resizeMode="contain" />
                      </View>
                      <View style={{ flex: 1, gap: 6 }}>
                        <Text style={[styles.previewTitle, { color: theme.ink }]}>
                          {validation.valid ? '3D Studio Avatar Ready' : 'Needs Adjustment'}
                        </Text>
                        <Text style={[styles.previewSub, { color: theme.inkSecondary }]}>{validation.summary}</Text>
                        <View style={styles.btnRow}>
                          <Pressable
                            style={[styles.primaryBtn, { backgroundColor: theme.ctaBg }]}
                            onPress={() => {
                              clearResults();
                              router.push('/(tabs)');
                            }}
                          >
                            <Text style={[styles.primaryBtnText, { color: theme.ctaText }]}>Open Fitting</Text>
                          </Pressable>
                          {hasAi && (
                            <Pressable
                              style={[styles.secondaryBtn, { backgroundColor: theme.pillBg }]}
                              onPress={handleCleanBackdrop}
                            >
                              <Text style={[styles.secondaryBtnText, { color: theme.ink }]}>Re-cut</Text>
                            </Pressable>
                          )}
                        </View>
                      </View>
                    </View>
                  )}
                  {validation.checks.map((c) => (
                    <View
                      key={c.id}
                      style={[
                        styles.checkRow,
                        {
                          backgroundColor: theme.surfaceMuted,
                          borderColor: c.passed ? 'rgba(31,106,71,0.28)' : 'rgba(179,66,53,0.32)',
                        },
                      ]}
                    >
                      <Ionicons
                        name={c.passed ? 'checkmark-circle' : 'alert-circle'}
                        size={17}
                        color={c.passed ? theme.valid : theme.warn}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.checkText, { color: theme.ink }]}>{c.label}</Text>
                        <Text style={[styles.checkDetail, { color: theme.inkSecondary }]}>{c.detail}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {status && recentGarments.length === 0 && !validation && detectedItems.length === 0 ? (
                <View style={{ alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                  <Text style={[styles.statusText, { color: theme.ink }]}>{status}</Text>
                  <Pressable
                    style={[styles.primaryBtn, { backgroundColor: theme.ctaBg }]}
                    onPress={() => {
                      clearResults();
                      router.push('/(tabs)');
                    }}
                  >
                    <Text style={[styles.primaryBtnText, { color: theme.ctaText }]}>Open Fitting</Text>
                    <Ionicons name="arrow-forward" size={14} color={theme.ctaText} />
                  </Pressable>
                </View>
              ) : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,12,11,0.44)',
    justifyContent: 'flex-end',
  },
  resultSheet: {
    maxHeight: '80%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 32,
    gap: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    gap: 12,
  },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 20,
    padding: 12,
  },
  previewStage: {
    width: 88,
    height: 112,
    borderRadius: 14,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImg: { width: '100%', height: '100%' },
  resultBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatchDot: { width: 8, height: 8, borderRadius: 4 },
  previewTitle: { fontSize: 15.5, fontWeight: '600' },
  previewSub: { fontSize: 12, lineHeight: 17 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  primaryBtnText: { fontSize: 12, fontWeight: '700' },
  secondaryBtn: {
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  secondaryBtnText: { fontSize: 12, fontWeight: '600' },
  multiItem: { width: 92, alignItems: 'center', gap: 4 },
  multiStage: { width: 88, height: 108, borderRadius: 14, padding: 6 },
  multiTitle: { fontSize: 11.5, fontWeight: '600', textAlign: 'center', width: '100%' },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  checkText: { fontSize: 12.5, fontWeight: '600' },
  checkDetail: { fontSize: 11.5, marginTop: 1 },
  statusText: { fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
});
