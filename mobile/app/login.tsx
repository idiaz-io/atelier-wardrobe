import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAtelier } from '../src/context/AtelierContext';
import { RADII } from '../src/constants/theme';

const LIGHT_COVER = require('../assets/signin-cover-light.jpg');
const DARK_COVER = require('../assets/signin-cover-dark.jpg');

export default function LoginGateScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: winHeight } = useWindowDimensions();
  const {
    ready,
    user,
    onboarded,
    theme,
    isDark,
    toggleTheme,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    continueAsGuest,
  } = useAtelier();

  const [googleBusy, setGoogleBusy] = useState(false);
  const [coverError, setCoverError] = useState('');

  // Slide-up Email / Password Sheet
  const [showEmailSheet, setShowEmailSheet] = useState(false);
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState('');

  if (ready && user) {
    return <Redirect href={onboarded ? '/(tabs)' : '/onboarding'} />;
  }

  const goAfterAuth = () => {
    router.replace(onboarded ? '/(tabs)' : '/onboarding');
  };

  const handleGoogle = async () => {
    setCoverError('');
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
      goAfterAuth();
    } catch (err) {
      setCoverError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleContinueAsGuest = async () => {
    setCoverError('');
    await continueAsGuest();
    router.replace('/(tabs)');
  };

  const handleEmailSubmit = async () => {
    setEmailError('');
    setEmailBusy(true);
    try {
      if (emailMode === 'signup') {
        await signUpWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
      setShowEmailSheet(false);
      goAfterAuth();
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setEmailBusy(false);
    }
  };

  const serifFont = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' });
  const bgSolid = isDark ? '#0E0F0F' : '#F6F4F0';
  const heroHeight = Math.round(winHeight * 0.62);

  return (
    <View style={[styles.root, { backgroundColor: bgSolid }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Top ~62% Full-Bleed Editorial Studio Campaign Photo */}
      <View style={[styles.heroWrap, { height: heroHeight }]}>
        <Image
          source={isDark ? DARK_COVER : LIGHT_COVER}
          style={styles.heroImg}
          resizeMode="cover"
        />

        {/* Soft Top Gradient for Clean Wordmark */}
        <LinearGradient
          colors={
            isDark
              ? ['rgba(14,15,15,0.52)', 'rgba(14,15,15,0)']
              : ['rgba(246,244,240,0.44)', 'rgba(246,244,240,0)']
          }
          style={styles.topFade}
          pointerEvents="none"
        />

        {/* Seamless Bottom Gradient Dissolve into Solid Editorial Canvas */}
        <LinearGradient
          colors={
            isDark
              ? ['rgba(14,15,15,0)', 'rgba(14,15,15,0.42)', 'rgba(14,15,15,0.88)', '#0E0F0F']
              : ['rgba(246,244,240,0)', 'rgba(246,244,240,0.46)', 'rgba(246,244,240,0.9)', '#F6F4F0']
          }
          locations={[0, 0.45, 0.78, 1]}
          style={styles.bottomDissolve}
          pointerEvents="none"
        />

        {/* Minimal Tracked Top Wordmark */}
        <View style={[styles.topBar, { top: insets.top + 10 }]} pointerEvents="box-none">
          <View style={styles.topSide} />
          <Text
            style={[
              styles.wordmark,
              { color: isDark ? '#F5F3EE' : '#181716' },
            ]}
          >
            ATELIER
          </Text>
          <View style={[styles.topSide, { alignItems: 'flex-end' }]}>
            <Pressable
              style={[
                styles.themeBtn,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.72)',
                  borderColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.92)',
                },
              ]}
              onPress={toggleTheme}
              accessibilityLabel={isDark ? 'Switch to Light Alabaster theme' : 'Switch to Dark Obsidian theme'}
            >
              <Ionicons
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={14}
                color={isDark ? '#F5F3EE' : '#141413'}
              />
            </Pressable>
          </View>
        </View>
      </View>

      {/* Lower ~38% Seamless Editorial Copy + Clean Sign-In Buttons */}
      <View
        style={[
          styles.lowerPanel,
          { paddingBottom: Math.max(insets.bottom + 14, 28) },
        ]}
      >
        <View style={styles.copyBlock}>
          <Text
            style={[
              styles.headline,
              { fontFamily: serifFont, color: isDark ? '#F6F4EF' : '#161514' },
            ]}
          >
            {'Dress before you\nget dressed.'}
          </Text>
          <Text style={[styles.subtitle, { color: theme.inkSecondary }]}>
            Your private 3D studio &amp; digital wardrobe.
          </Text>
        </View>

        <View style={styles.actionsBlock}>
          {coverError ? (
            <View style={[styles.errorPill, { backgroundColor: theme.warnBg }]}>
              <Text style={[styles.errorPillText, { color: theme.warn }]}>{coverError}</Text>
            </View>
          ) : null}

          <Pressable
            style={[
              styles.googleBtn,
              { backgroundColor: isDark ? '#F3EFE6' : '#141413' },
            ]}
            onPress={handleGoogle}
            disabled={googleBusy}
          >
            {googleBusy ? (
              <ActivityIndicator size="small" color={isDark ? '#141413' : '#FFFFFF'} />
            ) : (
              <Ionicons name="logo-google" size={16} color={isDark ? '#141413' : '#FFFFFF'} />
            )}
            <Text style={[styles.googleText, { color: isDark ? '#141413' : '#FFFFFF' }]}>
              Continue with Google
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.emailOutlineBtn,
              {
                backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.82)',
                borderColor: isDark ? 'rgba(255,255,255,0.18)' : 'rgba(20,20,19,0.14)',
              },
            ]}
            onPress={() => {
              setEmailError('');
              setShowEmailSheet(true);
            }}
          >
            <Text style={[styles.emailOutlineText, { color: isDark ? '#F5F3EE' : '#141413' }]}>
              Continue with Email
            </Text>
          </Pressable>

          <Pressable
            style={styles.skipBtn}
            onPress={handleContinueAsGuest}
          >
            <Text style={[styles.skipText, { color: theme.inkSecondary }]}>
              Enter Studio Now · Skip Sign-In
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Clean Slide-Up Email & Password Sheet */}
      <Modal
        visible={showEmailSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEmailSheet(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={styles.sheetBackdrop} onPress={() => setShowEmailSheet(false)}>
            <Pressable
              style={[styles.sheet, { backgroundColor: theme.surface }]}
              onPress={() => {}}
            >
              <View style={styles.sheetTop}>
                <View>
                  <Text style={[styles.sheetEyebrow, { color: theme.inkMuted }]}>ATELIER ACCOUNT</Text>
                  <Text style={[styles.sheetTitle, { color: theme.ink, fontFamily: serifFont }]}>
                    {emailMode === 'signin' ? 'Welcome back' : 'Create your closet'}
                  </Text>
                </View>
                <Pressable
                  style={[styles.sheetClose, { backgroundColor: theme.pillBg }]}
                  onPress={() => setShowEmailSheet(false)}
                >
                  <Ionicons name="close" size={18} color={theme.ink} />
                </Pressable>
              </View>

              {emailMode === 'signup' && (
                <TextInput
                  style={[
                    styles.input,
                    { backgroundColor: theme.surfaceMuted, borderColor: theme.hairline, color: theme.ink },
                  ]}
                  placeholder="Your name"
                  placeholderTextColor={theme.inkMuted}
                  value={displayName}
                  onChangeText={setDisplayName}
                />
              )}

              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: theme.surfaceMuted, borderColor: theme.hairline, color: theme.ink },
                ]}
                placeholder="Email address"
                placeholderTextColor={theme.inkMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />

              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: theme.surfaceMuted, borderColor: theme.hairline, color: theme.ink },
                ]}
                placeholder="Password (min. 6 characters)"
                placeholderTextColor={theme.inkMuted}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />

              {emailError ? (
                <Text style={[styles.sheetError, { color: theme.warn }]}>{emailError}</Text>
              ) : null}

              <Pressable
                style={[styles.sheetSubmit, { backgroundColor: theme.ctaBg }]}
                onPress={handleEmailSubmit}
                disabled={emailBusy}
              >
                {emailBusy ? (
                  <ActivityIndicator size="small" color={theme.ctaText} />
                ) : (
                  <Text style={[styles.sheetSubmitText, { color: theme.ctaText }]}>
                    {emailMode === 'signin' ? 'Sign In' : 'Create Account'}
                  </Text>
                )}
              </Pressable>

              <Pressable
                style={styles.switchModeBtn}
                onPress={() => {
                  setEmailMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                  setEmailError('');
                }}
              >
                <Text style={[styles.switchModeText, { color: theme.inkSecondary }]}>
                  {emailMode === 'signin'
                    ? "Don't have an account? Create one"
                    : 'Already have an account? Sign in'}
                </Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  heroWrap: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  heroImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 110,
  },
  bottomDissolve: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 150,
  },
  topBar: {
    position: 'absolute',
    left: 18,
    right: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 16,
  },
  topSide: {
    width: 40,
  },
  wordmark: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: 5.5,
  },
  themeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lowerPanel: {
    flex: 1,
    marginTop: -22,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
    zIndex: 12,
  },
  copyBlock: {
    alignItems: 'center',
    gap: 8,
  },
  headline: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '400',
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13.5,
    textAlign: 'center',
    letterSpacing: 0.1,
  },
  actionsBlock: {
    gap: 10,
    paddingTop: 12,
  },
  errorPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.md,
  },
  errorPillText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  googleBtn: {
    height: 50,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 4,
  },
  googleText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  emailOutlineBtn: {
    height: 50,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailOutlineText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  footerNote: {
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 4,
  },
  skipBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    marginTop: 2,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
    textDecorationLine: 'underline',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,12,11,0.46)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 38,
    gap: 12,
  },
  sheetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sheetEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  sheetTitle: {
    fontSize: 24,
    fontWeight: '400',
    marginTop: 2,
  },
  sheetClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 15,
    fontSize: 14,
  },
  sheetError: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  sheetSubmit: {
    height: 50,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  sheetSubmitText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  switchModeBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  switchModeText: {
    fontSize: 12.5,
    fontWeight: '500',
  },
});
