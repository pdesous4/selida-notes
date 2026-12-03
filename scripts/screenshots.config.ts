import { defineConfig } from '@playwright/test'

// Regenerates the README screenshots in docs/images/ from the running app
// (`npm run screenshots`). Kept apart from the e2e suite: it asserts
// nothing, it just drives the app to a few representative screens. Uses the
// same synthetic slide decks as the e2e tests, so no real lecture slides
// are involved.
export default defineConfig({
  testDir: '.',
  testMatch: 'readme-screenshots.ts',
  globalSetup: '../e2e/global-setup.ts',
  timeout: 300_000,
  workers: 1
})
