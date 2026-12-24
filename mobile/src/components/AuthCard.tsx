import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAtelier } from '../context/AtelierContext';
import { COLORS, RADII } from '../constants/theme';

interface AuthCardProps {
  onAuthenticated?: () => void;
  compact?: boolean;
}

export function AuthCard({ onAuthenticated, compact = false }: AuthCardProps) {
  const { user, signInWithGoogle, signInWithEmail, signUpWithEmail, signOut } = useAtelier();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (user) {
    return (
      <View style={[styles.card, compact && styles.cardCompact]}>
        <View style={styles.signedRow}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitial}>
              {(user.displayName || user.email || 'A').slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName} numberOfLines={1}>
              {user.displayName || 'ATELIER Member'}
            </Text>
            <Text style={styles.userMeta} numberOfLines={1}>
              {user.email || `@${user.handle || 'member'}`} · Cloud Closet Synced
            </Text>
          </View>
          <Pressable style={styles.signOutBtn} onPress={signOut}>
            <Text style={styles.signOutText}>Sign Out</Text>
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
    <View style={[styles.card, compact && styles.cardCompact]}>
      <Text style={styles.eyebrow}>PERSONAL CLOUD CLOSET</Text>
      <Text style={styles.title}>
        {mode === 'signin' ? 'Sign in to sync your wardrobe' : 'Create your ATELIER account'}
      </Text>

      <Pressable style={styles.googleBtn} onPress={handleGoogle} disabled={busy}>
        {busy ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Ionicons name="logo-google" size={15} color="#FFFFFF" />
        )}
        <Text style={styles.googleBtnText}>Continue with Google</Text>
      </Pressable>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>or with email</Text>
        <View style={styles.dividerLine} />
      </View>

      {mode === 'signup' && (
        <TextInput
          style={styles.input}
          placeholder="Your name"
          placeholderTextColor={COLORS.inkMuted}
          value={displayName}
          onChangeText={setDisplayName}
        />
      )}

      <TextInput
        style={styles.input}
        placeholder="Email address"
        placeholderTextColor={COLORS.inkMuted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />

      <TextInput
        style={styles.input}
        placeholder="Password (min. 6 characters)"
        placeholderTextColor={COLORS.inkMuted}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Pressable style={styles.emailBtn} onPress={handleEmailSubmit} disabled={busy}>
        <Text style={styles.emailBtnText}>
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
        <Text style={styles.switchText}>
          {mode === 'signin' ? "Don't have an account? Create one" : 'Already have an account? Sign in'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.94)',
    padding: 16,
    gap: 10,
  },
  cardCompact: {
    padding: 13,
    gap: 8,
  },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.inkMuted,
  },
  title: {
    fontSize: 17,
    fontWeight: '500',
    color: COLORS.ink,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.ink,
  },
  googleBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.hairline,
  },
  dividerText: {
    fontSize: 11,
    color: COLORS.inkMuted,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.hairline,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: COLORS.ink,
  },
  emailBtn: {
    height: 42,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(18,18,17,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailBtnText: {
    color: COLORS.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  switchBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  switchText: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    textDecorationLine: 'underline',
  },
  errorText: {
    fontSize: 12,
    color: COLORS.warn,
  },
  signedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  userName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.ink,
  },
  userMeta: {
    fontSize: 11.5,
    color: COLORS.valid,
    marginTop: 1,
  },
  signOutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(18,18,17,0.07)',
  },
  signOutText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
});
