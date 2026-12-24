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
import type { Garment, GarmentCategory } from '../../src/types';

const RAILS: Array<{ id: string; title: string; cats: GarmentCategory[] }> = [
  { id: 'outerwear', title: 'Outerwear', cats: ['outerwear'] },
  { id: 'tops', title: 'Tops & Knits', cats: ['top', 'dress'] },
  { id: 'bottoms', title: 'Trousers & Skirts', cats: ['bottom'] },
  { id: 'footwear', title: 'Footwear', cats: ['footwear'] },
  { id: 'acc', title: 'Hats & Bags', cats: ['headwear', 'accessory'] },
];

export default function ClosetScreen() {
  const router = useRouter();
  const { garments, myGarments, setSlot, removeGarment } = useAtelier();
  const [selected, setSelected] = useState<Garment | null>(null);

  const isMine = (id: string) => myGarments.some((g) => g.id === id);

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
                  <Pressable key={g.id} style={styles.floatTile} onPress={() => setSelected(g)}>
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

      <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSelected(null)}>
          <View style={styles.sheet}>
            {selected && (
              <>
                <Image source={{ uri: selected.cutoutUrl }} style={styles.sheetImg} resizeMode="contain" />
                <Text style={styles.eyebrow}>
                  {selected.brand.toUpperCase()} · {selected.category.toUpperCase()}
                </Text>
                <Text style={styles.sheetTitle}>{selected.title}</Text>
                <Text style={styles.sheetSub}>
                  {selected.colorName} · {selected.season}
                </Text>
                <View style={styles.sheetActions}>
                  <Pressable
                    style={[styles.primaryBtn, { flex: 1 }]}
                    onPress={() => {
                      setSlot(selected.category, selected);
                      setSelected(null);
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
                        setSelected(null);
                      }}
                    >
                      <Ionicons name="trash-outline" size={18} color={COLORS.warn} />
                    </Pressable>
                  )}
                </View>
              </>
            )}
          </View>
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
  sheetImg: { width: 180, height: 220, marginBottom: 6 },
  sheetTitle: { fontSize: 22, fontWeight: '400', color: COLORS.ink, textAlign: 'center' },
  sheetSub: { fontSize: 13, color: COLORS.inkSecondary },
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
