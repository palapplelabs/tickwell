import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { newTask } from '../shared/tasks.ts';
import { DEFAULT_SETTINGS } from '../shared/types.ts';
import { createApp } from './app.ts';
import { openDb } from './db.ts';

const dir = mkdtempSync(join(tmpdir(), 'tickwell-'));
const web = join(dir, 'web');
mkdirSync(web);
writeFileSync(join(web, 'index.html'), '<p>app</p>');
const db = openDb(dir);
const server = createApp(db, dir, web, { publicOrigin: 'http://localhost', basePath: '', disabled: true });
let base = '';

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
  db.close();
  rmSync(dir, { recursive: true });
});

const json = (path: string, method: string, body: unknown, type = 'application/json') =>
  fetch(base + path, { method, headers: { 'Content-Type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const state = async () => (await fetch(`${base}/api/state`)).json();
const task = newTask({ id: 't1', listId: 'inbox', title: 'Hello', createdAt: new Date().toISOString() });

test('saves and deletes records', async () => {
  expect((await json('/api/changes', 'POST', [{ kind: 'tasks', id: 't1', value: task }])).status).toBe(200);
  expect((await state()).tasks).toEqual([task]);
  await json('/api/changes', 'POST', [{ kind: 'tasks', id: 't1', value: null }]);
  expect((await state()).tasks).toEqual([]);
});

test('rejects a whole batch when one record is invalid', async () => {
  const bad = [{ kind: 'tasks', id: 't1', value: task }, { kind: 'tasks', id: 't2', value: { id: 't2' } }];
  expect((await json('/api/changes', 'POST', bad)).status).toBe(400);
  expect((await state()).tasks).toEqual([]);
  expect((await json('/api/changes', 'POST', {})).status).toBe(400);
  expect((await json('/api/changes', 'POST', [null])).status).toBe(400);
  expect((await json('/api/changes', 'POST', '{', 'application/json')).status).toBe(400);
  expect((await json('/api/changes', 'POST', [], 'text/plain')).status).toBe(415);
});

test('stores settings', async () => {
  expect((await json('/api/settings', 'PUT', { ...DEFAULT_SETTINGS, dark: true })).status).toBe(200);
  expect((await state()).settings.dark).toBe(true);
  expect((await json('/api/settings', 'PUT', { dark: 'yes' })).status).toBe(400);
});

test('stores, serves and removes attachments', async () => {
  const { id } = await (await json('/api/files', 'POST', 'abc', 'application/octet-stream')).json();
  const got = await fetch(`${base}/api/files/${id}?name=a.txt`);
  expect(got.headers.get('content-disposition')).toContain('attachment');
  expect(await got.text()).toBe('abc');
  expect((await fetch(`${base}/api/files/${id}`, { method: 'DELETE' })).status).toBe(200);
  expect((await fetch(`${base}/api/files/${id}`)).status).toBe(404);
  expect((await json('/api/files', 'POST', 'abc', 'text/plain')).status).toBe(415);
});

test('serves the app and refuses foreign hosts', async () => {
  expect(await (await fetch(`${base}/some/route`)).text()).toBe('<p>app</p>');
  expect(await (await fetch(`${base}/..%2f..%2fetc%2fpasswd`)).text()).toBe('<p>app</p>');
  const status = await new Promise((done) => {
    request(`${base}/api/state`, { headers: { Host: 'evil.example' } }, (res) => done(res.statusCode)).end();
  });
  expect(status).toBe(403);
});
