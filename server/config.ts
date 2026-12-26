import type { AuthConfig } from './auth.ts';

/** Reads PUBLIC_ORIGIN (where people open the app), BASE_PATH (URL prefix) and the test-only AUTH_DISABLED. */
export function readConfig(env: NodeJS.ProcessEnv, port: number): AuthConfig {
  const publicOrigin = new URL(env.PUBLIC_ORIGIN ?? `http://localhost:${port}`).origin;
  const basePath = (env.BASE_PATH ?? '').replace(/\/+$/, '');
  const disabled = env.AUTH_DISABLED === '1';
  if (disabled && (publicOrigin.startsWith('https://') || env.NODE_ENV === 'production')) throw new Error('AUTH_DISABLED is only for local testing');
  return { publicOrigin, basePath, disabled };
}
