import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn, ZoomOut } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { LIGHT_THEME, RADII, type ThemePalette } from '../constants/theme';
import { resolveGarmentFit } from '../utils/outfitLogic';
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

interface FlatLayPlacement {
  width: number;
  height: number;
  left: number;
  top: number;
  zIndex: number;
  rotateDeg?: number;
}

export function ModelStage({
  model: _model,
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
  const stageW = Math.round((stageHeight * 3.1) / 4);
  const cx = stageW * 0.5;

  const activePieces: Garment[] = [
    equipped.outerwear,
    equipped.top || equipped.dress,
    equipped.bottom,
    equipped.footwear,
    equipped.headwear,
    equipped.accessory,
  ].filter((g): g is Garment => Boolean(g));

  const hasOuter = Boolean(equipped.outerwear);
  const hasTop = Boolean(equipped.top);
  const hasDress = Boolean(equipped.dress);
  const hasBottom = Boolean(equipped.bottom);
  const hasHeadwear = Boolean(equipped.headwear);
  const hasFootwear = Boolean(equipped.footwear);
  const hasBothUpper = hasOuter && hasTop;
  const hasAnyUpper = hasOuter || hasTop || hasDress;

  // Concept 1 — Editorial Flat-Lay Canvas (clothes styled cleanly together, zero human overlay!)
  // Automatically offsets Outerwear + Inner Top gently side-by-side when both are equipped so
  // closed jackets never obscure shirts underneath, while preserving baggy/wide-leg proportions.
  const getFlatLayStyle = (g: Garment): FlatLayPlacement => {
    const fit = resolveGarmentFit(g, equipped, fitOverrides);
    const s = fit.scale;
    const dx = fit.offsetX * stageW;
    const dy = fit.offsetY * stageHeight;
    const topShift = hasHeadwear ? stageHeight * 0.08 : 0;

    if (g.category === 'headwear') {
      const w = stageW * 0.27 * s;
      const h = stageHeight * 0.13 * s;
      return {
        width: w,
        height: h,
        left: cx - w / 2 + dx,
        top: stageHeight * 0.02 + dy,
        zIndex: 6,
      };
    }

    if (g.category === 'dress') {
      const wMult = fit.isBaggyOrWide ? 0.66 : fit.silhouette === 'fitted' ? 0.52 : 0.58;
      const hMult = fit.lengthStyle === 'cropped' ? 0.54 : fit.lengthStyle === 'long' ? 0.72 : 0.64;
      const w = stageW * wMult * s;
      const h = stageHeight * hMult * s;
      const leftOffset = hasOuter ? stageW * 0.12 : 0;
      return {
        width: w,
        height: h,
        left: cx - w / 2 + leftOffset + dx,
        top: stageHeight * 0.08 + topShift + dy,
        zIndex: 2,
        rotateDeg: hasOuter ? 1.5 : 0,
      };
    }

    if (g.category === 'outerwear') {
      const volMult =
        fit.silhouette === 'baggy' || fit.silhouette === 'oversized'
          ? 1.08
          : fit.silhouette === 'fitted'
            ? 0.92
            : 1.0;
      const baseW = hasBothUpper || hasDress ? 0.54 : 0.60;
      const baseH = fit.isLongCoat
        ? 0.54
        : fit.silhouette === 'cropped'
          ? 0.36
          : fit.isBlazer
            ? 0.44
            : 0.42;
      const w = stageW * baseW * volMult * s;
      const h = stageHeight * baseH * s;
      // Gently offset left when layered with an inner top/dress so both pieces stay visible
      const xOffset = hasBothUpper || hasDress ? -stageW * 0.13 : 0;
      const baseTop = hasBottom ? stageHeight * 0.05 : stageHeight * 0.16;
      return {
        width: w,
        height: h,
        left: cx - w / 2 + xOffset + dx,
        top: baseTop + topShift + dy,
        zIndex: 4,
        rotateDeg: hasBothUpper || hasDress ? -2.2 : 0,
      };
    }

    if (g.category === 'top') {
      const volMult =
        fit.silhouette === 'baggy' || fit.silhouette === 'oversized'
          ? 1.08
          : fit.silhouette === 'fitted'
            ? 0.92
            : 1.0;
      const baseW = hasBothUpper ? 0.46 : 0.56;
      const baseH = fit.silhouette === 'cropped' ? 0.31 : hasBothUpper ? 0.37 : 0.40;
      const w = stageW * baseW * volMult * s;
      const h = stageHeight * baseH * s;
      const xOffset = hasBothUpper ? stageW * 0.16 : 0;
      const baseTop = hasBottom
        ? stageHeight * (hasBothUpper ? 0.09 : 0.07)
        : stageHeight * 0.18;
      return {
        width: w,
        height: h,
        left: cx - w / 2 + xOffset + dx,
        top: baseTop + topShift + dy,
        zIndex: 3,
        rotateDeg: hasBothUpper ? 2.2 : 0,
      };
    }

    if (g.category === 'bottom') {
      const wMult = fit.isShorts
        ? fit.isBaggyOrWide
          ? 0.54
          : 0.46
        : fit.silhouette === 'baggy'
          ? 0.58
          : fit.silhouette === 'wide-leg' || fit.silhouette === 'oversized'
            ? 0.54
            : fit.silhouette === 'fitted'
              ? 0.42
              : 0.48;
      const hMult = fit.isShorts
        ? 0.28
        : fit.isSkirt
          ? fit.lengthStyle === 'long'
            ? 0.44
            : 0.34
          : 0.44;
      const w = stageW * wMult * s;
      const h = stageHeight * hMult * s;
      // Tuck smoothly beneath upper garment waist without overlapping faces/models
      const baseTop = hasAnyUpper
        ? stageHeight * (hasFootwear ? 0.40 : 0.44)
        : stageHeight * 0.18;
      return {
        width: w,
        height: h,
        left: cx - w / 2 + dx,
        top: baseTop + topShift * 0.45 + dy,
        zIndex: 2,
      };
    }

    if (g.category === 'footwear') {
      const w = stageW * 0.36 * s;
      const h = stageHeight * 0.15 * s;
      const baseTop =
        hasBottom || hasDress
          ? stageHeight * 0.81
          : hasAnyUpper
            ? stageHeight * 0.62
            : stageHeight * 0.40;
      return {
        width: w,
        height: h,
        left: cx - w / 2 + dx,
        top: Math.min(stageHeight - h - 6, baseTop + dy),
        zIndex: 5,
      };
    }

    // Accessory / Bag floated cleanly off to the lower-right editorial flank
    const w = stageW * 0.30 * s;
    const h = stageHeight * 0.22 * s;
    return {
      width: w,
      height: h,
      left: Math.min(stageW - w - 4, cx + stageW * 0.20 + dx),
      top: stageHeight * 0.52 + dy,
      zIndex: 6,
      rotateDeg: 3,
    };
  };

  // Render order bottom -> top so zIndex and stacking are crisp across iOS/Android
  const flatLayOrder: GarmentCategory[] = [
    'bottom',
    'dress',
    'top',
    'outerwear',
    'footwear',
    'headwear',
    'accessory',
  ];

  // Live color palette swatch dots from equipped garments (subtle editorial touch)
  const paletteDots = activePieces
    .map((g) => g.colorHex)
    .filter((hex): hex is string => Boolean(hex && /^#[0-9a-fA-F]{6}$/.test(hex)))
    .filter((hex, i, arr) => arr.indexOf(hex) === i)
    .slice(0, 4);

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
      {/* Seamless Warm Alabaster / Obsidian Studio Backdrop */}
      {fullBleed && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <LinearGradient
            colors={[theme.studioTop, theme.studioMid, theme.studioFloor]}
            locations={[0, 0.76, 1]}
            style={StyleSheet.absoluteFill}
          />
          <Svg width="100%" height="100%" viewBox="0 0 400 560" preserveAspectRatio="xMidYMid slice">
            <Defs>
              <RadialGradient id="studioSpot" cx="50%" cy="44%" rx="58%" ry="52%">
                <Stop
                  offset="0%"
                  stopColor={isDark ? '#F3EFE6' : '#FFFFFF'}
                  stopOpacity={isDark ? '0.13' : '0.78'}
                />
                <Stop
                  offset="58%"
                  stopColor={isDark ? '#CFCAC0' : '#F6F4F0'}
                  stopOpacity={isDark ? '0.04' : '0.28'}
                />
                <Stop offset="100%" stopColor={theme.studioMid} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="400" height="560" fill="url(#studioSpot)" />
          </Svg>
        </View>
      )}

      {/* Top-Left Status Chip (AI Render badge OR subtle Flat-Lay palette dots) */}
      {fullBleed && showAiRender && aiRenderUrl ? (
        <View style={[styles.badgeWrap, { top: topInset + 8, borderColor: theme.glassBorder }]} pointerEvents="none">
          <BlurView intensity={45} tint={theme.blurTint} style={[styles.badgeBlur, { backgroundColor: theme.glass }]}>
            <View style={[styles.badgeDot, { backgroundColor: theme.valid }]} />
            <Text style={[styles.badgeText, { color: theme.ink }]}>
              {isCachedRender ? 'Realistic · Saved' : 'AI Studio Render'}
            </Text>
          </BlurView>
        </View>
      ) : fullBleed && paletteDots.length > 0 ? (
        <View style={[styles.badgeWrap, { top: topInset + 8, borderColor: theme.glassBorder }]} pointerEvents="none">
          <BlurView intensity={45} tint={theme.blurTint} style={[styles.badgeBlur, { backgroundColor: theme.glass }]}>
            <View style={styles.swatchRow}>
              {paletteDots.map((hex) => (
                <View
                  key={hex}
                  style={[
                    styles.swatchDot,
                    { backgroundColor: hex, borderColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(20,20,19,0.14)' },
                  ]}
                />
              ))}
            </View>
            <Text style={[styles.badgeText, { color: theme.inkSecondary }]}>
              {activePieces.length} {activePieces.length === 1 ? 'piece' : 'pieces'}
            </Text>
          </BlurView>
        </View>
      ) : null}

      {/* Right-Edge Vertical Worn-Piece Dock */}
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
                  <View
                    style={[
                      styles.tuneDot,
                      { backgroundColor: isDark ? 'rgba(243,239,230,0.88)' : 'rgba(20,20,19,0.78)' },
                    ]}
                  >
                    <Ionicons name="options-outline" size={8} color={isDark ? '#121211' : '#FFFFFF'} />
                  </View>
                </BlurView>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      )}

      {/* Main Stage: Either Concept 1 Clothes-Only Flat-Lay OR Photorealistic AI Try-On Render */}
      <View style={[styles.canvas, { width: stageW, height: stageHeight, marginTop: topInset }]}>
        {!showAiRender ? (
          activePieces.length === 0 ? (
            <View style={styles.emptyFlatLay}>
              <View style={[styles.emptyIconCircle, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
                <Ionicons name="shirt-outline" size={26} color={theme.inkMuted} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.ink }]}>Style your look</Text>
              <Text style={[styles.emptySub, { color: theme.inkMuted }]}>
                Tap pieces below to build an outfit flat-lay
              </Text>
            </View>
          ) : (
            flatLayOrder.map((cat) => {
              const g = equipped[cat];
              if (!g?.cutoutUrl) return null;
              const pos = getFlatLayStyle(g);
              return (
                <Animated.View
                  key={`flat-${cat}-${g.id}`}
                  entering={FadeIn.duration(220)}
                  exiting={FadeOut.duration(150)}
                  pointerEvents="none"
                  style={[
                    styles.flatLayPieceWrap,
                    {
                      width: pos.width,
                      height: pos.height,
                      left: pos.left,
                      top: pos.top,
                      zIndex: pos.zIndex,
                      shadowOpacity: isDark ? 0.45 : 0.14,
                      transform: pos.rotateDeg ? [{ rotate: `${pos.rotateDeg}deg` }] : undefined,
                    },
                  ]}
                >
                  <Image source={{ uri: g.cutoutUrl }} style={styles.flatLayImg} resizeMode="contain" />
                </Animated.View>
              );
            })
          )
        ) : aiRenderUrl ? (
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
  flatLayPieceWrap: {
    position: 'absolute',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 16,
    elevation: 6,
  },
  flatLayImg: {
    width: '100%',
    height: '100%',
  },
  emptyFlatLay: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  emptySub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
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
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  swatchDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 0.75,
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
