import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { SESSION_MS, type AuthStore } from './authStore.ts';
import { HttpError, readJson, send } from './http.ts';

export interface AuthConfig {
  publicOrigin: string;
  basePath: string;
  disabled: boolean;
  /** Extra passkey origins for the Android app. Used for sign-in only; passkeys are still created on the web. */
  androidOrigins?: string[];
}

const COOKIE = 'tickwell_session';
const CEREMONY_MS = 120_000;
const AUTH_BODY_LIMIT = 64 * 1024;
const LIMIT = { perMinute: 30 };

interface Ceremony { challenge: string; kind: 'register' | 'login'; expires: number }

const asObject = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

export function createAuth(store: AuthStore, config: AuthConfig, now: () => number = Date.now) {
  const rpID = new URL(config.publicOrigin).hostname;
  const secure = config.publicOrigin.startsWith('https://');
  const ceremonies = new Map<string, Ceremony>();
  const hits = new Map<string, { count: number; reset: number }>();

  const sessionToken = (req: IncomingMessage): string | undefined =>
    req.headers.cookie?.split(';').map((p) => p.trim().split(/=(.*)/s)).find(([name]) => name === COOKIE)?.[1];

  const authenticated = (req: IncomingMessage) => config.disabled || store.sessionValid(sessionToken(req));

  const setCookie = (res: ServerResponse, token: string | null) => {
    const attributes = ['HttpOnly', 'SameSite=Strict', `Path=${config.basePath || '/'}`, `Max-Age=${token ? SESSION_MS / 1000 : 0}`];
    if (secure) attributes.push('Secure');
    res.setHeader('Set-Cookie', `${COOKIE}=${token ?? ''}; ${attributes.join('; ')}`);
  };

  /** Behind the reverse proxy the real client address is in X-Real-IP. */
  const clientKey = (req: IncomingMessage): string => {
    const peer = req.socket.remoteAddress ?? 'unknown';
    const forwarded = req.headers['x-real-ip'];
    return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer) && typeof forwarded === 'string' ? forwarded : peer;
  };

  const limit = (req: IncomingMessage) => {
    const key = clientKey(req);
    const entry = hits.get(key);
    if (!entry || entry.reset <= now()) {
      for (const [k, v] of hits) if (v.reset <= now()) hits.delete(k);
      if (hits.size >= 5000) throw new HttpError(429, 'Too many attempts. Wait a minute.');
      hits.set(key, { count: 1, reset: now() + 60_000 });
    } else if (++entry.count > LIMIT.perMinute) {
      throw new HttpError(429, 'Too many attempts. Wait a minute.');
    }
  };

  const startCeremony = (kind: Ceremony['kind'], challenge: string): string => {
    for (const [id, c] of ceremonies) if (c.expires <= now()) ceremonies.delete(id);
    if (ceremonies.size >= 200) ceremonies.delete(ceremonies.keys().next().value!);
    const id = randomUUID();
    ceremonies.set(id, { challenge, kind, expires: now() + CEREMONY_MS });
    return id;
  };

  /** Each ceremony can be finished once, within two minutes. */
  const finishCeremony = (id: unknown, kind: Ceremony['kind']): string => {
    const found = typeof id === 'string' ? ceremonies.get(id) : undefined;
    if (typeof id === 'string') ceremonies.delete(id);
    if (!found || found.kind !== kind || found.expires <= now()) throw new HttpError(400, 'That attempt expired. Try again.');
    return found.challenge;
  };

  const login = async (res: ServerResponse) => {
    if (store.passkeys().length === 0) throw new HttpError(409, 'No passkey has been set up yet');
    const options = await generateAuthenticationOptions({ rpID, userVerification: 'required', timeout: CEREMONY_MS });
    send(res, 200, { ceremony: startCeremony('login', options.challenge), options });
  };

  const loginVerify = async (req: IncomingMessage, res: ServerResponse) => {
    const body = asObject(await readJson(req, AUTH_BODY_LIMIT));
    const challenge = finishCeremony(body.ceremony, 'login');
    const response = body.response as AuthenticationResponseJSON;
    const passkey = store.passkey(String(asObject(response).id));
    const fail = new HttpError(401, 'Sign-in failed');
    if (!passkey) throw fail;
    let result;
    try {
      result = await verifyAuthenticationResponse({
        response, expectedChallenge: challenge, expectedOrigin: [config.publicOrigin, ...(config.androidOrigins ?? [])], expectedRPID: rpID, requireUserVerification: true,
        credential: { id: passkey.id, publicKey: passkey.publicKey as Uint8Array<ArrayBuffer>, counter: passkey.counter, transports: passkey.transports as never },
      });
    } catch {
      throw fail;
    }
    if (!result.verified) throw fail;
    store.touchPasskey(passkey.id, result.authenticationInfo.newCounter);
    setCookie(res, store.createSession());
    send(res, 200, { ok: true });
  };

  /** Adding a passkey needs an existing session or a valid one-time setup link. */
  const mayRegister = (req: IncomingMessage, invite: unknown) => authenticated(req) || store.inviteValid(invite);

  const registerOptions = async (req: IncomingMessage, res: ServerResponse) => {
    const body = asObject(await readJson(req, AUTH_BODY_LIMIT));
    if (!mayRegister(req, body.invite)) throw new HttpError(403, 'This setup link is not valid. Ask for a new one.');
    const options = await generateRegistrationOptions({
      rpName: 'Tickwell', rpID, userName: 'owner', userDisplayName: 'Tickwell owner',
      userID: Buffer.from(store.userId(), 'base64url'), attestationType: 'none', timeout: CEREMONY_MS,
      excludeCredentials: store.passkeys().map((p) => ({ id: p.id, transports: p.transports as never })),
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
    });
    send(res, 200, { ceremony: startCeremony('register', options.challenge), options });
  };

  const registerVerify = async (req: IncomingMessage, res: ServerResponse) => {
    const body = asObject(await readJson(req, AUTH_BODY_LIMIT));
    const challenge = finishCeremony(body.ceremony, 'register');
    const hasSession = authenticated(req);
    if (!mayRegister(req, body.invite)) throw new HttpError(403, 'This setup link is not valid. Ask for a new one.');
    let result;
    try {
      result = await verifyRegistrationResponse({
        response: body.response as RegistrationResponseJSON, expectedChallenge: challenge,
        expectedOrigin: config.publicOrigin, expectedRPID: rpID, requireUserVerification: true,
      });
    } catch {
      throw new HttpError(400, 'The passkey could not be verified');
    }
    if (!result.verified) throw new HttpError(400, 'The passkey could not be verified');
    const { credential } = result.registrationInfo;
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 60) : 'Passkey';
    const passkey = { id: credential.id, publicKey: credential.publicKey, counter: credential.counter, transports: credential.transports ?? [], name };
    try {
      if (hasSession) store.addPasskey(passkey);
      else if (!store.enrollWithInvite(body.invite, passkey)) throw new HttpError(403, 'This setup link was already used.');
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(409, 'This device already has a passkey');
    }
    if (!hasSession) setCookie(res, store.createSession());
    send(res, 200, { ok: true });
  };

  const requireSession = (req: IncomingMessage) => {
    if (!authenticated(req)) throw new HttpError(401, 'Sign in first');
  };

  return {
    authenticated,

    /** Unsafe requests must come from this app's own page. */
    originAllowed(req: IncomingMessage): boolean {
      return config.disabled || ['GET', 'HEAD', 'OPTIONS'].includes(req.method ?? '') || req.headers.origin === config.publicOrigin;
    },

    /** Handles /api/auth/* and returns true when the request was one of those. */
    async handle(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
      if (!url.pathname.startsWith('/api/auth/')) return false;
      limit(req);
      const route = `${req.method} ${url.pathname.slice('/api/auth/'.length)}`;
      const passkeyId = url.pathname.match(/^\/api\/auth\/passkeys\/([\w-]{1,300})$/)?.[1];

      if (route === 'GET status') send(res, 200, { authenticated: authenticated(req), hasPasskeys: store.passkeys().length > 0 });
      else if (route === 'POST login/options') await login(res);
      else if (route === 'POST login/verify') await loginVerify(req, res);
      else if (route === 'POST invite') {
        requireSession(req);
        send(res, 200, { invite: store.createInvite(15) });
      } else if (route === 'POST register/options') await registerOptions(req, res);
      else if (route === 'POST register/verify') await registerVerify(req, res);
      else if (route === 'POST logout') {
        store.endSession(sessionToken(req));
        setCookie(res, null);
        send(res, 200, { ok: true });
      } else if (route === 'GET passkeys') {
        requireSession(req);
        send(res, 200, store.passkeys().map(({ id, name, createdAt, lastUsedAt }) => ({ id, name, createdAt, lastUsedAt })));
      } else if (req.method === 'DELETE' && passkeyId) {
        requireSession(req);
        const outcome = store.removePasskey(passkeyId);
        if (outcome === 'last') throw new HttpError(409, 'Keep at least one passkey so you can still sign in');
        if (outcome === 'missing') throw new HttpError(404, 'Not found');
        send(res, 200, { ok: true });
      } else throw new HttpError(404, 'Not found');
      return true;
    },
  };
}
