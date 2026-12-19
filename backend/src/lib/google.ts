import { createPublicKey, verify } from 'node:crypto';
import { config } from '../config.ts';

type GoogleIdentity = {
  sub: string;
  email: string;
  name: string;
};

let jwks: { keys: Array<{ kid: string; kty: string; alg?: string; n: string; e: string }> } | null = null;
let jwksExpiresAt = 0;

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity> {
  if (!config.googleClientIds.length) {
    throw new Error('Google sign-in is not configured.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Invalid Google identity token.');
  const header = decodeJson(parts[0]!);
  const payload = decodeJson(parts[1]!);

  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new Error('Invalid Google identity token.');
  }
  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
    throw new Error('Invalid Google identity issuer.');
  }
  if (typeof payload.aud !== 'string' || !config.googleClientIds.includes(payload.aud)) {
    throw new Error('Google identity token was issued for another application.');
  }
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
    throw new Error('Google identity token has expired.');
  }
  if (payload.email_verified !== true || typeof payload.email !== 'string') {
    throw new Error('Google account email is not verified.');
  }

  const keys = await getGoogleKeys();
  const key = keys.find((item) => item.kid === header.kid && item.kty === 'RSA');
  if (!key) throw new Error('Google signing key is unavailable.');

  const publicKey = createPublicKey({
    key: {
      kty: 'RSA',
      n: key.n,
      e: key.e,
    },
    format: 'jwk',
  });
  const signature = Buffer.from(parts[2]!, 'base64url');
  const signingInput = `${parts[0]!}.${parts[1]!}`;
  if (!verify('RSA-SHA256', Buffer.from(signingInput), publicKey, signature)) {
    throw new Error('Invalid Google identity signature.');
  }

  return {
    sub: String(payload.sub),
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : payload.email.split('@')[0]!,
  };
}

async function getGoogleKeys() {
  if (jwks && Date.now() < jwksExpiresAt) return jwks.keys;
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', {
    headers: { 'Cache-Control': 'no-cache' },
  });
  if (!response.ok) throw new Error('Could not load Google signing keys.');
  jwks = await response.json() as typeof jwks;
  jwksExpiresAt = Date.now() + 6 * 60 * 60 * 1000;
  return jwks!.keys;
}

function decodeJson(value: string): Record<string, unknown> {
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid Google identity token.');
  }
}
