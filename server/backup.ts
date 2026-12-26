import { execFileSync } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { DatabaseSync } from 'node:sqlite';
import { createGzip } from 'node:zlib';

const OWN_FILE = /^tickwell-(?:files-)?(\d{8}-\d{4})\.(?:db\.gz|tar\.gz)$/;

const stampOf = (date: Date) => date.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');

/**
 * Writes a compressed, verified copy of the database (and attachments, if any) to
 * `backupDir`, then deletes all but the newest `keep` backups this function made.
 */
export async function backup(dataDir: string, backupDir: string, keep: number, now = new Date()): Promise<string> {
  mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  const stamp = stampOf(now);
  const snapshot = join(backupDir, `.snapshot-${stamp}.db`);
  const target = join(backupDir, `tickwell-${stamp}.db.gz`);

  // VACUUM INTO gives a consistent copy even while the app is writing.
  const source = new DatabaseSync(join(dataDir, 'tickwell.db'));
  try {
    rmSync(snapshot, { force: true });
    source.prepare('VACUUM INTO ?').run(snapshot);
  } finally {
    source.close();
  }

  const copy = new DatabaseSync(snapshot);
  try {
    const { integrity_check: result } = copy.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    if (result !== 'ok') throw new Error(`Backup failed its integrity check: ${result}`);
  } finally {
    copy.close();
  }

  await pipeline(createReadStream(snapshot), createGzip(), createWriteStream(`${target}.partial`));
  renameSync(`${target}.partial`, target);
  rmSync(snapshot);

  const files = join(dataDir, 'files');
  if (existsSync(files) && readdirSync(files).length > 0) {
    execFileSync('tar', ['-czf', join(backupDir, `tickwell-files-${stamp}.tar.gz`), '-C', dataDir, 'files']);
  }

  const stamps = [...new Set(readdirSync(backupDir).map((name) => OWN_FILE.exec(name)?.[1]).filter((s): s is string => !!s))].sort();
  const expired = new Set(stamps.slice(0, Math.max(0, stamps.length - keep)));
  for (const name of readdirSync(backupDir)) {
    const match = OWN_FILE.exec(name);
    if (match && expired.has(match[1])) rmSync(join(backupDir, name));
  }
  return target;
}
