import type { AuthConfig } from './auth.ts';

/**
 * The Android app signs passkeys as "android:apk-key-hash:…", built from the SHA-256 fingerprint of
 * the certificate that signed it (the same value that goes into assetlinks.json).
 */
function androidOrigin(fingerprint: string): string {
  const hex = fingerprint.replaceAll(':', '');
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('ANDROID_CERT_SHA256 must be SHA-256 certificate fingerprints, separated by commas');
  return `android:apk-key-hash:${Buffer.from(hex, 'hex').toString('base64url')}`;
}

/** Reads PUBLIC_ORIGIN (where people open the app), BASE_PATH (URL prefix), ANDROID_CERT_SHA256 and the test-only AUTH_DISABLED. */
export function readConfig(env: NodeJS.ProcessEnv, port: number): AuthConfig {
  const publicOrigin = new URL(env.PUBLIC_ORIGIN ?? `http://localhost:${port}`).origin;
  const basePath = (env.BASE_PATH ?? '').replace(/\/+$/, '');
  const disabled = env.AUTH_DISABLED === '1';
  if (disabled && (publicOrigin.startsWith('https://') || env.NODE_ENV === 'production')) throw new Error('AUTH_DISABLED is only for local testing');
  const androidOrigins = (env.ANDROID_CERT_SHA256 ?? '').split(',').map((f) => f.trim()).filter(Boolean).map(androidOrigin);
  return { publicOrigin, basePath, disabled, ...(androidOrigins.length ? { androidOrigins } : {}) };
}
