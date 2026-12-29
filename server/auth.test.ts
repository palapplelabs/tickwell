import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { newTask } from '../shared/tasks.ts';
import { createApp } from './app.ts';
import { createAuthStore, SESSION_MS } from './authStore.ts';
import { readConfig } from './config.ts';
import { openDb } from './db.ts';

const ORIGIN = 'http://localhost';
const dir = mkdtempSync(join(tmpdir(), 'tickwell-auth-'));
mkdirSync(join(dir, 'web'));
writeFileSync(join(dir, 'web', 'index.html'), '<p>app</p>');
const db = openDb(dir);
const FINGERPRINT = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0')).join(':').toUpperCase();
const { androidOrigins } = readConfig({ ANDROID_CERT_SHA256: FINGERPRINT }, 1);
const server = createApp(db, dir, join(dir, 'web'), { publicOrigin: ORIGIN, basePath: '/tickwell', disabled: false, androidOrigins });
let base = '';
let visitor = 0;

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
  db.close();
  rmSync(dir, { recursive: true });
});

/** Each test gets its own client address so the rate limit never crosses tests. */
const client = () => {
  const ip = `10.0.0.${++visitor}`;
  return (path: string, init: { method?: string; body?: unknown; cookie?: string; origin?: string | null } = {}) =>
    fetch(base + path, {
      method: init.method ?? 'GET',
      headers: {
        'X-Real-IP': ip,
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(init.cookie ? { Cookie: `tickwell_session=${init.cookie}` } : {}),
        ...(init.origin === null ? {} : { Origin: init.origin ?? ORIGIN }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
};
const addDummyPasskey = (id: string) => db.auth.addPasskey({ id, publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: [], name: id });

describe('API gate', () => {
  test('refuses data requests without a session', async () => {
    const call = client();
    expect((await call('/api/state')).status).toBe(401);
    expect((await call('/api/changes', { method: 'POST', body: [] })).status).toBe(401);
    expect((await call('/api/files/00000000-0000-0000-0000-000000000000')).status).toBe(401);
  });

  test('serves the page itself and reports status without a session', async () => {
    const call = client();
    expect((await call('/')).status).toBe(200);
    expect(await (await call('/api/auth/status')).json()).toEqual({ authenticated: false, hasPasskeys: false });
  });

  test('a live session reads and writes; a forged or ended one does not', async () => {
    const call = client();
    const token = db.auth.createSession();
    expect((await call('/api/state', { cookie: token })).status).toBe(200);
    expect((await call('/api/state', { cookie: token + 'x' })).status).toBe(401);
    expect((await call('/api/state', { cookie: 'short' })).status).toBe(401);

    const task = newTask({ id: 't1', listId: 'inbox', title: 'Mine', createdAt: new Date().toISOString() });
    expect((await call('/api/changes', { method: 'POST', cookie: token, body: [{ kind: 'tasks', id: 't1', value: task }] })).status).toBe(200);

    const out = await call('/api/auth/logout', { method: 'POST', cookie: token });
    expect(out.headers.get('set-cookie')).toMatch(/Max-Age=0/);
    expect((await call('/api/state', { cookie: token })).status).toBe(401);
  });

  test('refuses writes that do not come from the app\'s own origin', async () => {
    const call = client();
    const token = db.auth.createSession();
    const body = [] as unknown[];
    expect((await call('/api/changes', { method: 'POST', cookie: token, body, origin: 'https://evil.example' })).status).toBe(403);
    expect((await call('/api/changes', { method: 'POST', cookie: token, body, origin: null })).status).toBe(403);
    expect((await call('/api/auth/login/options', { method: 'POST', body: {}, origin: 'https://evil.example' })).status).toBe(403);
  });

  test('the session cookie is HttpOnly, SameSite=Strict and scoped to the base path', async () => {
    const call = client();
    const cookie = (await call('/api/auth/logout', { method: 'POST' })).headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/tickwell/);
  });

  test('limits repeated attempts from one address', async () => {
    const call = client();
    const codes: number[] = [];
    for (let i = 0; i < 35; i++) codes.push((await call('/api/auth/status')).status);
    expect(codes.slice(0, 30).every((c) => c === 200)).toBe(true);
    expect(codes.at(-1)).toBe(429);
  });
});

describe('passkey enrolment', () => {
  test('cannot sign in before any passkey exists', async () => {
    expect((await client()('/api/auth/login/options', { method: 'POST', body: {} })).status).toBe(409);
  });

  test('registration needs a valid one-time link or a session', async () => {
    const call = client();
    expect((await call('/api/auth/register/options', { method: 'POST', body: {} })).status).toBe(403);
    expect((await call('/api/auth/register/options', { method: 'POST', body: { invite: 'a'.repeat(43) } })).status).toBe(403);

    const invite = db.auth.createInvite(5);
    const res = await call('/api/auth/register/options', { method: 'POST', body: { invite } });
    expect(res.status).toBe(200);
    const { options } = await res.json();
    expect(options.authenticatorSelection).toMatchObject({ authenticatorAttachment: 'platform', userVerification: 'required' });
    expect(options.rp.id).toBe('localhost');
  });

  test('a made-up or replayed ceremony is refused', async () => {
    const call = client();
    const verify = (ceremony: string) => call('/api/auth/register/verify', { method: 'POST', body: { ceremony, response: {}, invite: 'a'.repeat(43) } });
    expect((await verify('nope')).status).toBe(400);
    const invite = db.auth.createInvite(5);
    const { ceremony } = await (await call('/api/auth/register/options', { method: 'POST', body: { invite } })).json();
    const attempt = () => call('/api/auth/register/verify', { method: 'POST', body: { ceremony, response: { id: 'x' }, invite } });
    expect((await attempt()).status).toBe(400); // bad credential
    expect((await attempt()).status).toBe(400); // ceremony is already spent
    expect(db.auth.inviteValid(invite)).toBe(true); // a failed attempt does not burn the link
  });

  test('a signed-in user can mint a link for another device; strangers cannot', async () => {
    const call = client();
    expect((await call('/api/auth/invite', { method: 'POST', body: {} })).status).toBe(401);
    const token = db.auth.createSession();
    const { invite } = await (await call('/api/auth/invite', { method: 'POST', cookie: token, body: {} })).json();
    expect(db.auth.inviteValid(invite)).toBe(true);
  });

  test('keeps at least one passkey', async () => {
    const call = client();
    const token = db.auth.createSession();
    addDummyPasskey('k1');
    expect((await call('/api/auth/passkeys/k1', { method: 'DELETE', cookie: token })).status).toBe(409);
    addDummyPasskey('k2');
    expect((await call('/api/auth/passkeys/k1', { method: 'DELETE', cookie: token })).status).toBe(200);
    expect((await call('/api/auth/passkeys/k2', { method: 'DELETE', cookie: token })).status).toBe(409);
    const list = await (await call('/api/auth/passkeys', { cookie: token })).json();
    expect(list.map((k: { id: string }) => k.id)).toEqual(['k2']);
    expect(JSON.stringify(list)).not.toMatch(/publicKey/);
    expect((await call('/api/auth/passkeys', {})).status).toBe(401);
  });

  test('sign-in with an unknown credential fails without detail', async () => {
    const call = client();
    const { ceremony } = await (await call('/api/auth/login/options', { method: 'POST', body: {} })).json();
    const res = await call('/api/auth/login/verify', { method: 'POST', body: { ceremony, response: { id: 'not-a-key' } } });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Sign-in failed' });
  });
});

describe('sign-in from the Android app', () => {
  /** A software passkey: enough of WebAuthn to produce a genuine signature over a chosen origin. */
  const signInFrom = async (id: string, origin: string) => {
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const { x, y } = publicKey.export({ format: 'jwk' });
    const cose = Buffer.concat([Buffer.from('a5010203262001215820', 'hex'), Buffer.from(x!, 'base64url'), Buffer.from('225820', 'hex'), Buffer.from(y!, 'base64url')]);
    db.auth.addPasskey({ id, publicKey: new Uint8Array(cose), counter: 0, transports: [], name: id });

    const call = client();
    const { ceremony, options } = await (await call('/api/auth/login/options', { method: 'POST', body: {} })).json();
    const sha = (data: string | Buffer) => createHash('sha256').update(data).digest();
    const authenticatorData = Buffer.concat([sha('localhost'), Buffer.from([0x05, 0, 0, 0, 1])]);
    const clientDataJSON = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: options.challenge, origin }));
    const signature = sign('sha256', Buffer.concat([authenticatorData, sha(clientDataJSON)]), privateKey);
    const response = {
      id, rawId: id, type: 'public-key', clientExtensionResults: {},
      response: { authenticatorData: authenticatorData.toString('base64url'), clientDataJSON: clientDataJSON.toString('base64url'), signature: signature.toString('base64url') },
    };
    return call('/api/auth/login/verify', { method: 'POST', body: { ceremony, response } });
  };

  test('accepts the configured app certificate and no other', async () => {
    const ok = await signInFrom('android-ok', androidOrigins![0]!);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('set-cookie')).toMatch(/tickwell_session=/);
    expect((await signInFrom('android-other', 'android:apk-key-hash:AAAA')).status).toBe(401);
  });

  test('derives the origin from the certificate fingerprint', () => {
    expect(androidOrigins).toEqual([`android:apk-key-hash:${Buffer.from(Array.from({ length: 32 }, (_, i) => i)).toString('base64url')}`]);
    expect(() => readConfig({ ANDROID_CERT_SHA256: 'AB:CD' }, 1)).toThrow(/SHA-256/);
  });
});

describe('auth store', () => {
  const make = () => {
    const clock = { now: 1_000_000 };
    return { clock, store: createAuthStore(new DatabaseSync(':memory:'), () => clock.now) };
  };

  test('sessions last 30 days and are extended by use', () => {
    const { clock, store } = make();
    const token = store.createSession();
    clock.now += SESSION_MS - 1000;
    expect(store.sessionValid(token)).toBe(true); // renewed here
    clock.now += SESSION_MS - 1000;
    expect(store.sessionValid(token)).toBe(true);
    clock.now += SESSION_MS + 1;
    expect(store.sessionValid(token)).toBe(false);
  });

  const key = (id: string) => ({ id, publicKey: new Uint8Array([1]), counter: 0, transports: [], name: id });

  test('a setup link works once, expires, and a newer link replaces it', () => {
    const { clock, store } = make();
    const link = store.createInvite(10);
    expect(store.enrollWithInvite(link, key('a'))).toBe(true);
    expect(store.enrollWithInvite(link, key('b'))).toBe(false);
    expect(store.passkeys().map((p) => p.id)).toEqual(['a']);
    const late = store.createInvite(10);
    clock.now += 11 * 60_000;
    expect(store.enrollWithInvite(late, key('c'))).toBe(false);
    const first = store.createInvite(10);
    const second = store.createInvite(10);
    expect([store.inviteValid(first), store.inviteValid(second)]).toEqual([false, true]);
  });

  test('a failed enrolment does not burn the link', () => {
    const { store } = make();
    store.addPasskey(key('dup'));
    const link = store.createInvite(10);
    expect(() => store.enrollWithInvite(link, key('dup'))).toThrow();
    expect(store.inviteValid(link)).toBe(true);
  });

  test('the last passkey cannot be removed', () => {
    const { store } = make();
    store.addPasskey(key('x'));
    expect(store.removePasskey('x')).toBe('last');
    store.addPasskey(key('y'));
    expect(store.removePasskey('x')).toBe('removed');
    expect(store.removePasskey('x')).toBe('missing');
  });

  test('ending all sessions signs everyone out', () => {
    const { store } = make();
    const a = store.createSession();
    const b = store.createSession();
    store.endAllSessions();
    expect([store.sessionValid(a), store.sessionValid(b)]).toEqual([false, false]);
  });

  test('stores only hashes of session tokens and links', () => {
    const db = new DatabaseSync(':memory:');
    const store = createAuthStore(db);
    const session = store.createSession();
    const invite = store.createInvite(5);
    const rows = JSON.stringify([...db.prepare('SELECT * FROM sessions').all(), ...db.prepare('SELECT * FROM invites').all()]);
    expect(rows).not.toContain(session);
    expect(rows).not.toContain(invite);
  });

  test('keeps one stable owner id', () => {
    const { store } = make();
    expect(store.userId()).toBe(store.userId());
  });
});

describe('config', () => {
  test('derives the origin and trims the base path', () => {
    expect(readConfig({ PUBLIC_ORIGIN: 'https://tasks.example.com/ignored', BASE_PATH: '/tickwell/' }, 1)).toEqual({ publicOrigin: 'https://tasks.example.com', basePath: '/tickwell', disabled: false });
  });
  test('refuses to switch sign-in off for a public address', () => {
    expect(() => readConfig({ PUBLIC_ORIGIN: 'https://tasks.example.com', AUTH_DISABLED: '1' }, 1)).toThrow();
    expect(() => readConfig({ AUTH_DISABLED: '1', NODE_ENV: 'production' }, 4199)).toThrow();
    expect(readConfig({ AUTH_DISABLED: '1' }, 4199).disabled).toBe(true);
  });
});
