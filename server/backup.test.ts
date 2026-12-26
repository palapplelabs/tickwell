import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import { afterAll, expect, test } from 'vitest';
import { newTask } from '../shared/tasks.ts';
import { backup } from './backup.ts';
import { openDb } from './db.ts';

const root = mkdtempSync(join(tmpdir(), 'tickwell-backup-'));
afterAll(() => rmSync(root, { recursive: true }));

test('makes a restorable copy, keeps only the newest, and leaves other files alone', async () => {
  const data = join(root, 'data');
  const out = join(root, 'out');
  const db = openDb(data);
  db.apply([{ kind: 'tasks', id: 't1', value: newTask({ id: 't1', listId: 'inbox', title: 'Keep me', createdAt: '2026-01-01T00:00:00Z' }) }]);
  mkdirSync(out);
  writeFileSync(join(out, 'notes.txt'), 'not mine');

  const first = await backup(data, out, 2, new Date('2026-12-01T03:30:00Z'));
  await backup(data, out, 2, new Date('2026-12-02T03:30:00Z'));
  await backup(data, out, 2, new Date('2026-12-03T03:30:00Z'));
  db.close();

  expect(readdirSync(out).sort()).toEqual(['notes.txt', 'tickwell-20261202-0330.db.gz', 'tickwell-20261203-0330.db.gz']);
  expect(first.endsWith('tickwell-20261201-0330.db.gz')).toBe(true);

  const restored = join(root, 'restored.db');
  writeFileSync(restored, gunzipSync(readFileSync(join(out, 'tickwell-20261203-0330.db.gz'))));
  const copy = new DatabaseSync(restored);
  expect(copy.prepare("SELECT body FROM items WHERE kind = 'tasks'").all()).toHaveLength(1);
  copy.close();
});

test('includes attachments when there are any', async () => {
  const data = join(root, 'data');
  writeFileSync(join(data, 'files', 'a'), 'attachment');
  const out = join(root, 'out2');
  await backup(data, out, 5, new Date('2026-12-04T03:30:00Z'));
  expect(readdirSync(out).sort()).toEqual(['tickwell-20261204-0330.db.gz', 'tickwell-files-20261204-0330.tar.gz']);
});

test('refuses to run when there is no database', async () => {
  await expect(backup(join(root, 'missing'), join(root, 'out3'), 3)).rejects.toThrow();
});
