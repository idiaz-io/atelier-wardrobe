import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAtelier } from '../src/context/AtelierContext';
import { BrandMark } from '../src/components/BrandMark';
import { COLORS } from '../src/constants/theme';

export default function IndexGate() {
  const { ready, onboarded } = useAtelier();

  if (!ready) {
    return (
      <View style={styles.center}>
        <BrandMark size={44} />
        <ActivityIndicator color={COLORS.ink} style={{ marginTop: 18 }} />
      </View>
    );
  }

  return <Redirect href={onboarded ? '/(tabs)' : '/onboarding'} />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.stage,
  },
});
