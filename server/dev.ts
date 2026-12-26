import { createServer } from 'vite';

// Passkeys are tied to the address in the browser, which in development is the Vite server.
process.env.PUBLIC_ORIGIN ??= 'http://localhost:5173';
await import('./index.ts');

const vite = await createServer();
await vite.listen();
vite.printUrls();
