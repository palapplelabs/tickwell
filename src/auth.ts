import { startAuthentication, startRegistration, browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { sendJson } from './api.ts';

export interface PasskeyInfo { id: string; name: string; createdAt: string; lastUsedAt: string | null }
export interface AuthStatus { authenticated: boolean; hasPasskeys: boolean }

export const passkeysSupported = () => browserSupportsWebAuthn();
export const getStatus = (): Promise<AuthStatus> => fetch('api/auth/status').then((r) => r.json());
export const listPasskeys = (): Promise<PasskeyInfo[]> => fetch('api/auth/passkeys').then((r) => r.json());
export const removePasskey = (id: string) => sendJson(`api/auth/passkeys/${encodeURIComponent(id)}`, 'DELETE');
export const signOut = () => sendJson('api/auth/logout', 'POST');
export const createDeviceLink = async (): Promise<string> => {
  const { invite } = await sendJson('api/auth/invite', 'POST');
  return `${location.origin}${location.pathname}#/setup/${invite}`;
};

/** The browser shows Touch ID or Face ID; the private key never leaves the device. */
export async function signIn(): Promise<void> {
  const { ceremony, options } = await sendJson('api/auth/login/options', 'POST');
  const response = await startAuthentication({ optionsJSON: options });
  await sendJson('api/auth/login/verify', 'POST', { ceremony, response });
}

export async function addPasskey(name: string, invite?: string): Promise<void> {
  const { ceremony, options } = await sendJson('api/auth/register/options', 'POST', { invite });
  const response = await startRegistration({ optionsJSON: options });
  await sendJson('api/auth/register/verify', 'POST', { ceremony, response, invite, name });
}

/** A readable message for the usual ways a biometric prompt ends. */
export function describeAuthError(error: unknown): string {
  const name = (error as { name?: string })?.name;
  if (name === 'NotAllowedError') return 'Cancelled or timed out. Try again.';
  if (name === 'InvalidStateError') return 'This device already has a passkey for Tickwell.';
  return error instanceof Error ? error.message : 'Something went wrong';
}

export const deviceName = (): string => {
  const ua = navigator.userAgent;
  return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Mac/.test(ua) ? 'Mac' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows PC' : 'This device';
};
