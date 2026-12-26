import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4199', channel: 'chrome' },
  webServer: [
    {
      // Sign-in switched off so the feature specs can focus on tasks.
      command: 'rm -rf test-results/data && AUTH_DISABLED=1 PORT=4199 DATA_DIR=test-results/data node server/index.ts',
      url: 'http://127.0.0.1:4199',
    },
    {
      // Sign-in on. Passkeys need a real host name, so this one is reached as localhost.
      command: 'rm -rf test-results/auth-data && PORT=4198 PUBLIC_ORIGIN=http://localhost:4198 DATA_DIR=test-results/auth-data node server/index.ts',
      url: 'http://localhost:4198',
    },
  ],
});
