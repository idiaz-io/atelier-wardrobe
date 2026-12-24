import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraScanner } from '../../src/components/CameraScanner';
import { useAtelier } from '../../src/context/AtelierContext';
import { API_BASE_URL, COLORS, RADII } from '../../src/constants/theme';
import { pressGarmentPhoto, validateModelPhoto } from '../../src/services/api';
import type { Garment, GarmentCategory, ModelValidationResult } from '../../src/types';

export default function ScanScreen() {
  const router = useRouter();
  const { addGarment, saveModel, studioModels, geminiApiKey } = useAtelier();
  const [mode, setMode] = useState<'garment' | 'model'>('garment');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [validation, setValidation] = useState<ModelValidationResult | null>(null);

  const handleCapture = async (dataUrl: string, label: string) => {
    setBusy(true);
    setStatus('');
    setValidation(null);
    try {
      if (mode === 'model') {
        const res = await validateModelPhoto(dataUrl);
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
        const res = await pressGarmentPhoto({
          imageBase64: dataUrl,
          pressStrength: 62,
          geminiApiKey: geminiApiKey || undefined,
        });
        const cat = (res.category || 'outerwear') as GarmentCategory;
        const piece: Garment = {
          id: `scan_${Date.now()}`,
          ownerId: 'local',
          creatorHandle: 'me',
          title: res.aiMeta?.title || label,
          brand: res.aiMeta?.brand || 'My Closet',
          category: cat,
          colorHex: res.dominantColorHex || '#62684B',
          colorName: res.dominantColorName || 'Olive',
          season: 'All-Season',
          priceUsd: 0,
          storeName: 'Personal Closet',
          sourceUrl: '',
          size: 'M',
          fitNotes: 'Scanned directly in ATELIER mobile camera.',
          cutoutUrl: res.cutoutUrl,
          originalUrl: '',
          pressedScore: res.pressedScore || 96,
          fitAdjust: res.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: cat === 'top' },
          isPublic: false,
          isFeatured: false,
          isWishlist: false,
        };
        await addGarment(piece);
        setStatus(`Pressed "${piece.title}" — ready to wear in Fitting.`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Processing failed — try again.');
    } finally {
      setBusy(false);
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
    setStatus('Demo jacket added — open Fitting to try it on.');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>BUILT-IN CAMERA</Text>
        <Text style={styles.title}>{mode === 'garment' ? 'Scan a garment' : 'Update my photo'}</Text>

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
              setStatus('');
            }}
          >
            <Text style={[styles.toggleText, mode === 'model' && styles.toggleTextActive]}>My Photo</Text>
          </Pressable>
        </View>

        <CameraScanner
          mode={mode}
          busy={busy}
          onCaptureDataUrl={handleCapture}
          onUseDemo={handleDemo}
          demoLabel={mode === 'garment' ? 'Demo Jacket' : 'Studio I'}
        />

        {validation && (
          <View style={styles.checks}>
            {validation.checks.map((c) => (
              <View key={c.id} style={styles.checkRow}>
                <Ionicons
                  name={c.passed ? 'checkmark-circle' : 'alert-circle'}
                  size={17}
                  color={c.passed ? COLORS.valid : COLORS.warn}
                />
                <Text style={styles.checkText}>
                  {c.label}: <Text style={{ color: COLORS.inkSecondary }}>{c.detail}</Text>
                </Text>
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
  checks: { gap: 6 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.75)',
    padding: 10,
    borderRadius: RADII.sm,
  },
  checkText: { fontSize: 12, fontWeight: '600', color: COLORS.ink, flex: 1 },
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
