import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

const DAY = 86_400_000;
export const SESSION_MS = 30 * DAY;

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
const usable = (token: unknown): token is string => typeof token === 'string' && token.length >= 20 && token.length <= 100;

export interface Passkey {
  id: string; publicKey: Uint8Array; counter: number; transports: string[];
  name: string; createdAt: string; lastUsedAt: string | null;
}

/** Passkeys, login sessions and one-time setup links. Only hashes of secrets are stored. */
export function createAuthStore(db: DatabaseSync, now: () => number = Date.now) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, public_key BLOB NOT NULL, counter INTEGER NOT NULL,
      transports TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL, last_used_at TEXT);
    CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS invites (hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);

  const toPasskey = (row: Record<string, unknown>): Passkey => ({
    id: row.id as string, publicKey: row.public_key as Uint8Array, counter: row.counter as number,
    transports: JSON.parse(row.transports as string), name: row.name as string,
    createdAt: row.created_at as string, lastUsedAt: (row.last_used_at as string | null) ?? null,
  });

  const purge = () => {
    db.prepare('DELETE FROM sessions WHERE expires <= ?').run(now());
    db.prepare('DELETE FROM invites WHERE expires <= ?').run(now());
  };

  return {
    /** A stable random id for the single owner account. */
    userId(): string {
      const found = db.prepare("SELECT value FROM meta WHERE key = 'userId'").get() as { value: string } | undefined;
      if (found) return found.value;
      const value = randomBytes(16).toString('base64url');
      db.prepare("INSERT INTO meta VALUES ('userId', ?)").run(value);
      return value;
    },

    passkeys: (): Passkey[] => db.prepare('SELECT * FROM passkeys ORDER BY created_at').all().map(toPasskey),
    passkey(id: string): Passkey | undefined {
      const row = db.prepare('SELECT * FROM passkeys WHERE id = ?').get(id);
      return row && toPasskey(row);
    },
    addPasskey(p: Omit<Passkey, 'createdAt' | 'lastUsedAt'>): void {
      db.prepare('INSERT INTO passkeys VALUES (?, ?, ?, ?, ?, ?, NULL)')
        .run(p.id, p.publicKey, p.counter, JSON.stringify(p.transports), p.name, new Date(now()).toISOString());
    },
    touchPasskey(id: string, counter: number): void {
      db.prepare('UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?').run(counter, new Date(now()).toISOString(), id);
    },
    /** Removes a passkey unless it is the last one; the check and delete are one statement. */
    removePasskey: (id: string): 'removed' | 'last' | 'missing' => {
      if (db.prepare('DELETE FROM passkeys WHERE id = ? AND (SELECT COUNT(*) FROM passkeys) > 1').run(id).changes === 1) return 'removed';
      return db.prepare('SELECT 1 FROM passkeys WHERE id = ?').get(id) ? 'last' : 'missing';
    },
    /** Uses up a setup link and stores the passkey together, so a failure never burns the link. */
    enrollWithInvite(token: unknown, p: Omit<Passkey, 'createdAt' | 'lastUsedAt'>): boolean {
      db.exec('BEGIN IMMEDIATE');
      try {
        const used = usable(token) && db.prepare('DELETE FROM invites WHERE hash = ? AND expires > ?').run(hash(token), now()).changes === 1;
        if (used) this.addPasskey(p);
        db.exec(used ? 'COMMIT' : 'ROLLBACK');
        return used;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },

    createSession(): string {
      purge();
      const token = newToken();
      db.prepare('INSERT INTO sessions VALUES (?, ?)').run(hash(token), now() + SESSION_MS);
      return token;
    },
    /** True for a live session; a session older than a day is extended. */
    sessionValid(token: unknown): boolean {
      if (!usable(token)) return false;
      const row = db.prepare('SELECT expires FROM sessions WHERE hash = ?').get(hash(token)) as { expires: number } | undefined;
      if (!row || row.expires <= now()) return false;
      if (row.expires - now() < SESSION_MS - DAY) db.prepare('UPDATE sessions SET expires = ? WHERE hash = ?').run(now() + SESSION_MS, hash(token));
      return true;
    },
    endSession(token: unknown): void {
      if (usable(token)) db.prepare('DELETE FROM sessions WHERE hash = ?').run(hash(token));
    },
    endAllSessions: (): void => { db.prepare('DELETE FROM sessions').run(); },

    /** Only the newest setup link works; making one cancels any earlier one. */
    createInvite(minutes: number): string {
      db.prepare('DELETE FROM invites').run();
      const token = newToken();
      db.prepare('INSERT INTO invites VALUES (?, ?)').run(hash(token), now() + minutes * 60_000);
      return token;
    },
    inviteValid: (token: unknown): boolean =>
      usable(token) && db.prepare('SELECT 1 FROM invites WHERE hash = ? AND expires > ?').get(hash(token), now()) !== undefined,
  };
}
export type AuthStore = ReturnType<typeof createAuthStore>;
