import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAtelier } from '../src/context/AtelierContext';
import { BrandMark } from '../src/components/BrandMark';

export default function IndexGate() {
  const { ready, user, onboarded, theme } = useAtelier();

  if (!ready) {
    return (
      <View style={[styles.center, { backgroundColor: theme.stage }]}>
        <BrandMark size={44} />
        <ActivityIndicator color={theme.ink} style={{ marginTop: 18 }} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  return <Redirect href={onboarded ? '/(tabs)' : '/onboarding'} />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
