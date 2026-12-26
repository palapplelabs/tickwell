import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { DEFAULT_SETTINGS } from '../shared/types.ts';
import { createAuth, type AuthConfig } from './auth.ts';
import type { Change, Db } from './db.ts';
import { HttpError, readBody, readJson, send } from './http.ts';
import { isSettings, validators } from './validate.ts';

const MAX_FILE = 25 * 1024 * 1024;
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";

function parseChanges(body: unknown): Change[] {
  if (!Array.isArray(body)) throw new HttpError(400, 'Expected a list of changes');
  return body.map((change) => {
    const { kind, id, value } = (change ?? {}) as Change;
    if (!Object.hasOwn(validators, kind) || typeof id !== 'string') throw new HttpError(400, 'Invalid change');
    if (value !== null && (!validators[kind](value) || (value as { id: string }).id !== id)) throw new HttpError(400, `Invalid ${kind} record`);
    return { kind, id, value };
  });
}

export function createApp(db: Db, dataDir: string, webDir: string, config: AuthConfig) {
  const auth = createAuth(db.auth, config);
  const filePath = (id: string) => join(dataDir, 'files', id);

  async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');
    if (!auth.originAllowed(req)) throw new HttpError(403, 'Forbidden');
    if (await auth.handle(req, res, url)) return;
    if (!auth.authenticated(req)) throw new HttpError(401, 'Sign in first');

    const route = `${req.method} ${url.pathname}`;
    if (route === 'GET /api/state') return send(res, 200, db.state());
    if (route === 'POST /api/changes') {
      db.apply(parseChanges(await readJson(req)));
      return send(res, 200, { ok: true });
    }
    if (route === 'PUT /api/settings') {
      const body = await readJson(req);
      if (!isSettings(body, DEFAULT_SETTINGS)) throw new HttpError(400, 'Invalid settings');
      db.saveSettings(body as object);
      return send(res, 200, { ok: true });
    }
    if (route === 'POST /api/files') {
      // A non-simple content type forces a CORS preflight, which this server never approves.
      if (req.headers['content-type'] !== 'application/octet-stream') throw new HttpError(415, 'Expected a file');
      const data = await readBody(req, MAX_FILE);
      const id = randomUUID();
      writeFileSync(filePath(id), data);
      return send(res, 200, { id, size: data.length });
    }
    const match = url.pathname.match(/^\/api\/files\/([0-9a-f-]{36})$/);
    if (match && existsSync(filePath(match[1]))) {
      if (req.method === 'DELETE') {
        unlinkSync(filePath(match[1]));
        return send(res, 200, { ok: true });
      }
      if (req.method === 'GET') {
        const name = encodeURIComponent(url.searchParams.get('name') ?? 'file');
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${name}` });
        createReadStream(filePath(match[1])).pipe(res);
        return;
      }
    }
    throw new HttpError(404, 'Not found');
  }

  function web(res: ServerResponse, pathname: string): void {
    let path = normalize(join(webDir, pathname));
    if (!path.startsWith(webDir + sep) || !existsSync(path) || !statSync(path).isFile()) path = join(webDir, 'index.html');
    if (!existsSync(path)) throw new HttpError(404, 'Run "npm run build" first');
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Content-Security-Policy': CSP });
    createReadStream(path).pipe(res);
  }

  const publicHost = new URL(config.publicOrigin).host;
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    try {
      // Only the public name and local addresses are served, which also blocks DNS-rebinding pages.
      const host = req.headers.host ?? '';
      if (host !== publicHost && !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) throw new HttpError(403, 'Forbidden');
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else web(res, url.pathname);
    } catch (error) {
      if (error instanceof HttpError) return send(res, error.status, { error: error.message });
      console.error(error);
      send(res, 500, { error: 'Something went wrong on the server' });
    }
  });
}
