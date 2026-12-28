import React, { useEffect, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import type { Garment } from '../types';

export interface MobileDialRow {
  id: string;
  label?: string;
  items: Garment[];
  activeId: string | null;
  compact?: boolean;
  onSelect: (g: Garment | null) => void;
}

function triggerTick() {
  if (Platform.OS !== 'web') {
    Haptics.selectionAsync().catch(() => {});
  }
}

function DialSlot({
  item,
  index,
  step,
  rowHeight,
  offsetX,
  onPress,
}: {
  item: Garment | null;
  index: number;
  step: number;
  rowHeight: number;
  offsetX: SharedValue<number>;
  onPress: () => void;
}) {
  const animStyle = useAnimatedStyle(() => {
    const activePos = -offsetX.value / step;
    const dist = Math.abs(index - activePos);
    const opacity = interpolate(
      dist,
      [0, 1, 2, 3.2],
      [1, 0.48, 0.22, 0.08],
      Extrapolation.CLAMP
    );
    const scale = interpolate(
      dist,
      [0, 1, 2, 3],
      [1.12, 0.88, 0.8, 0.72],
      Extrapolation.CLAMP
    );
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.slot,
        {
          width: step,
          height: rowHeight,
          left: index * step - step / 2,
        },
        animStyle,
      ]}
    >
      <Pressable onPress={onPress} style={styles.slotBtn}>
        {item ? (
          <Image source={{ uri: item.cutoutUrl }} style={styles.slotImg} resizeMode="contain" />
        ) : (
          <View style={styles.noneCircle}>
            <Ionicons name="remove" size={14} color={COLORS.inkMuted} />
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

function DialRow({ row, containerWidth }: { row: MobileDialRow; containerWidth: number }) {
  const step = row.compact ? 58 : 66;
  const rowHeight = row.compact ? 42 : 52;
  const slots: Array<Garment | null> = [null, ...row.items];
  const activeIdx = row.activeId
    ? Math.max(0, slots.findIndex((s) => s?.id === row.activeId))
    : 0;

  const offsetX = useSharedValue(-activeIdx * step);
  const startX = useSharedValue(0);

  useEffect(() => {
    offsetX.value = withSpring(-activeIdx * step, {
      damping: 26,
      stiffness: 280,
      mass: 0.75,
    });
  }, [activeIdx, step, offsetX]);

  const commitIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(slots.length - 1, nextIdx));
    if (clamped !== activeIdx) {
      triggerTick();
      row.onSelect(slots[clamped]);
    }
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .onStart(() => {
      startX.value = offsetX.value;
    })
    .onUpdate((e) => {
      const minX = -(slots.length - 1) * step;
      offsetX.value = Math.max(minX - 24, Math.min(24, startX.value + e.translationX));
    })
    .onEnd((e) => {
      const projected = offsetX.value + e.velocityX * 0.08;
      const targetIdx = Math.max(0, Math.min(slots.length - 1, Math.round(-projected / step)));
      offsetX.value = withSpring(-targetIdx * step, { damping: 24, stiffness: 280 });
      runOnJS(commitIndex)(targetIdx);
    });

  const stripStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offsetX.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.rowWrap, { height: rowHeight }]}>
        <Animated.View style={[styles.strip, { left: containerWidth / 2 }, stripStyle]}>
          {slots.map((item, idx) => (
            <DialSlot
              key={item ? item.id : `none-${row.id}`}
              item={item}
              index={idx}
              step={step}
              rowHeight={rowHeight}
              offsetX={offsetX}
              onPress={() => commitIndex(idx)}
            />
          ))}
        </Animated.View>

        <LinearGradient
          colors={['rgba(246,247,246,1)', 'rgba(246,247,246,0.96)', 'rgba(246,247,246,0)']}
          locations={[0, 0.45, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.fadeLeft}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['rgba(246,247,246,0)', 'rgba(246,247,246,0.98)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.fadeRight}
          pointerEvents="none"
        />

        {row.label ? (
          <View style={styles.rowLabelWrap} pointerEvents="none">
            <Text style={styles.rowLabel}>{row.label}</Text>
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

export function GarmentDial({ rows }: { rows: MobileDialRow[] }) {
  const [width, setWidth] = useState(360);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - width) > 2) setWidth(w);
  };

  return (
    <View style={styles.shell} onLayout={onLayout}>
      {/* Center Magnetic Selection Column */}
      <View style={styles.centerReticle} pointerEvents="none">
        <View style={styles.centerTopTick} />
      </View>

      {rows.map((row) => (
        <DialRow key={row.id} row={row} containerWidth={width} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    width: '100%',
    alignSelf: 'center',
    alignItems: 'center',
    position: 'relative',
    paddingVertical: 4,
    gap: 2,
  },
  centerReticle: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    width: 68,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(18,18,17,0.07)',
    alignItems: 'center',
    shadowColor: '#121211',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  centerTopTick: {
    width: 18,
    height: 2,
    borderRadius: 2,
    backgroundColor: COLORS.ink,
    marginTop: -1,
  },
  rowWrap: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  strip: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 0,
  },
  slot: {
    position: 'absolute',
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotBtn: {
    width: '100%',
    height: '100%',
    paddingHorizontal: 5,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotImg: {
    width: '100%',
    height: '100%',
  },
  noneCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(18,18,17,0.16)',
    backgroundColor: 'rgba(18,18,17,0.03)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fadeLeft: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 82,
  },
  fadeRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 64,
  },
  rowLabelWrap: {
    position: 'absolute',
    left: 10,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  rowLabel: {
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.inkMuted,
    textTransform: 'uppercase',
  },
});
