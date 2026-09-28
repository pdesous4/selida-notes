import { test, expect } from '@playwright/test'
import { launchIsolatedApp } from './launch-app'

test('launches and shows the placeholder', async () => {
  const app = await launchIsolatedApp()
  const window = await app.firstWindow()

  await expect(window.getByText('Selida Notes')).toBeVisible()

  await app.close()
})
