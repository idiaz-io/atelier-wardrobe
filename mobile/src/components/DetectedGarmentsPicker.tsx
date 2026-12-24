import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADII } from '../constants/theme';
import type { DetectedGarmentCandidate } from '../services/api';

export type ItemCutStatus = 'idle' | 'processing' | 'added' | 'error';

interface DetectedGarmentsPickerProps {
  sourceImageUrl: string;
  items: DetectedGarmentCandidate[];
  busy: boolean;
  itemStatuses: Record<string, ItemCutStatus>;
  onAddSelected: (selected: DetectedGarmentCandidate[]) => void;
  onDismiss: () => void;
}

export function DetectedGarmentsPicker({
  sourceImageUrl,
  items,
  busy,
  itemStatuses,
  onAddSelected,
  onDismiss,
}: DetectedGarmentsPickerProps) {
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const initial: Record<string, boolean> = {};
    for (const item of items) {
      initial[item.id] = true;
    }
    setSelectedIds(initial);
  }, [items]);

  const toggleItem = (id: string) => {
    if (busy || itemStatuses[id] === 'added') return;
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const actionableItems = items.filter((item) => itemStatuses[item.id] !== 'added');
  const selectedItems = actionableItems.filter((item) => selectedIds[item.id]);
  const allSelected = actionableItems.length > 0 && selectedItems.length === actionableItems.length;

  const toggleAll = () => {
    if (busy) return;
    const nextVal = !allSelected;
    setSelectedIds((prev) => {
      const next = { ...prev };
      for (const item of actionableItems) {
        next[item.id] = nextVal;
      }
      return next;
    });
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Image source={{ uri: sourceImageUrl }} style={styles.sourceThumb} resizeMode="cover" />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.eyebrow}>
            DETECTED IN PHOTO · {items.length} {items.length === 1 ? 'PIECE' : 'PIECES'}
          </Text>
          <Text style={styles.title}>Choose items to add to closet</Text>
          <Text style={styles.sub}>
            Each selected piece will be isolated and pressed into its own transparent cutout.
          </Text>
        </View>
      </View>

      {actionableItems.length > 1 && (
        <View style={styles.toolbar}>
          <Pressable onPress={toggleAll} disabled={busy}>
            <Text style={styles.toolbarLink}>{allSelected ? 'Deselect all' : 'Select all'}</Text>
          </Pressable>
          <Pressable onPress={onDismiss} disabled={busy}>
            <Text style={styles.toolbarDismiss}>Dismiss</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.list}>
        {items.map((item) => {
          const st = itemStatuses[item.id] || 'idle';
          const isAdded = st === 'added';
          const isProcessing = st === 'processing';
          const isError = st === 'error';
          const checked = isAdded || Boolean(selectedIds[item.id]);

          return (
            <Pressable
              key={item.id}
              style={[
                styles.row,
                checked && styles.rowSelected,
                isAdded && styles.rowAdded,
              ]}
              onPress={() => toggleItem(item.id)}
              disabled={busy || isAdded}
            >
              <View style={styles.checkWrap}>
                {isProcessing ? (
                  <ActivityIndicator size="small" color={COLORS.ink} />
                ) : isAdded ? (
                  <Ionicons name="checkmark-circle" size={20} color={COLORS.valid} />
                ) : (
                  <Ionicons
                    name={checked ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={checked ? COLORS.ink : COLORS.inkMuted}
                  />
                )}
              </View>

              <View style={{ flex: 1, gap: 2 }}>
                <View style={styles.rowTop}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <View style={styles.catBadge}>
                    <Text style={styles.catText}>
                      {item.silhouette ? `${item.silhouette} · ` : ''}{item.category}
                    </Text>
                  </View>
                </View>
                <View style={styles.metaRow}>
                  <View style={[styles.colorDot, { backgroundColor: item.colorHex }]} />
                  <Text style={styles.itemMeta} numberOfLines={1}>
                    {item.colorName}
                    {item.brand && item.brand !== 'My Closet' ? ` · ${item.brand}` : ''}
                    {isProcessing ? ' · Cutting out…' : ''}
                    {isAdded ? ' · Added to closet' : ''}
                    {isError ? ' · Failed (tap to retry)' : ''}
                  </Text>
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.actions}>
        {actionableItems.length > 0 ? (
          <Pressable
            style={[styles.primaryBtn, (!selectedItems.length || busy) && styles.primaryBtnDisabled]}
            onPress={() => onAddSelected(selectedItems)}
            disabled={!selectedItems.length || busy}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="sparkles" size={14} color="#FFFFFF" />
            )}
            <Text style={styles.primaryBtnText}>
              {busy
                ? 'Cutting Out Selected…'
                : `Cut Out & Add ${selectedItems.length} ${selectedItems.length === 1 ? 'Piece' : 'Pieces'} to Closet`}
            </Text>
          </Pressable>
        ) : (
          <Pressable style={styles.doneBtn} onPress={onDismiss}>
            <Text style={styles.doneBtnText}>Done</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: 'rgba(18,18,17,0.10)',
    padding: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sourceThumb: {
    width: 58,
    height: 76,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.stage,
  },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.inkMuted,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
  },
  sub: {
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.inkSecondary,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  toolbarLink: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
    textDecorationLine: 'underline',
  },
  toolbarDismiss: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.inkMuted,
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(234,236,235,0.48)',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rowSelected: {
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(18,18,17,0.16)',
  },
  rowAdded: {
    backgroundColor: 'rgba(31,106,71,0.08)',
    borderColor: 'rgba(31,106,71,0.22)',
  },
  checkWrap: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.ink,
  },
  catBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(18,18,17,0.06)',
  },
  catText: {
    fontSize: 9.5,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: COLORS.inkSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  colorDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 0.5,
    borderColor: 'rgba(18,18,17,0.2)',
  },
  itemMeta: {
    flex: 1,
    fontSize: 11.5,
    color: COLORS.inkSecondary,
  },
  actions: {
    paddingTop: 2,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.ink,
  },
  primaryBtnDisabled: {
    opacity: 0.45,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  doneBtn: {
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(18,18,17,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    color: COLORS.ink,
    fontSize: 13,
    fontWeight: '600',
  },
});
