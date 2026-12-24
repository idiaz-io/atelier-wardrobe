import { Redirect } from 'expo-router';

// Fallback handler if iOS routes atelier://auth?code=... through Expo Router
// while ASWebAuthenticationSession completes the OAuth handoff.
export default function AuthCallbackRedirect() {
  return <Redirect href="/" />;
}
