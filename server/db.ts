import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_SETTINGS, type State } from '../shared/types.ts';
import { createAuthStore } from './authStore.ts';

export type Kind = 'tasks' | 'lists' | 'groups';
export interface Change { kind: Kind; id: string; value: object | null }

export function openDb(dir: string) {
  mkdirSync(join(dir, 'files'), { recursive: true });
  const db = new DatabaseSync(join(dir, 'tickwell.db'));
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('CREATE TABLE IF NOT EXISTS items (kind TEXT, id TEXT, body TEXT NOT NULL, PRIMARY KEY (kind, id))');

  const upsert = db.prepare('INSERT INTO items VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET body = excluded.body');
  const remove = db.prepare('DELETE FROM items WHERE kind = ? AND id = ?');
  const select = db.prepare('SELECT body FROM items WHERE kind = ?');
  const rows = (kind: string) => select.all(kind).map((row) => JSON.parse(row.body as string));

  return {
    auth: createAuthStore(db),
    state(): State {
      return {
        tasks: rows('tasks'), lists: rows('lists'), groups: rows('groups'),
        settings: { ...DEFAULT_SETTINGS, ...rows('settings')[0] },
      };
    },
    /** Applies all changes or none. */
    apply(changes: Change[]): void {
      db.exec('BEGIN');
      try {
        for (const { kind, id, value } of changes) {
          if (value) upsert.run(kind, id, JSON.stringify(value));
          else remove.run(kind, id);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    saveSettings(value: object): void {
      upsert.run('settings', 'settings', JSON.stringify(value));
    },
    close: () => db.close(),
  };
}
export type Db = ReturnType<typeof openDb>;
