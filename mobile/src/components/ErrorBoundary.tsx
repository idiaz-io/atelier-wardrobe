import React from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII } from '../constants/theme';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Something unexpected happened.',
    };
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.safe}>
          <View style={styles.card}>
            <Text style={styles.eyebrow}>ATELIER STUDIO</Text>
            <Text style={styles.title}>Let&apos;s refresh the stage</Text>
            <Text style={styles.body} numberOfLines={4}>
              {this.state.message}
            </Text>
            <Pressable style={styles.btn} onPress={this.handleReload}>
              <Text style={styles.btnText}>Reload Studio</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.stage,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.hairline,
    padding: 24,
    gap: 10,
    alignItems: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.inkMuted,
  },
  title: {
    fontSize: 22,
    fontWeight: '500',
    color: COLORS.ink,
    textAlign: 'center',
  },
  body: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  btn: {
    marginTop: 8,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.ink,
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
});
