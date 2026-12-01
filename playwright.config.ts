import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  // Launching several real Electron processes back-to-back occasionally
  // hits a native crash (GPU/process contention on Windows) unrelated to
  // the app logic - a retry is cheap insurance against that flake.
  retries: 1
})
