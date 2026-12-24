import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn, ZoomOut } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { COLORS } from '../constants/theme';
import { resolveGarmentFit, resolveOutfitLayerOrder } from '../utils/outfitLogic';
import type { FitAdjust, Garment, GarmentCategory, UserModel } from '../types';

interface ModelStageProps {
  model: UserModel;
  equipped: Partial<Record<GarmentCategory, Garment>>;
  fitOverrides: Record<string, FitAdjust>;
  aiRenderUrl?: string | null;
  showAiRender?: boolean;
  onPressFlank?: (g: Garment) => void;
  stageHeight?: number;
}

export function ModelStage({
  model,
  equipped,
  fitOverrides,
  aiRenderUrl,
  showAiRender = false,
  onPressFlank,
  stageHeight = 365,
}: ModelStageProps) {
  const stageW = Math.round((stageHeight * 3) / 4);
  const lm = model.landmarks;
  const sw = lm.shoulderWidthRatio * stageW;
  const torsoH = (lm.waistY - lm.shoulderY) * stageHeight;
  const legsH = (lm.ankleY - lm.waistY) * stageHeight;
  const activeUpper = equipped.outerwear || equipped.top || equipped.dress || null;
  const activeBottom = equipped.bottom || null;

  const getStyle = (g: Garment) => {
    const fit = resolveGarmentFit(g, equipped, fitOverrides);
    const cx = lm.centerX * stageW + fit.offsetX * stageW;
    const scale = fit.scale;

    if (g.category === 'headwear') {
      const w = sw * 0.56 * scale;
      return { width: w, height: w * 0.72, left: cx - w / 2, top: lm.headTopY * stageHeight - w * 0.42 + fit.offsetY * stageHeight };
    }
    if (g.category === 'outerwear') {
      const volMult =
        fit.silhouette === 'baggy' || fit.silhouette === 'oversized'
          ? 1.15
          : fit.silhouette === 'relaxed'
            ? 1.05
            : fit.silhouette === 'fitted'
              ? 0.9
              : 1.0;
      const baseW = fit.isLongCoat ? 2.15 : fit.isBlazer ? 1.88 : 1.94;
      const w = sw * baseW * volMult * scale;
      const baseH = fit.isLongCoat
        ? (lm.ankleY - lm.shoulderY) * stageHeight * 0.98
        : fit.silhouette === 'cropped'
          ? torsoH * 1.42
          : fit.isBlazer
            ? torsoH * 1.98
            : torsoH * (fit.isBaggyOrWide ? 1.78 : 1.66);
      const h = baseH * scale;
      return { width: w, height: h, left: cx - w / 2, top: lm.shoulderY * stageHeight - stageHeight * 0.118 + fit.offsetY * stageHeight };
    }
    if (g.category === 'dress') {
      const w = sw * (fit.isBaggyOrWide ? 2.08 : fit.silhouette === 'fitted' ? 1.56 : 1.78) * scale;
      const lenRatio = fit.lengthStyle === 'cropped' ? 0.68 : fit.lengthStyle === 'long' ? 0.96 : 0.84;
      const h = (lm.ankleY - lm.shoulderY) * stageHeight * lenRatio * scale;
      return { width: w, height: h, left: cx - w / 2, top: lm.shoulderY * stageHeight - stageHeight * 0.095 + fit.offsetY * stageHeight };
    }
    if (g.category === 'top') {
      const baseMult =
        fit.silhouette === 'baggy' || fit.silhouette === 'oversized'
          ? equipped.outerwear
            ? 1.32
            : 1.94
          : fit.silhouette === 'relaxed'
            ? equipped.outerwear
              ? 1.24
              : 1.72
            : fit.silhouette === 'fitted'
              ? equipped.outerwear
                ? 1.12
                : 1.46
              : equipped.outerwear
                ? 1.18
                : 1.62;
      const w = sw * baseMult * scale;
      const hMult =
        fit.silhouette === 'cropped'
          ? 1.18
          : fit.tuck
            ? 1.42
            : fit.isBaggyOrWide
              ? 1.82
              : 1.62;
      const h = torsoH * hMult * scale;
      return { width: w, height: h, left: cx - w / 2, top: lm.shoulderY * stageHeight - stageHeight * 0.088 + fit.offsetY * stageHeight };
    }
    if (g.category === 'bottom') {
      if (fit.isShorts) {
        const w = sw * (fit.isBaggyOrWide ? 1.84 : 1.56) * scale;
        const h = legsH * 0.62 * scale;
        return { width: w, height: h, left: cx - w / 2, top: lm.waistY * stageHeight - stageHeight * 0.075 + fit.offsetY * stageHeight };
      }
      if (fit.isSkirt) {
        const w = sw * (fit.isBaggyOrWide ? 1.88 : 1.62) * scale;
        const h = legsH * (fit.lengthStyle === 'long' ? 1.12 : fit.lengthStyle === 'cropped' ? 0.68 : 0.98) * scale;
        return { width: w, height: h, left: cx - w / 2, top: lm.waistY * stageHeight - stageHeight * 0.082 + fit.offsetY * stageHeight };
      }
      const wMult =
        fit.silhouette === 'baggy'
          ? 2.18
          : fit.silhouette === 'wide-leg' || fit.silhouette === 'oversized'
            ? 2.02
            : fit.silhouette === 'relaxed'
              ? 1.78
              : fit.silhouette === 'fitted'
                ? 1.48
                : 1.66;
      const hMult =
        fit.lengthStyle === 'full-puddle' || fit.silhouette === 'baggy'
          ? 1.38
          : fit.silhouette === 'wide-leg'
            ? 1.34
            : fit.lengthStyle === 'cropped'
              ? 1.16
              : 1.28;
      const w = sw * wMult * scale;
      const h = legsH * hMult * scale;
      return { width: w, height: h, left: cx - w / 2, top: lm.waistY * stageHeight - stageHeight * 0.086 + fit.offsetY * stageHeight };
    }
    if (g.category === 'footwear') {
      const w = sw * 0.96 * scale;
      return { width: w, height: w * 0.72, left: cx - w / 2, top: lm.ankleY * stageHeight - w * 0.36 + fit.offsetY * stageHeight };
    }
    const w = sw * 0.74 * scale;
    return { width: w, height: w * 1.1, left: cx - w / 2 + sw * 0.78, top: lm.waistY * stageHeight - w * 0.12 + fit.offsetY * stageHeight };
  };

  const layerOrder = resolveOutfitLayerOrder(equipped, fitOverrides);

  return (
    <View style={[styles.wrap, { height: stageHeight }]}>
      {/* Floating Left Chest Flank Pill (Active Outerwear/Top) */}
      {activeUpper && (
        <Animated.View
          key={`left-${activeUpper.id}`}
          entering={ZoomIn.springify().damping(20).stiffness(280)}
          exiting={ZoomOut.duration(160)}
          style={[styles.flankOuter, styles.flankLeft]}
        >
          <Pressable
            onPress={() => onPressFlank?.(activeUpper)}
            accessibilityLabel={`Active top: ${activeUpper.title}`}
            style={styles.flankPress}
          >
            <BlurView intensity={45} tint="light" style={styles.flankBlur}>
              <Image source={{ uri: activeUpper.cutoutUrl }} style={styles.flankImg} resizeMode="contain" />
            </BlurView>
          </Pressable>
        </Animated.View>
      )}

      {/* Floating Right Hip Flank Pill (Active Bottom) */}
      {activeBottom && (
        <Animated.View
          key={`right-${activeBottom.id}`}
          entering={ZoomIn.springify().damping(20).stiffness(280)}
          exiting={ZoomOut.duration(160)}
          style={[styles.flankOuter, styles.flankRight]}
        >
          <Pressable
            onPress={() => onPressFlank?.(activeBottom)}
            accessibilityLabel={`Active bottom: ${activeBottom.title}`}
            style={styles.flankPress}
          >
            <BlurView intensity={45} tint="light" style={styles.flankBlur}>
              <Image source={{ uri: activeBottom.cutoutUrl }} style={styles.flankImg} resizeMode="contain" />
            </BlurView>
          </Pressable>
        </Animated.View>
      )}

      {/* Seamless Model Stage */}
      <View style={[styles.canvas, { width: stageW, height: stageHeight }]}>
        <Image source={{ uri: model.photoUrl }} style={StyleSheet.absoluteFill} resizeMode="contain" />

        {!showAiRender &&
          layerOrder.map((cat) => {
            const g = equipped[cat];
            if (!g?.cutoutUrl) return null;
            const pos = getStyle(g);
            return (
              <Animated.Image
                key={`${cat}-${g.id}`}
                source={{ uri: g.cutoutUrl }}
                resizeMode="contain"
                entering={FadeIn.duration(220)}
                exiting={FadeOut.duration(160)}
                style={[styles.garmentLayer, pos]}
              />
            );
          })}

        {showAiRender && aiRenderUrl ? (
          <Animated.View entering={FadeIn.duration(320)} style={[StyleSheet.absoluteFill, styles.aiOverlay]}>
            <Image source={{ uri: aiRenderUrl }} style={StyleSheet.absoluteFill} resizeMode="contain" />
            <View style={styles.aiBadge}>
              <Text style={styles.aiBadgeText}>AI RENDER</Text>
            </View>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  canvas: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  garmentLayer: {
    position: 'absolute',
  },
  flankOuter: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
    backgroundColor: 'rgba(255,255,255,0.56)',
    shadowColor: '#121211',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
    zIndex: 10,
  },
  flankLeft: {
    left: 16,
    top: '28%',
  },
  flankRight: {
    right: 16,
    top: '50%',
  },
  flankPress: {
    flex: 1,
  },
  flankBlur: {
    flex: 1,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flankImg: {
    width: '100%',
    height: '100%',
  },
  aiOverlay: {
    backgroundColor: COLORS.stage,
  },
  aiBadge: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(18,18,17,0.82)',
  },
  aiBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 1.4,
  },
});
