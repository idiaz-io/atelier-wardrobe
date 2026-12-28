import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAtelier } from '../context/AtelierContext';
import { RADII } from '../constants/theme';

interface AuthCardProps {
  onAuthenticated?: () => void;
  compact?: boolean;
}

export function AuthCard({ onAuthenticated, compact = false }: AuthCardProps) {
  const { user, signInWithGoogle, signInWithEmail, signUpWithEmail, signOut, theme } = useAtelier();
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) {
    return (
      <View
        style={[
          styles.card,
          compact && styles.cardCompact,
          { backgroundColor: theme.card, borderColor: theme.cardBorder },
        ]}
      >
        <View style={styles.signedRow}>
          <View style={[styles.avatarCircle, { backgroundColor: theme.ctaBg }]}>
            <Text style={[styles.avatarInitial, { color: theme.ctaText }]}>
              {(user.displayName || user.email || 'A').slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.userName, { color: theme.ink }]} numberOfLines={1}>
              {user.displayName || 'ATELIER Member'}
            </Text>
            <Text style={[styles.userMeta, { color: theme.inkSecondary }]} numberOfLines={1}>
              {user.email || `@${user.handle || 'member'}`} · Cloud Synced
            </Text>
          </View>
          <Pressable
            style={[styles.signOutBtn, { backgroundColor: theme.pillBg }]}
            onPress={signOut}
          >
            <Text style={[styles.signOutText, { color: theme.ink }]}>Sign Out</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithGoogle();
      onAuthenticated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async () => {
    setError('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        await signUpWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
      onAuthenticated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View
      style={[
        styles.card,
        compact && styles.cardCompact,
        { backgroundColor: theme.card, borderColor: theme.cardBorder },
      ]}
    >
      <Text style={[styles.title, { color: theme.ink }]}>Personal Cloud Closet</Text>
      <Text style={[styles.subtitle, { color: theme.inkSecondary }]}>
        Sync your 3D avatar, scanned garments &amp; saved looks
      </Text>

      <Pressable
        style={[styles.googleBtn, { backgroundColor: theme.ctaBg }]}
        onPress={handleGoogle}
        disabled={busy}
      >
        {busy ? (
          <ActivityIndicator size="small" color={theme.ctaText} />
        ) : (
          <Ionicons name="logo-google" size={15} color={theme.ctaText} />
        )}
        <Text style={[styles.googleBtnText, { color: theme.ctaText }]}>Continue with Google</Text>
      </Pressable>

      {!showEmailForm ? (
        <Pressable style={styles.emailToggleBtn} onPress={() => setShowEmailForm(true)}>
          <Text style={[styles.emailToggleText, { color: theme.inkSecondary }]}>
            or <Text style={[styles.emailToggleLink, { color: theme.ink }]}>Sign in with Email</Text>
          </Text>
        </Pressable>
      ) : (
        <View style={styles.emailWrap}>
          {mode === 'signup' && (
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.hairline,
                  color: theme.ink,
                },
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
              {
                backgroundColor: theme.surface,
                borderColor: theme.hairline,
                color: theme.ink,
              },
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
              {
                backgroundColor: theme.surface,
                borderColor: theme.hairline,
                color: theme.ink,
              },
            ]}
            placeholder="Password (min. 6 characters)"
            placeholderTextColor={theme.inkMuted}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          {error ? <Text style={[styles.errorText, { color: theme.warn }]}>{error}</Text> : null}

          <Pressable
            style={[styles.emailBtn, { backgroundColor: theme.pillBg }]}
            onPress={handleEmailSubmit}
            disabled={busy}
          >
            <Text style={[styles.emailBtnText, { color: theme.ink }]}>
              {busy ? 'Please wait…' : mode === 'signin' ? 'Sign In with Email' : 'Create Account'}
            </Text>
          </Pressable>

          <Pressable
            style={styles.switchBtn}
            onPress={() => {
              setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
              setError('');
            }}
          >
            <Text style={[styles.switchText, { color: theme.inkSecondary }]}>
              {mode === 'signin' ? "Don't have an account? Create one" : 'Already have an account? Sign in'}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 8,
    alignItems: 'center',
  },
  cardCompact: {
    padding: 14,
  },
  title: {
    fontSize: 16.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12.5,
    textAlign: 'center',
    marginBottom: 4,
  },
  googleBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: RADII.pill,
  },
  googleBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  emailToggleBtn: {
    paddingTop: 4,
    paddingBottom: 2,
  },
  emailToggleText: {
    fontSize: 12.5,
  },
  emailToggleLink: {
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  emailWrap: {
    width: '100%',
    gap: 8,
    marginTop: 6,
  },
  input: {
    height: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 13.5,
  },
  emailBtn: {
    height: 44,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  switchBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  switchText: {
    fontSize: 12,
  },
  errorText: {
    fontSize: 12,
    textAlign: 'center',
  },
  signedRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 16,
    fontWeight: '700',
  },
  userName: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  userMeta: {
    fontSize: 11.5,
    marginTop: 1,
  },
  signOutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  signOutText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
