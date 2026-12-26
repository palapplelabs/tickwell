import { resolve } from 'node:path';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { openDb } from './db.ts';

const root = resolve(import.meta.dirname, '..');
const dataDir = resolve(root, process.env.DATA_DIR ?? 'data');
const port = Number(process.env.PORT ?? 4178);
const config = readConfig(process.env, port);

createApp(openDb(dataDir), dataDir, resolve(root, 'dist'), config).listen(port, '127.0.0.1', () => {
  console.log(`Tickwell on http://127.0.0.1:${port} (sign-in ${config.disabled ? 'DISABLED' : `for ${config.publicOrigin}`})`);
});
