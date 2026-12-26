import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': 'http://127.0.0.1:4178' } },
  test: { include: ['shared/**/*.test.ts', 'server/**/*.test.ts'], coverage: { include: ['shared/**', 'server/app.ts', 'server/auth.ts', 'server/authStore.ts', 'server/config.ts', 'server/db.ts', 'server/http.ts', 'server/validate.ts'] } },
});
