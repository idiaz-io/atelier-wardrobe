import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Haptics from 'expo-haptics';
import Svg, { Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADII } from '../constants/theme';

export interface CapturedPhotoMeta {
  width?: number;
  height?: number;
}

interface CameraScannerProps {
  mode: 'model' | 'garment';
  busy?: boolean;
  busyLabel?: string;
  onCaptureDataUrl: (dataUrl: string, label: string, meta?: CapturedPhotoMeta) => void;
  onUseDemo?: () => void;
  demoLabel?: string;
}

export function CameraScanner({
  mode,
  busy = false,
  busyLabel,
  onCaptureDataUrl,
  onUseDemo,
  demoLabel,
}: CameraScannerProps) {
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
  ): Promise<string | null> => {
    if (uri && Platform.OS !== 'web') {
      try {
        const actions: ImageManipulator.Action[] = [];
        if (origWidth && origWidth > 1200) {
          actions.push({ resize: { width: 1200 } });
        } else if (!origWidth) {
          actions.push({ resize: { width: 1200 } });
        }
        const manipulated = await ImageManipulator.manipulateAsync(uri, actions, {
          compress: 0.82,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        });
        if (manipulated.base64) {
          return `data:image/jpeg;base64,${manipulated.base64}`;
        }
      } catch {
        // fall through to original base64
      }
    }
    if (fallbackBase64) {
      return `data:${fallbackMime};base64,${fallbackBase64}`;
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
      const dataUrl = await normalizeCapturedAsset(pic?.uri, pic?.base64, 'image/jpeg', pic?.width, pic?.height);
      if (dataUrl) {
        onCaptureDataUrl(dataUrl, mode === 'model' ? 'My Photo' : 'Scanned Piece', {
          width: pic?.width,
          height: pic?.height,
        });
      }
    } catch {
      // ignore cancelled capture
    }
  };

  const handleShutter = () => {
    if (timerEnabled && mode === 'model') {
      setCountdown(3);
    } else {
      takePhotoNow();
    }
  };

  const handlePickGallery = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      base64: true,
      quality: 0.82,
      allowsEditing: false,
    });
    const asset = !result.canceled ? result.assets[0] : null;
    if (asset) {
      const mime = asset.mimeType || 'image/jpeg';
      const dataUrl = await normalizeCapturedAsset(asset.uri, asset.base64 || undefined, mime, asset.width, asset.height);
      if (dataUrl) {
        onCaptureDataUrl(dataUrl, mode === 'model' ? 'My Photo' : 'Library Garment', {
          width: asset.width,
          height: asset.height,
        });
      }
    }
  };

  // Graceful fallback on web or when permission not yet granted
  const canLiveCamera = Platform.OS !== 'web' && permission?.granted;

  return (
    <View style={styles.container}>
      <View style={styles.viewfinder}>
        {canLiveCamera ? (
          <CameraView
            ref={camRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            enableTorch={torch && facing === 'back'}
          />
        ) : (
          <View style={styles.fallbackSurface}>
            <Ionicons
              name={mode === 'model' ? 'body-outline' : 'shirt-outline'}
              size={48}
              color={COLORS.inkMuted}
            />
            <Text style={styles.fallbackTitle}>
              {mode === 'model' ? 'Full-body camera ready' : 'Garment scanner ready'}
            </Text>
            <Text style={styles.fallbackSub}>
              {Platform.OS === 'web'
                ? 'Choose a photo from your device or run the live studio demo below.'
                : 'Allow camera access to snap directly inside ATELIER.'}
            </Text>
            {Platform.OS !== 'web' && !permission?.granted && (
              <Pressable style={styles.primaryPill} onPress={requestPermission}>
                <Text style={styles.primaryPillText}>Enable Camera</Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Framing Reticle Overlay */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice">
            {mode === 'model' ? (
              <Path
                d="M150 42 C132 42 122 58 122 76 C122 92 132 104 139 108 L108 126 C96 134 90 148 90 166 L90 232 L104 232 L104 358 L142 358 L146 250 L154 250 L158 358 L196 358 L196 232 L210 232 L210 166 C210 148 204 134 192 126 L161 108 C168 104 178 92 178 76 C178 58 168 42 150 42 Z"
                stroke={canLiveCamera ? 'rgba(255,255,255,0.75)' : 'rgba(18,18,17,0.14)'}
                strokeWidth={2}
                strokeDasharray="6 6"
                fill="none"
              />
            ) : (
              <Rect
                x={36}
                y={46}
                width={228}
                height={308}
                rx={20}
                stroke={canLiveCamera ? 'rgba(255,255,255,0.8)' : 'rgba(18,18,17,0.16)'}
                strokeWidth={2}
                strokeDasharray="8 6"
                fill="none"
              />
            )}
          </Svg>
        </View>

        {/* Top Camera Controls */}
        {canLiveCamera && (
          <View style={styles.topControls}>
            <Pressable style={styles.camIconBtn} onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}>
              <Ionicons name="camera-reverse-outline" size={18} color="#fff" />
            </Pressable>
            {mode === 'model' && (
              <Pressable style={styles.camIconBtn} onPress={() => setTimerEnabled((t) => !t)}>
                <Text style={styles.timerLabel}>{timerEnabled ? '3s' : 'OFF'}</Text>
              </Pressable>
            )}
            {facing === 'back' && (
              <Pressable style={styles.camIconBtn} onPress={() => setTorch((t) => !t)}>
                <Ionicons name={torch ? 'flash' : 'flash-off-outline'} size={17} color="#fff" />
              </Pressable>
            )}
          </View>
        )}

        {countdown !== null && (
          <View style={styles.countdownOverlay}>
            <Text style={styles.countdownNum}>{countdown}</Text>
          </View>
        )}

        {busy && (
          <View style={styles.busyOverlay}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.busyText}>
              {busyLabel || (mode === 'model' ? 'Checking full-body photo…' : 'Cutting out & pressing…')}
            </Text>
          </View>
        )}
      </View>

      {/* Action Bar */}
      <View style={styles.controlsRow}>
        <Pressable style={styles.secondaryPill} onPress={handlePickGallery} disabled={busy}>
          <Ionicons name="images-outline" size={16} color={COLORS.ink} />
          <Text style={styles.secondaryPillText}>Library</Text>
        </Pressable>

        {canLiveCamera ? (
          <Pressable style={styles.shutterOuter} onPress={handleShutter} disabled={busy}>
            <View style={styles.shutterInner} />
          </Pressable>
        ) : (
          <Pressable style={styles.primaryPill} onPress={handlePickGallery} disabled={busy}>
            <Ionicons name="camera-outline" size={16} color="#fff" />
            <Text style={styles.primaryPillText}>Choose Photo</Text>
          </Pressable>
        )}

        {onUseDemo ? (
          <Pressable style={styles.secondaryPill} onPress={onUseDemo} disabled={busy}>
            <Ionicons name="sparkles-outline" size={15} color={COLORS.ink} />
            <Text style={styles.secondaryPillText}>{demoLabel || 'Demo'}</Text>
          </Pressable>
        ) : (
          <View style={{ width: 78 }} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 14,
  },
  viewfinder: {
    width: '100%',
    aspectRatio: 3 / 4,
    maxHeight: 410,
    borderRadius: RADII.lg,
    overflow: 'hidden',
    backgroundColor: '#DFE2E0',
    position: 'relative',
    alignSelf: 'center',
  },
  fallbackSurface: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  fallbackTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
    marginTop: 4,
  },
  fallbackSub: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  topControls: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  camIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(18,18,17,0.48)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerLabel: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  countdownOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(18,18,17,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownNum: {
    color: '#fff',
    fontSize: 92,
    fontWeight: '300',
  },
  busyOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(18,18,17,0.52)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  busyText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '500',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 2,
  },
  shutterOuter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 3,
    borderColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  shutterInner: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.ink,
  },
  primaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  primaryPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  secondaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  secondaryPillText: {
    color: COLORS.ink,
    fontSize: 12.5,
    fontWeight: '500',
  },
});
