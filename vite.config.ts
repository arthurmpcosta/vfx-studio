import { realpathSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Windows terminals may start in "c:\…" while Node resolves modules as "C:\…". The
  // bundle would then hold two copies of React and fail to start.
  root: realpathSync.native(process.cwd()),
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5176, strictPort: true },
  preview: { host: '127.0.0.1', port: 4176, strictPort: true },
});
