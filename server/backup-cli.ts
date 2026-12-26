import { resolve } from 'node:path';
import { backup } from './backup.ts';

const root = resolve(import.meta.dirname, '..');
const keep = Number(process.env.KEEP ?? 14);
if (!Number.isInteger(keep) || keep < 1) throw new Error('KEEP must be a whole number of at least 1');

const file = await backup(resolve(root, process.env.DATA_DIR ?? 'data'), resolve(root, process.env.BACKUP_DIR ?? 'backups'), keep);
console.log(`Backup written: ${file}`);
