/** Server-side admin: `invite [minutes]` prints a one-time setup link; `logout-all` ends every session. */
import { resolve } from 'node:path';
import { readConfig } from './config.ts';
import { openDb } from './db.ts';

const root = resolve(import.meta.dirname, '..');
const config = readConfig(process.env, Number(process.env.PORT ?? 4178));
const db = openDb(resolve(root, process.env.DATA_DIR ?? 'data'));
const [command, arg] = process.argv.slice(2);

if (command === 'invite') {
  const minutes = Number(arg ?? 30);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) throw new Error('Minutes must be between 1 and 60');
  console.log(`${config.publicOrigin}${config.basePath}/#/setup/${db.auth.createInvite(minutes)}`);
  console.log(`One-time link, valid for ${minutes} minutes. Anyone holding it can add a passkey, so keep it private.`);
} else if (command === 'logout-all') {
  db.auth.endAllSessions();
  console.log('All sessions ended.');
} else {
  console.log('Usage: node server/auth-cli.ts invite [minutes] | logout-all');
  process.exitCode = 1;
}
db.close();
