import { useMemo, useState } from 'react';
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
import { RADII } from '../../src/constants/theme';
import { inferGarmentSilhouette } from '../../src/utils/outfitLogic';
import type { Garment, GarmentCategory, GarmentSilhouette } from '../../src/types';

type FilterId = 'all' | 'outerwear' | 'tops' | 'bottoms' | 'footwear' | 'bags';

const FILTERS: Array<{ id: FilterId; label: string; cats?: GarmentCategory[] }> = [
  { id: 'all', label: 'All' },
  { id: 'outerwear', label: 'Outerwear', cats: ['outerwear'] },
  { id: 'tops', label: 'Tops', cats: ['top', 'dress'] },
  { id: 'bottoms', label: 'Bottoms', cats: ['bottom'] },
  { id: 'footwear', label: 'Shoes', cats: ['footwear'] },
  { id: 'bags', label: 'Bags', cats: ['accessory', 'headwear'] },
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

function formatSilhouetteLabel(sil: GarmentSilhouette): string {
  return sil
    .split('-')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('-');
}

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
    theme,
    isDark,
  } = useAtelier();
  const [filter, setFilter] = useState<FilterId>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visibleGarments = useMemo(() => {
    const active = FILTERS.find((f) => f.id === filter);
    if (!active?.cats) return garments;
    return garments.filter((g) => active.cats!.includes(g.category));
  }, [garments, filter]);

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
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.stage }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Editorial Concept B Closet Header */}
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: theme.ink }]}>Closet</Text>
            <Text style={[styles.countText, { color: theme.inkMuted }]}>{garments.length} pieces</Text>
          </View>
          <Pressable
            style={[styles.scanBtn, { backgroundColor: theme.ctaBg }]}
            onPress={() => router.push('/(tabs)/scan')}
          >
            <Ionicons name="add" size={15} color={theme.ctaText} />
            <Text style={[styles.scanBtnText, { color: theme.ctaText }]}>Scan</Text>
          </Pressable>
        </View>

        {/* Horizontal Category Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <Pressable
                key={f.id}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.ctaBg : theme.card,
                    borderColor: active ? theme.ctaBg : theme.cardBorder,
                  },
                ]}
                onPress={() => setFilter(f.id)}
              >
                <Text style={[styles.filterText, { color: active ? theme.ctaText : theme.inkSecondary }]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Spacious 2-Column Editorial Lookbook Grid */}
        <View style={styles.grid}>
          {visibleGarments.map((g) => {
            const sil = inferGarmentSilhouette(g, fitOverrides[g.id]);
            return (
              <Pressable
                key={g.id}
                style={[
                  styles.gridCard,
                  {
                    backgroundColor: theme.card,
                    borderColor: theme.cardBorder,
                  },
                ]}
                onPress={() => setSelectedId(g.id)}
              >
                <View style={[styles.imgStage, { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F8F6F2' }]}>
                  <Image source={{ uri: g.cutoutUrl }} style={styles.cardImg} resizeMode="contain" />
                </View>
                <View style={styles.cardBody}>
                  <Text style={[styles.cardTitle, { color: theme.ink }]} numberOfLines={1}>
                    {g.title}
                  </Text>
                  <View style={styles.metaRow}>
                    <View style={[styles.dot, { backgroundColor: g.colorHex }]} />
                    <View style={[styles.silBadge, { backgroundColor: theme.pillBg }]}>
                      <Text style={[styles.silText, { color: theme.inkSecondary }]}>
                        {formatSilhouetteLabel(sil)}
                      </Text>
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Garment Inspector & Silhouette/Category Editor Modal */}
      <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelectedId(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSelectedId(null)}>
          <Pressable style={[styles.sheet, { backgroundColor: theme.surface }]} onPress={() => {}}>
            {selected && (() => {
              const currentSil = inferGarmentSilhouette(selected, fitOverrides[selected.id]);
              return (
                <>
                  <Image source={{ uri: selected.cutoutUrl }} style={styles.sheetImg} resizeMode="contain" />
                  <Text style={[styles.eyebrow, { color: theme.inkMuted }]}>
                    {selected.brand.toUpperCase()} · {selected.category.toUpperCase()} · {currentSil.toUpperCase()}
                  </Text>
                  <Text style={[styles.sheetTitle, { color: theme.ink }]}>{selected.title}</Text>
                  <Text style={[styles.sheetSub, { color: theme.inkSecondary }]}>
                    {selected.colorName} · {selected.season}
                  </Text>

                  <View style={styles.editBlock}>
                    <Text style={[styles.editLabel, { color: theme.inkMuted }]}>SILHOUETTE / SHAPE</Text>
                    <View style={styles.pillRow}>
                      {SILHOUETTE_OPTIONS.map((opt) => {
                        const active = currentSil === opt.id;
                        return (
                          <Pressable
                            key={opt.id}
                            style={[
                              styles.chip,
                              { backgroundColor: active ? theme.ctaBg : theme.pillBg },
                            ]}
                            onPress={() => handleSetSilhouette(selected, opt.id)}
                          >
                            <Text style={[styles.chipText, { color: active ? theme.ctaText : theme.inkSecondary }]}>
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  {isMine(selected.id) && (
                    <View style={styles.editBlock}>
                      <Text style={[styles.editLabel, { color: theme.inkMuted }]}>CATEGORY</Text>
                      <View style={styles.pillRow}>
                        {ALL_CATEGORIES.map((cat) => {
                          const active = selected.category === cat.id;
                          return (
                            <Pressable
                              key={cat.id}
                              style={[
                                styles.chip,
                                { backgroundColor: active ? theme.ctaBg : theme.pillBg },
                              ]}
                              onPress={() => handleSetCategory(selected, cat.id)}
                            >
                              <Text style={[styles.chipText, { color: active ? theme.ctaText : theme.inkSecondary }]}>
                                {cat.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  <View style={styles.sheetActions}>
                    <Pressable
                      style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.ctaBg }]}
                      onPress={() => {
                        setSlot(selected.category, selected);
                        setSelectedId(null);
                        router.push('/(tabs)');
                      }}
                    >
                      <Text style={[styles.primaryBtnText, { color: theme.ctaText }]}>Wear in Fitting</Text>
                    </Pressable>
                    {isMine(selected.id) && (
                      <Pressable
                        style={[styles.deleteBtn, { backgroundColor: theme.warnBg }]}
                        onPress={async () => {
                          await removeGarment(selected.id);
                          setSelectedId(null);
                        }}
                      >
                        <Ionicons name="trash-outline" size={18} color={theme.warn} />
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
  safe: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingBottom: Platform.OS === 'ios' ? 112 : 100 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    paddingBottom: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 10,
  },
  title: { fontSize: 30, fontWeight: '500', letterSpacing: -0.6 },
  countText: { fontSize: 13, fontWeight: '500' },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  scanBtnText: { fontSize: 12.5, fontWeight: '700' },
  filterRow: {
    gap: 8,
    paddingBottom: 14,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  filterText: { fontSize: 12, fontWeight: '600' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  gridCard: {
    width: '48%',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
  },
  imgStage: {
    width: '100%',
    height: 168,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardImg: { width: '100%', height: '100%' },
  cardBody: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 6,
  },
  cardTitle: { fontSize: 13, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 0.6,
    borderColor: 'rgba(18,18,17,0.2)',
  },
  silBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  silText: { fontSize: 10.5, fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,12,11,0.42)',
    justifyContent: 'flex-end',
    padding: 18,
  },
  sheet: {
    borderRadius: RADII.lg,
    padding: 20,
    gap: 6,
    alignItems: 'center',
  },
  sheetImg: { width: 140, height: 165, marginBottom: 4 },
  eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  sheetTitle: { fontSize: 20, fontWeight: '600', textAlign: 'center' },
  sheetSub: { fontSize: 13 },
  editBlock: { width: '100%', marginTop: 10, gap: 6 },
  editLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 1.4 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADII.pill },
  chipText: { fontSize: 11.5, fontWeight: '600' },
  sheetActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 16 },
  primaryBtn: {
    paddingVertical: 13,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '700' },
  deleteBtn: {
    width: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
