import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAtelier } from '../context/AtelierContext';
import { COLORS, RADII } from '../constants/theme';
import { verifyGeminiApiKey } from '../services/gemini';

interface GeminiKeyBarProps {
  compact?: boolean;
}

export function GeminiKeyBar({ compact = false }: GeminiKeyBarProps) {
  const { geminiApiKey, setGeminiApiKey, setAiProvider, serverAiReady } = useAtelier();
  const [expanded, setExpanded] = useState(!geminiApiKey);
  const [draft, setDraft] = useState(geminiApiKey);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (geminiApiKey.trim()) {
      setDraft(geminiApiKey);
      setExpanded(false);
    }
  }, [geminiApiKey]);

  // When server-managed Nano Banana is configured on Cloud Run, users never need to enter an API key
  if (serverAiReady) {
    return null;
  }

  const hasKey = Boolean(geminiApiKey.trim());

  const handleSave = async () => {
    const cleaned = draft.trim();
    if (!cleaned) {
      setGeminiApiKey('');
      setFeedback({ ok: false, text: 'Key cleared.' });
      return;
    }
    setChecking(true);
    setFeedback(null);
    const res = await verifyGeminiApiKey(cleaned);
    setChecking(false);
    if (res.ok) {
      setGeminiApiKey(cleaned);
      setAiProvider('gemini');
      setFeedback({ ok: true, text: res.message });
      setExpanded(false);
    } else {
      setFeedback({ ok: false, text: res.message });
    }
  };

  if (hasKey && !expanded) {
    return (
      <View style={[styles.connectedRow, compact && styles.connectedRowCompact]}>
        <View style={styles.connectedLeft}>
          <Ionicons name="sparkles" size={14} color={COLORS.valid} />
          <Text style={styles.connectedText}>
            {feedback?.ok ? feedback.text : 'Nano Banana (Gemini) Active'}
          </Text>
        </View>
        <Pressable
          onPress={() => {
            setDraft(geminiApiKey);
            setExpanded(true);
          }}
        >
          <Text style={styles.editLink}>Change</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.headLeft}>
          <Ionicons name="sparkles-outline" size={15} color={COLORS.ink} />
          <Text style={styles.headTitle}>Nano Banana · Gemini API Key</Text>
        </View>
        {hasKey && (
          <Pressable onPress={() => setExpanded(false)}>
            <Ionicons name="close" size={16} color={COLORS.inkMuted} />
          </Pressable>
        )}
      </View>
      <Text style={styles.hint}>
        Powers studio garment cutouts, real full-body photo checks, and photorealistic try-on. Saved privately on this device.
      </Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Paste Gemini API key (AIza…)"
          placeholderTextColor={COLORS.inkMuted}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          value={draft}
          onChangeText={setDraft}
        />
        <Pressable style={styles.saveBtn} onPress={handleSave} disabled={checking}>
          {checking ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>Save</Text>
          )}
        </Pressable>
      </View>
      {feedback ? (
        <Text style={[styles.feedback, { color: feedback.ok ? COLORS.valid : COLORS.warn }]}>
          {feedback.text}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  connectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(31,106,71,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(31,106,71,0.22)',
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  connectedRowCompact: {
    paddingVertical: 6,
  },
  connectedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  connectedText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.valid,
  },
  editLink: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.inkSecondary,
    textDecorationLine: 'underline',
  },
  card: {
    backgroundColor: 'rgba(255,255,255,0.82)',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: 'rgba(18,18,17,0.10)',
    padding: 12,
    gap: 8,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.ink,
  },
  hint: {
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.inkSecondary,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.hairline,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 12.5,
    color: COLORS.ink,
  },
  saveBtn: {
    backgroundColor: COLORS.ink,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 62,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  feedback: {
    fontSize: 11.5,
    fontWeight: '500',
  },
});
