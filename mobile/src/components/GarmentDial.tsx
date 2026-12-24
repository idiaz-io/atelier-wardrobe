import React, { useEffect } from 'react';
import {
  Dimensions,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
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
import { COLORS } from '../constants/theme';
import type { Garment } from '../types';

export interface MobileDialRow {
  id: string;
  items: Garment[];
  activeId: string | null;
  compact?: boolean;
  onSelect: (g: Garment | null) => void;
}

const SCREEN_W = Dimensions.get('window').width;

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
      [1, 0.42, 0.22, 0.08],
      Extrapolation.CLAMP
    );
    const scale = interpolate(
      dist,
      [0, 1, 2, 3],
      [1.14, 0.9, 0.82, 0.75],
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
            <Text style={styles.noneText}>∅</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

function DialRow({ row }: { row: MobileDialRow }) {
  const step = row.compact ? 60 : 68;
  const rowHeight = row.compact ? 46 : 56;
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
        <Animated.View style={[styles.strip, { left: Math.min(SCREEN_W, 440) / 2 }, stripStyle]}>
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
          colors={[COLORS.stage, 'rgba(234,236,235,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.fadeLeft}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['rgba(234,236,235,0)', COLORS.stage]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.fadeRight}
          pointerEvents="none"
        />
      </View>
    </GestureDetector>
  );
}

export function GarmentDial({ rows }: { rows: MobileDialRow[] }) {
  return (
    <View style={styles.shell}>
      <View style={styles.axisMarker} />
      {rows.map((row) => (
        <DialRow key={row.id} row={row} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    alignItems: 'center',
    paddingTop: 4,
  },
  axisMarker: {
    width: 22,
    height: 1.5,
    borderRadius: 2,
    backgroundColor: COLORS.ink,
    marginBottom: 6,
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
    paddingHorizontal: 4,
    paddingVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotImg: {
    width: '100%',
    height: '100%',
  },
  noneCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(18,18,17,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noneText: {
    fontSize: 13,
    color: COLORS.inkMuted,
  },
  fadeLeft: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 68,
  },
  fadeRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 68,
  },
});
