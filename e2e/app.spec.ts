import { test, expect, _electron as electron } from '@playwright/test'

test('launches and shows the placeholder', async () => {
  const app = await electron.launch({ args: ['.'] })
  const window = await app.firstWindow()

  await expect(window.getByText('Selida Notes')).toBeVisible()

  await app.close()
})
