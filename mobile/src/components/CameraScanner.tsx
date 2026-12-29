import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Haptics from 'expo-haptics';
import Svg, { Line, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADII } from '../constants/theme';

export interface CapturedPhotoMeta {
  width?: number;
  height?: number;
}

interface CameraScannerProps {
  mode: 'model' | 'garment';
  onModeChange?: (next: 'model' | 'garment') => void;
  busy?: boolean;
  busyLabel?: string;
  onCaptureDataUrl: (dataUrl: string, label: string, meta?: CapturedPhotoMeta) => void;
  onUseDemo?: () => void;
  demoLabel?: string;
  fullScreen?: boolean;
  isDark?: boolean;
}

export function CameraScanner({
  mode,
  onModeChange,
  busy = false,
  busyLabel,
  onCaptureDataUrl,
  onUseDemo,
  demoLabel,
  fullScreen = false,
  isDark = false,
}: CameraScannerProps) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<'front' | 'back'>(mode === 'model' ? 'front' : 'back');
  const [torch, setTorch] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [timerEnabled, setTimerEnabled] = useState(mode === 'model');
  const camRef = useRef<CameraView | null>(null);

  useEffect(() => {
    setFacing(mode === 'model' ? 'front' : 'back');
    setTimerEnabled(mode === 'model');
  }, [mode]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      setCountdown(null);
      takePhotoNow();
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const normalizeCapturedAsset = async (
    uri: string | undefined,
    fallbackBase64: string | undefined,
    fallbackMime: string,
    origWidth?: number,
    origHeight?: number
  ): Promise<{ dataUrl: string; width?: number; height?: number } | null> => {
    if (uri && Platform.OS !== 'web') {
      try {
        // Apply EXIF rotation by running manipulateAsync so portrait iPhone photos are upright
        const maxSide = Math.max(origWidth || 0, origHeight || 0);
        const actions: ImageManipulator.Action[] = [];
        if (maxSide > 1400 || !maxSide) {
          actions.push(
            (origHeight || 0) >= (origWidth || 0)
              ? { resize: { height: 1400 } }
              : { resize: { width: 1400 } }
          );
        }
        const manipulated = await ImageManipulator.manipulateAsync(uri, actions, {
          compress: 0.84,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        });
        if (manipulated.base64) {
          return {
            dataUrl: `data:image/jpeg;base64,${manipulated.base64}`,
            width: manipulated.width,
            height: manipulated.height,
          };
        }
      } catch {
        // fall through to original base64
      }
    }
    if (fallbackBase64) {
      return {
        dataUrl: `data:${fallbackMime};base64,${fallbackBase64}`,
        width: origWidth,
        height: origHeight,
      };
    }
    return null;
  };

  const takePhotoNow = async () => {
    if (!camRef.current || busy) return;
    try {
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      const pic = await camRef.current.takePictureAsync({
        base64: true,
        quality: 0.8,
      });
      const out = await normalizeCapturedAsset(pic?.uri, pic?.base64, 'image/jpeg', pic?.width, pic?.height);
      if (out) {
        onCaptureDataUrl(out.dataUrl, mode === 'model' ? 'My Photo' : 'Scanned Piece', {
          width: out.width,
          height: out.height,
        });
      }
    } catch {
      // ignore cancelled capture
    }
  };

  const handleShutter = async () => {
    if (busy) return;
    if (canLiveCamera) {
      if (timerEnabled && mode === 'model') {
        setCountdown(3);
      } else {
        takePhotoNow();
      }
      return;
    }
    if (Platform.OS !== 'web' && !permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        await handlePickGallery();
      }
      return;
    }
    await handlePickGallery();
  };

  const handlePickGallery = async () => {
    if (busy) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      base64: true,
      quality: 0.82,
      allowsEditing: false,
    });
    const asset = !result.canceled ? result.assets[0] : null;
    if (asset) {
      const mime = asset.mimeType || 'image/jpeg';
      const out = await normalizeCapturedAsset(asset.uri, asset.base64 || undefined, mime, asset.width, asset.height);
      if (out) {
        onCaptureDataUrl(out.dataUrl, mode === 'model' ? 'My Photo' : 'Library Garment', {
          width: out.width,
          height: out.height,
        });
      }
    }
  };

  const canLiveCamera = Platform.OS !== 'web' && permission?.granted;
  // On Simulator or when permission not granted in Light Mode, use a soft airy studio canvas like Concept B3
  const lightFallback = !canLiveCamera && !isDark;
  const bracketStroke = lightFallback ? 'rgba(20,20,19,0.34)' : 'rgba(255,255,255,0.78)';
  const guideStroke = lightFallback ? 'rgba(20,20,19,0.22)' : 'rgba(255,255,255,0.36)';

  const topHudOffset = fullScreen ? insets.top + 10 : 14;
  const bottomDeckPad = fullScreen ? (Platform.OS === 'ios' ? 104 : 92) : 16;

  return (
    <View style={fullScreen ? styles.fullRoot : styles.container}>
      <View style={fullScreen ? styles.fullViewfinder : styles.cardViewfinder}>
        {canLiveCamera ? (
          <CameraView
            ref={camRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            enableTorch={torch && facing === 'back'}
          />
        ) : lightFallback ? (
          <LinearGradient
            colors={['#EFECE6', '#E7E3DA', '#DDD8CE']}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <LinearGradient
            colors={['#1E201F', '#141515', '#0D0E0E']}
            start={{ x: 0.2, y: 0 }}
            end={{ x: 0.8, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}

        {/* Precision Framing Brackets + Body Guide */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 360 640" preserveAspectRatio="xMidYMid slice">
            <Path
              d="M32 162 L32 134 Q32 124 42 124 L70 124"
              stroke={bracketStroke}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M290 124 L318 124 Q328 124 328 134 L328 162"
              stroke={bracketStroke}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M32 426 L32 454 Q32 464 42 464 L70 464"
              stroke={bracketStroke}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M290 464 L318 464 Q328 464 328 454 L328 426"
              stroke={bracketStroke}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />

            {mode === 'model' ? (
              <>
                <Path
                  d="M180 144 C162 144 150 158 150 176 C150 192 161 204 168 209 L134 228 C121 236 116 250 116 268 L116 336 L132 336 L132 448 L170 448 L175 346 L185 346 L190 448 L228 448 L228 336 L244 336 L244 268 C244 250 239 236 226 228 L192 209 C199 204 210 192 210 176 C210 158 198 144 180 144 Z"
                  stroke={guideStroke}
                  strokeWidth={1.8}
                  strokeDasharray="6 6"
                  fill="none"
                />
                <Line x1={88} y1={144} x2={116} y2={144} stroke={guideStroke} strokeWidth={1.2} />
                <Line x1={244} y1={144} x2={272} y2={144} stroke={guideStroke} strokeWidth={1.2} />
                <Line x1={88} y1={448} x2={116} y2={448} stroke={guideStroke} strokeWidth={1.2} />
                <Line x1={244} y1={448} x2={272} y2={448} stroke={guideStroke} strokeWidth={1.2} />
              </>
            ) : (
              <>
                <Line x1={180} y1={278} x2={180} y2={310} stroke={guideStroke} strokeWidth={1.4} />
                <Line x1={164} y1={294} x2={196} y2={294} stroke={guideStroke} strokeWidth={1.4} />
              </>
            )}
          </Svg>
        </View>

        {/* Floating Top Glass HUD (Concept B3 / Concept A Full-Screen Camera) */}
        <View style={[styles.topHud, { top: topHudOffset }]}>
          {onModeChange ? (
            <View
              style={[
                styles.modePillWrap,
                { borderColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.9)' },
              ]}
            >
              <BlurView
                intensity={55}
                tint={isDark ? 'dark' : 'light'}
                style={[
                  styles.modePillBlur,
                  { backgroundColor: isDark ? 'rgba(24,25,26,0.72)' : 'rgba(255,255,255,0.78)' },
                ]}
              >
                <Pressable
                  style={[
                    styles.hudModeBtn,
                    mode === 'garment' && { backgroundColor: isDark ? '#F3EFE6' : '#141413' },
                  ]}
                  onPress={() => onModeChange('garment')}
                >
                  <Text
                    style={[
                      styles.hudModeText,
                      {
                        color:
                          mode === 'garment'
                            ? isDark
                              ? '#121211'
                              : '#FFFFFF'
                            : isDark
                              ? 'rgba(255,255,255,0.78)'
                              : '#4A4945',
                      },
                    ]}
                  >
                    Garment
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.hudModeBtn,
                    mode === 'model' && { backgroundColor: isDark ? '#F3EFE6' : '#141413' },
                  ]}
                  onPress={() => onModeChange('model')}
                >
                  <Text
                    style={[
                      styles.hudModeText,
                      {
                        color:
                          mode === 'model'
                            ? isDark
                              ? '#121211'
                              : '#FFFFFF'
                            : isDark
                              ? 'rgba(255,255,255,0.78)'
                              : '#4A4945',
                      },
                    ]}
                  >
                    My Model
                  </Text>
                </Pressable>
              </BlurView>
            </View>
          ) : (
            <View style={styles.guidePillWrap}>
              <BlurView intensity={40} tint="dark" style={styles.guidePill}>
                <View style={styles.guideDot} />
                <Text style={styles.guideText} numberOfLines={1}>
                  {mode === 'model' ? 'Head-to-toe · plain wall' : '1 piece or full outfit'}
                </Text>
              </BlurView>
            </View>
          )}

          {/* Top-Right Circular Glass Camera Controls */}
          <View style={styles.camControlGroup}>
            {mode === 'model' && canLiveCamera && (
              <Pressable
                style={[
                  styles.camIconBtn,
                  {
                    backgroundColor: isDark ? 'rgba(24,25,26,0.68)' : 'rgba(255,255,255,0.78)',
                    borderColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.92)',
                  },
                ]}
                onPress={() => setTimerEnabled((t) => !t)}
              >
                <Text style={[styles.timerLabel, { color: isDark ? '#FFFFFF' : '#141413' }]}>
                  {timerEnabled ? '3s' : 'OFF'}
                </Text>
              </Pressable>
            )}
            <Pressable
              style={[
                styles.camIconBtn,
                {
                  backgroundColor: isDark ? 'rgba(24,25,26,0.68)' : 'rgba(255,255,255,0.78)',
                  borderColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.92)',
                },
              ]}
              onPress={() => setTorch((t) => !t)}
              accessibilityLabel="Toggle flash"
            >
              <Ionicons
                name={torch ? 'flash' : 'flash-off-outline'}
                size={16}
                color={isDark ? '#FFFFFF' : '#141413'}
              />
            </Pressable>
            <Pressable
              style={[
                styles.camIconBtn,
                {
                  backgroundColor: isDark ? 'rgba(24,25,26,0.68)' : 'rgba(255,255,255,0.78)',
                  borderColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.92)',
                },
              ]}
              onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
              accessibilityLabel="Flip camera"
            >
              <Ionicons name="camera-reverse-outline" size={17} color={isDark ? '#FFFFFF' : '#141413'} />
            </Pressable>
          </View>
        </View>

        {/* Center Studio Guidance when Live Camera Isn't Available (Simulator / Pre-Permission) */}
        {!canLiveCamera && !busy && (
          <View style={[styles.fallbackCenter, { paddingBottom: fullScreen ? 64 : 20 }]}>
            <View
              style={[
                styles.fallbackIconCircle,
                {
                  backgroundColor: lightFallback ? 'rgba(255,255,255,0.76)' : 'rgba(255,255,255,0.1)',
                  borderColor: lightFallback ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.18)',
                },
              ]}
            >
              <Ionicons
                name={mode === 'model' ? 'body-outline' : 'shirt-outline'}
                size={28}
                color={lightFallback ? '#141413' : '#FFFFFF'}
              />
            </View>
            <Text style={[styles.fallbackTitle, { color: lightFallback ? '#141413' : '#FFFFFF' }]}>
              {mode === 'model' ? 'Create 3D Studio Avatar' : 'Scan Garment or Full Outfit'}
            </Text>
            <Text
              style={[
                styles.fallbackSub,
                { color: lightFallback ? '#585651' : 'rgba(255,255,255,0.72)' },
              ]}
            >
              {mode === 'model'
                ? 'Stand head-to-toe — AI cuts you out into a 3D-lit studio avatar.'
                : 'Point at 1 garment or a full outfit — AI detects & cuts out every piece.'}
            </Text>
            {Platform.OS !== 'web' && !permission?.granted && (
              <Pressable
                style={[
                  styles.enableCamBtn,
                  { backgroundColor: lightFallback ? '#141413' : '#FFFFFF' },
                ]}
                onPress={requestPermission}
              >
                <Ionicons name="camera-outline" size={15} color={lightFallback ? '#FFFFFF' : '#121211'} />
                <Text style={[styles.enableCamText, { color: lightFallback ? '#FFFFFF' : '#121211' }]}>
                  Enable Live Camera
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Floating Full-Screen Bottom Capture Controls (Concept B3 / Concept A) */}
        <LinearGradient
          colors={
            lightFallback
              ? ['rgba(221,216,206,0)', 'rgba(221,216,206,0.58)', 'rgba(221,216,206,0.88)']
              : ['rgba(14,15,15,0)', 'rgba(14,15,15,0.52)', 'rgba(14,15,15,0.84)']
          }
          style={[styles.captureDeck, { paddingBottom: bottomDeckPad }]}
        >
          <Pressable style={styles.deckSideBtn} onPress={handlePickGallery} disabled={busy}>
            <View
              style={[
                styles.deckIconSquare,
                {
                  backgroundColor: lightFallback ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.18)',
                  borderColor: lightFallback ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.3)',
                },
              ]}
            >
              <Ionicons name="images-outline" size={20} color={lightFallback ? '#141413' : '#FFFFFF'} />
            </View>
            <Text style={[styles.deckSideLabel, { color: lightFallback ? '#141413' : 'rgba(255,255,255,0.92)' }]}>
              Library
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.shutterOuter,
              {
                borderColor: lightFallback ? '#141413' : '#FFFFFF',
                backgroundColor: lightFallback ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.16)',
              },
            ]}
            onPress={handleShutter}
            disabled={busy}
            accessibilityLabel={canLiveCamera ? 'Capture photo' : 'Choose photo'}
          >
            <View
              style={[
                styles.shutterInner,
                { backgroundColor: lightFallback ? '#FFFFFF' : '#FFFFFF' },
              ]}
            >
              {!canLiveCamera && <Ionicons name="camera" size={24} color="#141413" />}
            </View>
          </Pressable>

          {onUseDemo ? (
            <Pressable style={styles.deckSideBtn} onPress={onUseDemo} disabled={busy}>
              <View
                style={[
                  styles.deckIconSquare,
                  {
                    backgroundColor: lightFallback ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.18)',
                    borderColor: lightFallback ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.3)',
                  },
                ]}
              >
                <Ionicons name="sparkles-outline" size={20} color={lightFallback ? '#141413' : '#FFFFFF'} />
              </View>
              <Text
                style={[styles.deckSideLabel, { color: lightFallback ? '#141413' : 'rgba(255,255,255,0.92)' }]}
                numberOfLines={1}
              >
                {demoLabel || 'Demo'}
              </Text>
            </Pressable>
          ) : (
            <View style={{ width: 68 }} />
          )}
        </LinearGradient>

        {countdown !== null && (
          <View style={styles.countdownOverlay}>
            <Text style={styles.countdownNum}>{countdown}</Text>
          </View>
        )}

        {busy && (
          <View style={styles.busyOverlay}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.busyText}>
              {busyLabel || (mode === 'model' ? 'Building your 3D studio avatar…' : 'Detecting & cutting out…')}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fullRoot: {
    flex: 1,
    width: '100%',
  },
  fullViewfinder: {
    flex: 1,
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  container: {
    width: '100%',
  },
  cardViewfinder: {
    width: '100%',
    aspectRatio: 3 / 4,
    maxHeight: 460,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: '#141514',
    position: 'relative',
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: 'rgba(18,18,17,0.12)',
  },
  topHud: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 14,
  },
  modePillWrap: {
    borderRadius: RADII.pill,
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
  },
  modePillBlur: {
    flexDirection: 'row',
    padding: 3.5,
    gap: 3,
  },
  hudModeBtn: {
    paddingHorizontal: 15,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  hudModeText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  guidePillWrap: {
    borderRadius: RADII.pill,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  guidePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    backgroundColor: 'rgba(18,18,17,0.46)',
  },
  guideDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4ADE80',
  },
  guideText: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 11,
    fontWeight: '600',
  },
  camControlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  camIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
  },
  timerLabel: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  fallbackCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 10,
  },
  fallbackIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  fallbackTitle: {
    fontSize: 19,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  fallbackSub: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 268,
  },
  enableCamBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: RADII.pill,
  },
  enableCamText: {
    fontSize: 13,
    fontWeight: '700',
  },
  captureDeck: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 32,
    paddingHorizontal: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 12,
  },
  deckSideBtn: {
    width: 68,
    alignItems: 'center',
    gap: 5,
  },
  deckIconSquare: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckSideLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 3.2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(18,18,17,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  countdownNum: {
    color: '#FFFFFF',
    fontSize: 96,
    fontWeight: '200',
  },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(14,15,15,0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12,
    zIndex: 24,
  },
  busyText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
  },
});
