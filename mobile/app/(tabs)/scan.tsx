import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraScanner, type CapturedPhotoMeta } from '../../src/components/CameraScanner';
import {
  DetectedGarmentsPicker,
  type ItemCutStatus,
} from '../../src/components/DetectedGarmentsPicker';
import { GeminiKeyBar } from '../../src/components/GeminiKeyBar';
import { useAtelier } from '../../src/context/AtelierContext';
import { API_BASE_URL, COLORS, RADII } from '../../src/constants/theme';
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
  const { addGarment, saveModel, model, studioModels, geminiApiKey } = useAtelier();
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

  const cutAndAddSingleItem = async (
    sourceDataUrl: string,
    fallbackLabel: string,
    target?: DetectedGarmentCandidate
  ): Promise<{ piece: Garment; usedNanoBanana: boolean }> => {
    const res = await pressGarmentPhoto({
      imageBase64: sourceDataUrl,
      pressStrength: 62,
      geminiApiKey: geminiApiKey || undefined,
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
        setStatus(`Added ${addedCount} ${addedCount === 1 ? 'piece' : 'pieces'} to your closet — ready to wear in Fitting.`);
      } else if (addedCount > 0) {
        setStatus(`Added ${addedCount} ${addedCount === 1 ? 'piece' : 'pieces'}; ${failedCount} failed — tap any failed item to retry.`);
      } else {
        setStatus('Could not cut out the selected items — check your Gemini API key and try again.');
      }
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  const handleCapture = async (dataUrl: string, label: string, meta?: CapturedPhotoMeta) => {
    setBusy(true);
    setStatus('');
    setValidation(null);
    setDetectedItems([]);
    setPendingSourcePhoto(null);
    setItemStatuses({});
    try {
      if (mode === 'model') {
        setBusyLabel(geminiApiKey ? 'Checking full-body framing with Gemini Vision…' : 'Checking photo quality…');
        setCapturedModelRaw(dataUrl);
        const res = await validateModelPhoto(dataUrl, {
          geminiApiKey: geminiApiKey || undefined,
          width: meta?.width,
          height: meta?.height,
          onProgress: setBusyLabel,
        });
        setValidation(res);
        if (res.processed) {
          await saveModel({
            id: 'custom-model',
            label: 'My Photo',
            photoUrl: res.processed.photoUrl,
            heightCm: 172,
            bodyFit: 'Tailored',
            landmarks: res.processed.landmarks,
          });
        }
        setStatus(res.summary);
      } else {
        if (geminiApiKey.trim()) {
          setBusyLabel('Detecting all garments in photo…');
          const detection = await detectGarmentsInPhoto(dataUrl, geminiApiKey);
          if (detection.ok) {
            if (detection.items.length === 0) {
              setStatus('No clothing items detected in this photo — try framing the garment or outfit clearly.');
              return;
            }
            if (detection.items.length > 1) {
              setPendingSourcePhoto(dataUrl);
              setDetectedItems(detection.items);
              setStatus(`Found ${detection.items.length} garments in this photo — select which ones to add to your closet.`);
              return;
            }
            // Exactly 1 garment detected — cut it out directly using its detected target details
            const sole = detection.items[0];
            setBusyLabel(`Nano Banana cutting out "${sole.title}"…`);
            const { piece } = await cutAndAddSingleItem(dataUrl, sole.title, sole);
            setRecentGarments([piece]);
            setStatus(`Nano Banana cut out "${piece.title}" (${piece.category}) — ready to wear in Fitting.`);
            return;
          }
        }

        setBusyLabel(geminiApiKey ? 'Nano Banana cutting out & pressing garment…' : 'Cutting out & pressing…');
        const { piece, usedNanoBanana } = await cutAndAddSingleItem(dataUrl, label);
        setRecentGarments([piece]);
        setStatus(
          usedNanoBanana
            ? `Nano Banana cut out "${piece.title}" (${piece.category}) — ready to wear in Fitting.`
            : `Pressed "${piece.title}". Connect your Gemini API key above for multi-item detection & Nano Banana cutouts.`
        );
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
    if (!geminiApiKey || !source) return;
    setBusy(true);
    setBusyLabel('Cutting you out & building studio model with Nano Banana…');
    try {
      const res = await cleanModelBackdrop(source, geminiApiKey, setBusyLabel);
      if (res.ok) {
        await saveModel({ ...model, photoUrl: res.photoUrl, landmarks: res.landmarks });
        setStatus(`Studio model cutout regenerated (${res.model}) — ready in Fitting.`);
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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>BUILT-IN CAMERA · NANO BANANA</Text>
        <Text style={styles.title}>{mode === 'garment' ? 'Scan garments or outfits' : 'Update my photo'}</Text>

        <GeminiKeyBar compact />

        <View style={styles.toggle}>
          <Pressable
            style={[styles.toggleBtn, mode === 'garment' && styles.toggleBtnActive]}
            onPress={() => {
              setMode('garment');
              setValidation(null);
              setStatus('');
            }}
          >
            <Text style={[styles.toggleText, mode === 'garment' && styles.toggleTextActive]}>Garment</Text>
          </Pressable>
          <Pressable
            style={[styles.toggleBtn, mode === 'model' && styles.toggleBtnActive]}
            onPress={() => {
              setMode('model');
              setRecentGarments([]);
              setDetectedItems([]);
              setPendingSourcePhoto(null);
              setStatus('');
            }}
          >
            <Text style={[styles.toggleText, mode === 'model' && styles.toggleTextActive]}>My Photo</Text>
          </Pressable>
        </View>

        <CameraScanner
          mode={mode}
          busy={busy}
          busyLabel={busyLabel}
          onCaptureDataUrl={handleCapture}
          onUseDemo={handleDemo}
          demoLabel={mode === 'garment' ? 'Demo Jacket' : 'Studio I'}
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

        {recentGarments.length === 1 && (
          <View style={styles.previewCard}>
            <View style={styles.previewStage}>
              <Image source={{ uri: recentGarments[0].cutoutUrl }} style={styles.previewImg} resizeMode="contain" />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.eyebrow}>{recentGarments[0].category.toUpperCase()}</Text>
              <Text style={styles.previewTitle}>{recentGarments[0].title}</Text>
              <Text style={styles.previewSub}>
                {recentGarments[0].colorName} · {recentGarments[0].brand}
              </Text>
            </View>
          </View>
        )}

        {recentGarments.length > 1 && (
          <View style={styles.multiStripCard}>
            <Text style={styles.eyebrow}>ADDED TO CLOSET ({recentGarments.length})</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.multiStripRow}>
              {recentGarments.map((g) => (
                <View key={g.id} style={styles.multiStripItem}>
                  <View style={styles.multiStripStage}>
                    <Image source={{ uri: g.cutoutUrl }} style={styles.previewImg} resizeMode="contain" />
                  </View>
                  <Text style={styles.multiStripTitle} numberOfLines={1}>
                    {g.title}
                  </Text>
                  <Text style={styles.multiStripCat}>{g.category}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {validation && (
          <View style={styles.checks}>
            {capturedModelRaw && (
              <View style={styles.previewCard}>
                <View style={styles.previewStage}>
                  <Image source={{ uri: model.photoUrl }} style={styles.previewImg} resizeMode="contain" />
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={styles.previewTitle}>
                    {validation.valid ? 'Studio Model Cutout Ready' : 'Needs Adjustment'}
                  </Text>
                  <Text style={styles.previewSub}>{validation.summary}</Text>
                  {geminiApiKey ? (
                    <Pressable style={styles.cleanBtn} onPress={handleCleanBackdrop} disabled={busy}>
                      <Ionicons name="sparkles" size={13} color="#FFFFFF" />
                      <Text style={styles.goBtnText}>Re-cut Model</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            )}
            {validation.checks.map((c) => (
              <View key={c.id} style={[styles.checkRow, c.passed ? styles.checkPass : styles.checkFail]}>
                <Ionicons
                  name={c.passed ? 'checkmark-circle' : 'alert-circle'}
                  size={17}
                  color={c.passed ? COLORS.valid : COLORS.warn}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.checkText}>{c.label}</Text>
                  <Text style={styles.checkDetail}>{c.detail}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {status ? (
          <View style={styles.statusBox}>
            <Text style={styles.statusText}>{status}</Text>
            <Pressable style={styles.goBtn} onPress={() => router.push('/(tabs)')}>
              <Text style={styles.goBtnText}>Open Fitting →</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.stage },
  scroll: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 110 : 100, gap: 14 },
  eyebrow: { fontSize: 10, fontWeight: '600', letterSpacing: 1.8, color: COLORS.inkMuted },
  title: { fontSize: 30, fontWeight: '400', color: COLORS.ink, letterSpacing: -0.5 },
  toggle: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.58)',
    borderRadius: RADII.pill,
    padding: 3,
    alignSelf: 'flex-start',
  },
  toggleBtn: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: RADII.pill },
  toggleBtnActive: { backgroundColor: COLORS.ink },
  toggleText: { fontSize: 12, fontWeight: '600', color: COLORS.inkSecondary },
  toggleTextActive: { color: '#FFFFFF' },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.hairline,
    padding: 12,
  },
  previewStage: {
    width: 82,
    height: 102,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.stage,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  previewImg: { width: '100%', height: '100%' },
  previewTitle: { fontSize: 15, fontWeight: '600', color: COLORS.ink },
  previewSub: { fontSize: 12, color: COLORS.inkSecondary, lineHeight: 17 },
  multiStripCard: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.hairline,
    padding: 12,
    gap: 10,
  },
  multiStripRow: { gap: 12 },
  multiStripItem: { width: 92, alignItems: 'center', gap: 4 },
  multiStripStage: {
    width: 86,
    height: 106,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.stage,
    padding: 6,
  },
  multiStripTitle: { fontSize: 11.5, fontWeight: '600', color: COLORS.ink, textAlign: 'center', width: '100%' },
  multiStripCat: { fontSize: 9.5, textTransform: 'uppercase', letterSpacing: 1, color: COLORS.inkMuted },
  cleanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.ink,
  },
  checks: { gap: 8 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: 'rgba(255,255,255,0.78)',
    padding: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  checkPass: { borderColor: 'rgba(31,106,71,0.24)' },
  checkFail: { borderColor: 'rgba(179,66,53,0.28)' },
  checkText: { fontSize: 12.5, fontWeight: '600', color: COLORS.ink },
  checkDetail: { fontSize: 11.5, color: COLORS.inkSecondary, marginTop: 1 },
  statusBox: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: RADII.md,
    padding: 14,
    gap: 8,
    alignItems: 'center',
  },
  statusText: { fontSize: 13, color: COLORS.ink, textAlign: 'center' },
  goBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: RADII.pill, backgroundColor: COLORS.ink },
  goBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
});
