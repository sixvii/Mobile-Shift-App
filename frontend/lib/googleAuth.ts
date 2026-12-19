import * as AuthSession from 'expo-auth-session';
import { Platform } from 'react-native';

const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

export function getGoogleClientId(): string | null {
  if (Platform.OS === 'ios') return process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? null;
  if (Platform.OS === 'android') return process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? null;
  return process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? null;
}

export function useGoogleAuthRequest() {
  const clientId = getGoogleClientId();
  const redirectUri = AuthSession.makeRedirectUri({
    scheme: 'shiftly',
  });
  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    clientId
      ? {
          clientId,
          redirectUri,
          responseType: AuthSession.ResponseType.IdToken,
          usePKCE: false,
          scopes: ['openid', 'profile', 'email'],
          extraParams: {
            prompt: 'select_account',
          },
        }
      : {
          clientId: 'NOT_CONFIGURED',
          redirectUri,
          responseType: AuthSession.ResponseType.IdToken,
          usePKCE: false,
          scopes: ['openid', 'profile', 'email'],
        },
    discovery,
  );
  return { request, response, promptAsync, configured: Boolean(clientId) };
}
