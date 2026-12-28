import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn, ZoomOut } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Ellipse, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { LIGHT_THEME, RADII, type ThemePalette } from '../constants/theme';
import { resolveGarmentFit, resolveOutfitLayerOrder } from '../utils/outfitLogic';
import type { FitAdjust, Garment, GarmentCategory, UserModel } from '../types';

interface ModelStageProps {
  model: UserModel;
  equipped: Partial<Record<GarmentCategory, Garment>>;
  fitOverrides: Record<string, FitAdjust>;
  aiRenderUrl?: string | null;
  showAiRender?: boolean;
  isCachedRender?: boolean;
  onPressFlank?: (g: Garment) => void;
  stageHeight?: number;
  fullBleed?: boolean;
  theme?: ThemePalette;
  topInset?: number;
  bottomSlot?: React.ReactNode;
}

export function ModelStage({
  model,
  equipped,
  fitOverrides,
  aiRenderUrl,
  showAiRender = false,
  isCachedRender = false,
  onPressFlank,
  stageHeight = 420,
  fullBleed = false,
  theme = LIGHT_THEME,
  topInset = 0,
  bottomSlot,
}: ModelStageProps) {
  const isDark = theme.mode === 'dark';
  const stageW = Math.round((stageHeight * 3) / 4);
  const lm = model.landmarks;
  const sw = lm.shoulderWidthRatio * stageW;
  const torsoH = (lm.waistY - lm.shoulderY) * stageHeight;
  const legsH = (lm.ankleY - lm.waistY) * stageHeight;

  const activePieces: Garment[] = [
    equipped.outerwear,
    equipped.top || equipped.dress,
    equipped.bottom,
    equipped.footwear,
    equipped.headwear,
    equipped.accessory,
  ].filter((g): g is Garment => Boolean(g));

  const getStyle = (g: Garment) => {
    const fit = resolveGarmentFit(g, equipped, fitOverrides);
    const cx = lm.centerX * stageW + fit.offsetX * stageW;
    const scale = fit.scale;

    if (g.category === 'headwear') {
      const w = sw * 0.56 * scale;
      return {
        width: w,
        height: w * 0.72,
        left: cx - w / 2,
        top: lm.headTopY * stageHeight - w * 0.42 + fit.offsetY * stageHeight,
      };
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
      return {
        width: w,
        height: h,
        left: cx - w / 2,
        top: lm.shoulderY * stageHeight - stageHeight * 0.118 + fit.offsetY * stageHeight,
      };
    }
    if (g.category === 'dress') {
      const w = sw * (fit.isBaggyOrWide ? 2.08 : fit.silhouette === 'fitted' ? 1.56 : 1.78) * scale;
      const lenRatio = fit.lengthStyle === 'cropped' ? 0.68 : fit.lengthStyle === 'long' ? 0.96 : 0.84;
      const h = (lm.ankleY - lm.shoulderY) * stageHeight * lenRatio * scale;
      return {
        width: w,
        height: h,
        left: cx - w / 2,
        top: lm.shoulderY * stageHeight - stageHeight * 0.095 + fit.offsetY * stageHeight,
      };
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
      return {
        width: w,
        height: h,
        left: cx - w / 2,
        top: lm.shoulderY * stageHeight - stageHeight * 0.088 + fit.offsetY * stageHeight,
      };
    }
    if (g.category === 'bottom') {
      if (fit.isShorts) {
        const w = sw * (fit.isBaggyOrWide ? 1.84 : 1.56) * scale;
        const h = legsH * 0.62 * scale;
        return {
          width: w,
          height: h,
          left: cx - w / 2,
          top: lm.waistY * stageHeight - stageHeight * 0.075 + fit.offsetY * stageHeight,
        };
      }
      if (fit.isSkirt) {
        const w = sw * (fit.isBaggyOrWide ? 1.88 : 1.62) * scale;
        const h = legsH * (fit.lengthStyle === 'long' ? 1.12 : fit.lengthStyle === 'cropped' ? 0.68 : 0.98) * scale;
        return {
          width: w,
          height: h,
          left: cx - w / 2,
          top: lm.waistY * stageHeight - stageHeight * 0.082 + fit.offsetY * stageHeight,
        };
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
      return {
        width: w,
        height: h,
        left: cx - w / 2,
        top: lm.waistY * stageHeight - stageHeight * 0.086 + fit.offsetY * stageHeight,
      };
    }
    if (g.category === 'footwear') {
      const w = sw * 0.96 * scale;
      return {
        width: w,
        height: w * 0.72,
        left: cx - w / 2,
        top: lm.ankleY * stageHeight - w * 0.36 + fit.offsetY * stageHeight,
      };
    }
    const w = sw * 0.74 * scale;
    return {
      width: w,
      height: w * 1.1,
      left: cx - w / 2 + sw * 0.78,
      top: lm.waistY * stageHeight - w * 0.12 + fit.offsetY * stageHeight,
    };
  };

  const layerOrder = resolveOutfitLayerOrder(equipped, fitOverrides);
  const footCenterY = Math.min(stageHeight - 10, lm.ankleY * stageHeight + stageHeight * 0.045);

  return (
    <View
      style={[
        fullBleed ? styles.fullBleedWrap : styles.wrap,
        {
          height: stageHeight + topInset,
          backgroundColor: fullBleed ? theme.studioMid : 'transparent',
        },
      ]}
    >
      {/* 3D Architectural Infinity-Cove Studio Backdrop (Wall -> Horizon Floor + Spotlight) */}
      {fullBleed && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <LinearGradient
            colors={[theme.studioTop, theme.studioMid, theme.studioFloor]}
            locations={[0, 0.72, 1]}
            style={StyleSheet.absoluteFill}
          />
          <Svg width="100%" height="100%" viewBox="0 0 400 560" preserveAspectRatio="xMidYMid slice">
            <Defs>
              {/* Soft Overhead Studio Spotlight Cone */}
              <RadialGradient id="studioSpot" cx="50%" cy="38%" rx="54%" ry="52%">
                <Stop
                  offset="0%"
                  stopColor={isDark ? '#F3EFE6' : '#FFFFFF'}
                  stopOpacity={isDark ? '0.16' : '0.72'}
                />
                <Stop
                  offset="55%"
                  stopColor={isDark ? '#CFCAC0' : '#F6F4F0'}
                  stopOpacity={isDark ? '0.05' : '0.24'}
                />
                <Stop offset="100%" stopColor={theme.studioMid} stopOpacity="0" />
              </RadialGradient>
              {/* Subtle Floor Horizon Reflection */}
              <RadialGradient id="floorGlow" cx="50%" cy="88%" rx="62%" ry="18%">
                <Stop
                  offset="0%"
                  stopColor={isDark ? '#FFFFFF' : '#FFFFFF'}
                  stopOpacity={isDark ? '0.08' : '0.45'}
                />
                <Stop offset="100%" stopColor={theme.studioFloor} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="400" height="560" fill="url(#studioSpot)" />
            <Rect x="0" y="380" width="400" height="180" fill="url(#floorGlow)" />
          </Svg>
        </View>
      )}

      {/* Subtle Realistic / Live Status Chip (top-left below header) */}
      {fullBleed && showAiRender && aiRenderUrl ? (
        <View style={[styles.badgeWrap, { top: topInset + 8, borderColor: theme.glassBorder }]} pointerEvents="none">
          <BlurView intensity={45} tint={theme.blurTint} style={[styles.badgeBlur, { backgroundColor: theme.glass }]}>
            <View style={[styles.badgeDot, { backgroundColor: theme.valid }]} />
            <Text style={[styles.badgeText, { color: theme.ink }]}>
              {isCachedRender ? 'Realistic · Saved' : 'AI Studio Render'}
            </Text>
          </BlurView>
        </View>
      ) : null}

      {/* Right-Edge Vertical Worn-Piece Dock (Concept B1 / Concept A signature) */}
      {onPressFlank && activePieces.length > 0 && (
        <View style={[styles.rightDock, { top: topInset + Math.round(stageHeight * 0.2) }]}>
          {activePieces.slice(0, 4).map((g) => (
            <Animated.View
              key={`dock-${g.id}`}
              entering={ZoomIn.springify().damping(20).stiffness(280)}
              exiting={ZoomOut.duration(140)}
              style={[
                styles.dockItem,
                {
                  borderColor: theme.glassBorder,
                  backgroundColor: theme.glass,
                },
              ]}
            >
              <Pressable
                onPress={() => onPressFlank(g)}
                accessibilityLabel={`Tune fit for ${g.title}`}
                style={styles.dockPress}
              >
                <BlurView intensity={52} tint={theme.blurTint} style={styles.dockBlur}>
                  <Image source={{ uri: g.cutoutUrl }} style={styles.dockImg} resizeMode="contain" />
                  <View style={[styles.tuneDot, { backgroundColor: isDark ? 'rgba(243,239,230,0.88)' : 'rgba(20,20,19,0.78)' }]}>
                    <Ionicons name="options-outline" size={8} color={isDark ? '#121211' : '#FFFFFF'} />
                  </View>
                </BlurView>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}

      {/* Grounded 3D Studio Model Canvas */}
      <View style={[styles.canvas, { width: stageW, height: stageHeight, marginTop: topInset }]}>
        {/* Grounded 3D Elliptical Contact Shadow beneath Avatar's Feet */}
        {fullBleed && !showAiRender && (
          <View
            style={[
              styles.floorShadowWrap,
              {
                top: footCenterY - 14,
                left: lm.centerX * stageW - sw * 0.72,
                width: sw * 1.44,
                height: 28,
              },
            ]}
            pointerEvents="none"
          >
            <Svg width="100%" height="100%" viewBox="0 0 160 36">
              <Defs>
                <RadialGradient id="contactShadow" cx="50%" cy="50%" rx="50%" ry="50%">
                  <Stop offset="0%" stopColor="#000000" stopOpacity={isDark ? '0.62' : '0.26'} />
                  <Stop offset="55%" stopColor="#000000" stopOpacity={isDark ? '0.28' : '0.11'} />
                  <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Ellipse cx="80" cy="18" rx="76" ry="15" fill="url(#contactShadow)" />
            </Svg>
          </View>
        )}

        <Image source={{ uri: model.photoUrl }} style={StyleSheet.absoluteFill} resizeMode="contain" />

        {/* Subtle Edge-Feather Blend on Studio Photos so They Melt Into 3D Studio Space */}
        {fullBleed && !showAiRender && !isDark && (
          <>
            <LinearGradient
              colors={[theme.studioMid, 'rgba(243,240,234,0)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.edgeFeatherLeft}
              pointerEvents="none"
            />
            <LinearGradient
              colors={['rgba(243,240,234,0)', theme.studioMid]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.edgeFeatherRight}
              pointerEvents="none"
            />
          </>
        )}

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
          <Animated.View
            entering={FadeIn.duration(280)}
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.studioMid }]}
          >
            <Image source={{ uri: aiRenderUrl }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          </Animated.View>
        ) : null}
      </View>

      {bottomSlot ? <View style={styles.bottomOverlay}>{bottomSlot}</View> : null}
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
  fullBleedWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'relative',
    overflow: 'hidden',
  },
  canvas: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floorShadowWrap: {
    position: 'absolute',
    zIndex: 0,
  },
  edgeFeatherLeft: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 26,
  },
  edgeFeatherRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 26,
  },
  garmentLayer: {
    position: 'absolute',
  },
  badgeWrap: {
    position: 'absolute',
    left: 16,
    zIndex: 14,
    borderRadius: RADII.pill,
    overflow: 'hidden',
    borderWidth: 1,
  },
  badgeBlur: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  rightDock: {
    position: 'absolute',
    right: 14,
    gap: 9,
    zIndex: 14,
  },
  dockItem: {
    width: 48,
    height: 48,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.09,
    shadowRadius: 12,
    elevation: 4,
  },
  dockPress: {
    flex: 1,
  },
  dockBlur: {
    flex: 1,
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockImg: {
    width: '100%',
    height: '100%',
  },
  tuneDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 10,
    zIndex: 16,
  },
});
