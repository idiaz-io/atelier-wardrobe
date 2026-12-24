import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { AuthCard } from '../src/components/AuthCard';
import { BrandMark } from '../src/components/BrandMark';
import { CameraScanner, type CapturedPhotoMeta } from '../src/components/CameraScanner';
import {
  DetectedGarmentsPicker,
  type ItemCutStatus,
} from '../src/components/DetectedGarmentsPicker';
import { GeminiKeyBar } from '../src/components/GeminiKeyBar';
import { ModelStage } from '../src/components/ModelStage';
import { useAtelier } from '../src/context/AtelierContext';
import { API_BASE_URL, COLORS, RADII } from '../src/constants/theme';
import {
  cleanModelBackdrop,
  detectGarmentsInPhoto,
  pressGarmentPhoto,
  validateModelPhoto,
  type DetectedGarmentCandidate,
} from '../src/services/api';
import type { Garment, GarmentCategory, ModelValidationResult } from '../src/types';

export default function OnboardingScreen() {
  const router = useRouter();
  const {
    garments,
    studioModels,
    model,
    saveModel,
    addGarment,
    myGarments,
    equipped,
    completeOnboarding,
    geminiApiKey,
    authToken,
    serverAiReady,
  } = useAtelier();

  const hasAi = serverAiReady || Boolean(geminiApiKey.trim());

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [validation, setValidation] = useState<ModelValidationResult | null>(null);
  const [capturedModelRaw, setCapturedModelRaw] = useState<string | null>(null);
  const [pendingSourcePhoto, setPendingSourcePhoto] = useState<string | null>(null);
  const [detectedItems, setDetectedItems] = useState<DetectedGarmentCandidate[]>([]);
  const [itemStatuses, setItemStatuses] = useState<Record<string, ItemCutStatus>>({});
  const [notice, setNotice] = useState('');

  const finish = async () => {
    await completeOnboarding();
    router.replace('/(tabs)');
  };

  const handleModelCapture = async (dataUrl: string, label: string, meta?: CapturedPhotoMeta) => {
    setBusy(true);
    setBusyLabel(hasAi ? 'Checking full-body framing & cutting out your model…' : 'Checking photo quality…');
    setNotice('');
    setCapturedModelRaw(dataUrl);
    try {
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
          id: 'custom-user-model',
          label,
          photoUrl: res.processed.photoUrl,
          heightCm: 172,
          bodyFit: 'Tailored',
          landmarks: res.processed.landmarks,
        });
      }
      setNotice(res.summary);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to check photo.');
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleCleanBackdrop = async () => {
    const source = capturedModelRaw || model.photoUrl;
    if (!hasAi || !source) return;
    setBusy(true);
    setBusyLabel('Cutting you out & building studio model…');
    try {
      const res = await cleanModelBackdrop(source, {
        geminiApiKey: geminiApiKey || undefined,
        authToken,
        serverAiReady,
        onProgress: setBusyLabel,
      });
      if (res.ok) {
        await saveModel({ ...model, photoUrl: res.photoUrl, landmarks: res.landmarks });
        setNotice(`Studio model cutout regenerated.`);
      } else {
        setNotice(res.message);
      }
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handlePickStudioModel = async (idx: number) => {
    const picked = studioModels[idx] || studioModels[0];
    if (!picked) return;
    await saveModel(picked);
    setValidation({
      ok: true,
      valid: true,
      score: 100,
      summary: `${picked.label} verified for exact garment alignment.`,
      checks: [
        { id: 'resolution', label: 'Crisp resolution & sharpness', passed: true, detail: '720×960px studio portrait' },
        { id: 'framing', label: 'Vertical full-body framing', passed: true, detail: 'Portrait ratio 1.33:1' },
        { id: 'lighting', label: 'Even natural lighting', passed: true, detail: 'Balanced studio daylight' },
        { id: 'silhouette', label: 'Head-to-toe person silhouette', passed: true, detail: 'Landmarks locked' },
      ],
      processed: null,
    });
  };

  const cutAndAddPiece = async (
    sourceDataUrl: string,
    fallbackLabel: string,
    target?: DetectedGarmentCandidate
  ) => {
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
      fitNotes: target?.fitNotes || res.aiMeta?.fitNotes || 'Scanned on mobile.',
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
    setNotice('');
    let addedCount = 0;
    let failedCount = 0;
    try {
      for (let i = 0; i < selected.length; i++) {
        const item = selected[i];
        setBusyLabel(`Cutting out ${i + 1} of ${selected.length}: ${item.title}…`);
        setItemStatuses((prev) => ({ ...prev, [item.id]: 'processing' }));
        try {
          await cutAndAddPiece(pendingSourcePhoto, item.title, item);
          addedCount++;
          setItemStatuses((prev) => ({ ...prev, [item.id]: 'added' }));
        } catch {
          failedCount++;
          setItemStatuses((prev) => ({ ...prev, [item.id]: 'error' }));
        }
      }
      if (addedCount > 0 && failedCount === 0) {
        setNotice(`Added ${addedCount} ${addedCount === 1 ? 'piece' : 'pieces'} to your closet.`);
      } else if (addedCount > 0) {
        setNotice(`Added ${addedCount}; ${failedCount} failed — tap any failed item to retry.`);
      } else {
        setNotice('Could not cut out the selected pieces.');
      }
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleGarmentCapture = async (dataUrl: string, label: string) => {
    setBusy(true);
    setDetectedItems([]);
    setPendingSourcePhoto(null);
    setItemStatuses({});
    setNotice('');
    try {
      if (hasAi) {
        setBusyLabel('Detecting all garments in photo…');
        const detection = await detectGarmentsInPhoto(dataUrl, {
          geminiApiKey: geminiApiKey || undefined,
          authToken,
          serverAiReady,
        });
        if (detection.ok) {
          if (detection.items.length === 0) {
            setNotice('No clothing items detected in this photo — try framing the garment clearly.');
            return;
          }
          if (detection.items.length > 1) {
            setPendingSourcePhoto(dataUrl);
            setDetectedItems(detection.items);
            setNotice(`Found ${detection.items.length} garments — choose which ones to cut out and add.`);
            return;
          }
          const sole = detection.items[0];
          setBusyLabel(`Cutting out "${sole.title}"…`);
          const { piece } = await cutAndAddPiece(dataUrl, sole.title, sole);
          setNotice(`Cut out "${piece.title}" (${piece.category}) and added it to your closet.`);
          return;
        }
      }

      setBusyLabel('Cutting out & pressing garment…');
      setNotice('Extracting studio cutout…');
      const { piece } = await cutAndAddPiece(dataUrl, label);
      setNotice(`Added "${piece.title}" (${piece.category}) to your closet.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not clean garment photo.');
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleDemoJacket = async () => {
    setBusy(true);
    setNotice('Pressing demo bedroom jacket…');
    try {
      const demoPiece: Garment = {
        id: `demo_olive_${Date.now()}`,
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
      await addGarment(demoPiece);
      setNotice('Demo jacket cleaned & added to your closet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <BrandMark size={24} />
          <Text style={styles.brandWord}>ATELIER</Text>
        </View>
        <View style={styles.dots}>
          {[1, 2, 3].map((n) => (
            <View
              key={n}
              style={[
                styles.dot,
                { width: step === n ? 24 : 8, backgroundColor: step >= n ? COLORS.ink : 'rgba(18,18,17,0.16)' },
              ]}
            />
          ))}
        </View>
        <Pressable onPress={finish}>
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {step === 1 && (
          <Animated.View entering={FadeInDown.duration(400)} style={styles.stepWrap}>
            <Text style={styles.eyebrow}>PRIVATE DIGITAL WARDROBE</Text>
            <Text style={styles.heroTitle}>Dress yourself before you get dressed.</Text>
            <Text style={styles.lead}>
              Snap one full-body photo, scan clothes from your closet, and swipe outfits right over yourself.
            </Text>

            <View style={styles.teaserStage}>
              <ModelStage model={model} equipped={equipped} fitOverrides={{}} stageHeight={300} />
              <View style={styles.teaserMarker} />
              <View style={styles.teaserThumbs}>
                {garments.slice(0, 5).map((g, idx) => (
                  <Image
                    key={g.id}
                    source={{ uri: g.cutoutUrl }}
                    resizeMode="contain"
                    style={[styles.teaserThumb, { opacity: idx === 2 ? 1 : 0.35 }]}
                  />
                ))}
              </View>
            </View>

            <AuthCard compact onAuthenticated={() => setStep(2)} />

            <Pressable style={styles.primaryBtn} onPress={() => setStep(2)}>
              <Text style={styles.primaryBtnText}>Start Setup</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </Pressable>
            <Pressable style={styles.ghostBtn} onPress={finish}>
              <Text style={styles.ghostBtnText}>Explore with Studio Model</Text>
            </Pressable>
          </Animated.View>
        )}

        {step === 2 && (
          <Animated.View entering={FadeInRight.duration(360)} style={styles.stepWrap}>
            <Text style={styles.eyebrow}>STEP 01 · YOUR MODEL</Text>
            <Text style={styles.title}>Capture one full-body photo</Text>
            <Text style={styles.sub}>
              Stand straight against a plain wall. We automatically check framing, lighting, sharpness, and visibility.
            </Text>

            <GeminiKeyBar compact />

            <CameraScanner
              mode="model"
              busy={busy}
              busyLabel={busyLabel}
              onCaptureDataUrl={handleModelCapture}
              onUseDemo={() => handlePickStudioModel(0)}
              demoLabel="Studio I"
            />

            <View style={styles.presetRow}>
              {studioModels.map((tpl, idx) => (
                <Pressable
                  key={tpl.id}
                  style={[styles.presetPill, model.id === tpl.id && styles.presetPillActive]}
                  onPress={() => handlePickStudioModel(idx)}
                >
                  <Text style={[styles.presetPillText, model.id === tpl.id && styles.presetPillTextActive]}>
                    {tpl.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {validation && (
              <View style={styles.checksBox}>
                {capturedModelRaw && (
                  <View style={styles.modelPreviewRow}>
                    <View style={styles.modelThumbStage}>
                      <Image source={{ uri: model.photoUrl }} style={styles.modelThumb} resizeMode="contain" />
                    </View>
                    <View style={{ flex: 1, gap: 6 }}>
                      <Text style={styles.checkLabel}>
                        {validation.valid ? 'Studio model cutout ready' : 'Review detected issues'}
                      </Text>
                      <Text style={styles.checkDetail}>{validation.summary}</Text>
                      {hasAi ? (
                        <Pressable style={styles.cleanBtn} onPress={handleCleanBackdrop} disabled={busy}>
                          <Ionicons name="sparkles" size={13} color="#FFFFFF" />
                          <Text style={styles.cleanBtnText}>Re-cut Model</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                )}
                {validation.checks.map((c) => (
                  <View key={c.id} style={[styles.checkRow, c.passed ? styles.checkPass : styles.checkFail]}>
                    <Ionicons
                      name={c.passed ? 'checkmark-circle' : 'alert-circle'}
                      size={18}
                      color={c.passed ? COLORS.valid : COLORS.warn}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.checkLabel}>{c.label}</Text>
                      <Text style={styles.checkDetail}>{c.detail}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {notice ? <Text style={styles.notice}>{notice}</Text> : null}

            <Pressable style={styles.primaryBtn} onPress={() => setStep(3)} disabled={busy}>
              <Text style={styles.primaryBtnText}>
                {validation && !validation.valid ? 'Use Anyway & Continue' : 'Continue to Closet'}
              </Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </Pressable>
          </Animated.View>
        )}

        {step === 3 && (
          <Animated.View entering={FadeInRight.duration(360)} style={styles.stepWrap}>
            <Text style={styles.eyebrow}>STEP 02 · YOUR CLOSET</Text>
            <Text style={styles.title}>Scan your first pieces</Text>
            <Text style={styles.sub}>
              Snap clothes on a bed or hanger — ATELIER removes the background and smooths creases automatically.
            </Text>

            <GeminiKeyBar compact />

            <CameraScanner
              mode="garment"
              busy={busy}
              busyLabel={busyLabel}
              onCaptureDataUrl={handleGarmentCapture}
              onUseDemo={handleDemoJacket}
              demoLabel="Demo Jacket"
            />

            {pendingSourcePhoto && detectedItems.length > 0 && (
              <DetectedGarmentsPicker
                sourceImageUrl={pendingSourcePhoto}
                items={detectedItems}
                busy={busy}
                itemStatuses={itemStatuses}
                onAddSelected={handleAddSelectedDetected}
                onDismiss={() => {
                  setDetectedItems([]);
                  setPendingSourcePhoto(null);
                  setItemStatuses({});
                }}
              />
            )}

            {myGarments.length > 0 && (
              <View style={styles.tray}>
                <Text style={styles.eyebrow}>SCANNED ({myGarments.length})</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trayList}>
                  {myGarments.map((g) => (
                    <View key={g.id} style={styles.trayItem}>
                      <Image source={{ uri: g.cutoutUrl }} style={styles.trayImg} resizeMode="contain" />
                      <Text style={styles.trayCat}>{g.category}</Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {notice ? <Text style={styles.notice}>{notice}</Text> : null}

            <Pressable style={styles.primaryBtn} onPress={finish} disabled={busy}>
              <Text style={styles.primaryBtnText}>Enter Fitting Room</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </Pressable>
          </Animated.View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.stage },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandWord: { fontSize: 15, fontWeight: '500', letterSpacing: 4, color: COLORS.ink },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { height: 4, borderRadius: 2 },
  skip: { fontSize: 13, fontWeight: '500', color: COLORS.inkSecondary },
  scroll: { paddingHorizontal: 20, paddingBottom: 40 },
  stepWrap: { gap: 14, paddingTop: 6 },
  eyebrow: { fontSize: 10, fontWeight: '600', letterSpacing: 1.8, color: COLORS.inkMuted },
  heroTitle: { fontSize: 38, lineHeight: 42, fontWeight: '400', color: COLORS.ink, letterSpacing: -0.8 },
  title: { fontSize: 28, lineHeight: 33, fontWeight: '400', color: COLORS.ink, letterSpacing: -0.5 },
  lead: { fontSize: 14.5, lineHeight: 22, color: COLORS.inkSecondary },
  sub: { fontSize: 13.5, lineHeight: 20, color: COLORS.inkSecondary },
  teaserStage: {
    borderRadius: RADII.lg,
    backgroundColor: 'rgba(255,255,255,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.75)',
    paddingVertical: 14,
    alignItems: 'center',
  },
  teaserMarker: { width: 20, height: 1.5, backgroundColor: COLORS.ink, marginVertical: 6 },
  teaserThumbs: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  teaserThumb: { width: 38, height: 46 },
  presetRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  presetPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.65)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  presetPillActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  presetPillText: { fontSize: 12, fontWeight: '500', color: COLORS.inkSecondary },
  presetPillTextActive: { color: '#FFFFFF' },
  checksBox: { gap: 8 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: RADII.sm,
    backgroundColor: 'rgba(255,255,255,0.76)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  checkPass: { borderColor: 'rgba(31,106,71,0.24)' },
  checkFail: { borderColor: 'rgba(179,66,53,0.28)' },
  checkLabel: { fontSize: 12.5, fontWeight: '600', color: COLORS.ink },
  checkDetail: { fontSize: 11.5, color: COLORS.inkSecondary, marginTop: 1 },
  modelPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  modelThumbStage: {
    width: 78,
    height: 104,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.stage,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  modelThumb: { width: '100%', height: '100%' },
  cleanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.ink,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  cleanBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  tray: { gap: 8, paddingTop: 4 },
  trayList: { gap: 12 },
  trayItem: { alignItems: 'center', gap: 4 },
  trayImg: { width: 58, height: 70 },
  trayCat: { fontSize: 9.5, textTransform: 'uppercase', letterSpacing: 1, color: COLORS.inkMuted },
  notice: { fontSize: 12.5, color: COLORS.inkSecondary, textAlign: 'center' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.ink,
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  ghostBtn: { alignItems: 'center', paddingVertical: 10 },
  ghostBtnText: { fontSize: 13, fontWeight: '500', color: COLORS.inkSecondary },
});
