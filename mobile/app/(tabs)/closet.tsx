import { useState } from 'react';
import {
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
import { Ionicons } from '@expo/vector-icons';
import { useAtelier } from '../../src/context/AtelierContext';
import { COLORS, RADII } from '../../src/constants/theme';
import { inferGarmentSilhouette } from '../../src/utils/outfitLogic';
import type { Garment, GarmentCategory, GarmentSilhouette } from '../../src/types';

const RAILS: Array<{ id: string; title: string; cats: GarmentCategory[] }> = [
  { id: 'outerwear', title: 'Outerwear', cats: ['outerwear'] },
  { id: 'tops', title: 'Tops & Knits', cats: ['top', 'dress'] },
  { id: 'bottoms', title: 'Trousers & Skirts', cats: ['bottom'] },
  { id: 'footwear', title: 'Footwear', cats: ['footwear'] },
  { id: 'acc', title: 'Hats & Bags', cats: ['headwear', 'accessory'] },
];

const ALL_CATEGORIES: Array<{ id: GarmentCategory; label: string }> = [
  { id: 'outerwear', label: 'Outerwear' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'dress', label: 'Dress' },
  { id: 'footwear', label: 'Footwear' },
  { id: 'headwear', label: 'Hat' },
  { id: 'accessory', label: 'Bag/Acc' },
];

const SILHOUETTE_OPTIONS: Array<{ id: GarmentSilhouette; label: string }> = [
  { id: 'fitted', label: 'Fitted' },
  { id: 'tailored', label: 'Tailored' },
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'wide-leg', label: 'Wide-Leg' },
  { id: 'baggy', label: 'Baggy' },
  { id: 'oversized', label: 'Oversized' },
  { id: 'cropped', label: 'Cropped' },
];

export default function ClosetScreen() {
  const router = useRouter();
  const {
    garments,
    myGarments,
    setSlot,
    updateGarment,
    removeGarment,
    fitOverrides,
    updateFit,
  } = useAtelier();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected: Garment | null = selectedId ? garments.find((g) => g.id === selectedId) || null : null;
  const isMine = (id: string) => myGarments.some((g) => g.id === id);

  const handleSetCategory = async (g: Garment, category: GarmentCategory) => {
    if (!isMine(g.id)) return;
    await updateGarment(g.id, { category });
  };

  const handleSetSilhouette = async (g: Garment, silhouette: GarmentSilhouette) => {
    const baseFit = fitOverrides[g.id] || g.fitAdjust || { scale: 1, offsetX: 0, offsetY: 0, tuck: false };
    updateFit(g.id, { ...baseFit, silhouette });
    if (isMine(g.id)) {
      await updateGarment(g.id, { silhouette });
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>MY CLOSET · {garments.length}</Text>
            <Text style={styles.title}>Floating archive</Text>
          </View>
          <Pressable style={styles.scanBtn} onPress={() => router.push('/(tabs)/scan')}>
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.scanBtnText}>Scan</Text>
          </Pressable>
        </View>

        {RAILS.map((rail) => {
          const items = garments.filter((g) => rail.cats.includes(g.category));
          if (!items.length) return null;
          return (
            <View key={rail.id} style={styles.rail}>
              <View style={styles.railHead}>
                <Text style={styles.railTitle}>{rail.title}</Text>
                <Text style={styles.railCount}>{items.length}</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.railRow}>
                {items.map((g) => (
                  <Pressable key={g.id} style={styles.floatTile} onPress={() => setSelectedId(g.id)}>
                    <Image source={{ uri: g.cutoutUrl }} style={styles.floatImg} resizeMode="contain" />
                    <Text style={styles.floatName} numberOfLines={1}>
                      {g.title}
                    </Text>
                    <View style={styles.colorRow}>
                      <View style={[styles.dot, { backgroundColor: g.colorHex }]} />
                      <Text style={styles.colorLabel}>{g.colorName}</Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          );
        })}
      </ScrollView>

      <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelectedId(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSelectedId(null)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            {selected && (() => {
              const currentSil = inferGarmentSilhouette(selected, fitOverrides[selected.id]);
              return (
                <>
                  <Image source={{ uri: selected.cutoutUrl }} style={styles.sheetImg} resizeMode="contain" />
                  <Text style={styles.eyebrow}>
                    {selected.brand.toUpperCase()} · {selected.category.toUpperCase()} · {currentSil.toUpperCase()}
                  </Text>
                  <Text style={styles.sheetTitle}>{selected.title}</Text>
                  <Text style={styles.sheetSub}>
                    {selected.colorName} · {selected.season}
                  </Text>

                  <View style={styles.editBlock}>
                    <Text style={styles.editLabel}>SILHOUETTE / SHAPE</Text>
                    <View style={styles.pillRow}>
                      {SILHOUETTE_OPTIONS.map((opt) => {
                        const active = currentSil === opt.id;
                        return (
                          <Pressable
                            key={opt.id}
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() => handleSetSilhouette(selected, opt.id)}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {isMine(selected.id) && (
                    <View style={styles.editBlock}>
                      <Text style={styles.editLabel}>CATEGORY</Text>
                      <View style={styles.pillRow}>
                        {ALL_CATEGORIES.map((cat) => {
                          const active = selected.category === cat.id;
                          return (
                            <Pressable
                              key={cat.id}
                              style={[styles.chip, active && styles.chipActive]}
                              onPress={() => handleSetCategory(selected, cat.id)}
                            >
                              <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat.label}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  <View style={styles.sheetActions}>
                    <Pressable
                      style={[styles.primaryBtn, { flex: 1 }]}
                      onPress={() => {
                        setSlot(selected.category, selected);
                        setSelectedId(null);
                        router.push('/(tabs)');
                      }}
                    >
                      <Text style={styles.primaryBtnText}>Wear Now</Text>
                    </Pressable>
                    {isMine(selected.id) && (
                      <Pressable
                        style={styles.deleteBtn}
                        onPress={async () => {
                          await removeGarment(selected.id);
                          setSelectedId(null);
                        }}
                      >
                        <Ionicons name="trash-outline" size={18} color={COLORS.warn} />
                      </Pressable>
                    )}
                  </View>
                </>
              );
            })()}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.stage },
  scroll: { paddingHorizontal: 20, paddingBottom: Platform.OS === 'ios' ? 110 : 100 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  eyebrow: { fontSize: 10, fontWeight: '600', letterSpacing: 1.6, color: COLORS.inkMuted },
  title: { fontSize: 30, fontWeight: '400', color: COLORS.ink, letterSpacing: -0.5, marginTop: 2 },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  scanBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  rail: { marginTop: 18 },
  railHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.hairline,
    marginBottom: 14,
  },
  railTitle: { fontSize: 22, fontWeight: '400', color: COLORS.ink },
  railCount: { fontSize: 11, color: COLORS.inkMuted },
  railRow: { gap: 18, paddingRight: 16 },
  floatTile: { width: 126, alignItems: 'center', gap: 6 },
  floatImg: { width: 118, height: 144 },
  floatName: { fontSize: 11.5, fontWeight: '500', color: COLORS.ink, textAlign: 'center', width: '100%' },
  colorRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 0.5, borderColor: 'rgba(18,18,17,0.2)' },
  colorLabel: { fontSize: 10.5, color: COLORS.inkMuted },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,18,17,0.34)',
    justifyContent: 'flex-end',
    padding: 18,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.lg,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  sheetImg: { width: 148, height: 180, marginBottom: 4 },
  sheetTitle: { fontSize: 21, fontWeight: '400', color: COLORS.ink, textAlign: 'center' },
  sheetSub: { fontSize: 13, color: COLORS.inkSecondary },
  editBlock: {
    width: '100%',
    gap: 6,
    marginTop: 8,
  },
  editLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.inkMuted,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(18,18,17,0.06)',
  },
  chipActive: {
    backgroundColor: COLORS.ink,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  sheetActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 14 },
  primaryBtn: {
    height: 44,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' },
  deleteBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(179,66,53,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
