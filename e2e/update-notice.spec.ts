import { test, expect, type ElectronApplication } from '@playwright/test'
import { createServer, type Server } from 'http'
import type { AddressInfo } from 'net'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createUserDataDir, launchIsolatedApp } from './launch-app'
import { LECTURE_3 } from './fixtures'

// A stand-in for GitHub's "latest release" API, so the test never touches
// the network. The app is pointed at it with SELIDA_UPDATE_FEED_URL.
function startFakeReleaseFeed(release: () => object | null): Promise<Server> {
  const server = createServer((_request, response) => {
    const body = release()
    if (body === null) {
      response.writeHead(500).end()
      return
    }
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

const feedUrl = (server: Server): string =>
  `http://127.0.0.1:${(server.address() as AddressInfo).port}/releases/latest`

const release = (tag: string): object => ({
  tag_name: tag,
  html_url: `https://github.com/pdesous4/selida-notes/releases/tag/${tag}`
})

async function importAndGoHome(app: ElectronApplication, libraryRoot: string): Promise<void> {
  await app.evaluate(
    ({ dialog }, { libraryRoot, deckPath }) => {
      let call = 0
      dialog.showOpenDialog = (async () => {
        call++
        return call === 1
          ? { canceled: false, filePaths: [libraryRoot] }
          : { canceled: false, filePaths: [deckPath] }
      }) as typeof dialog.showOpenDialog
    },
    { libraryRoot, deckPath: LECTURE_3 }
  )
  const window = await app.firstWindow()
  await window.getByRole('button', { name: 'Choose library folder' }).click()
  await window.getByPlaceholder('Course name (e.g. CS101)').fill('CS4451')
  await window.getByRole('button', { name: 'Import slide deck' }).click()
  await expect(window.locator('.slide-viewer-controls')).toContainText('Slide 1 of', {
    timeout: 150_000
  })
  await window.getByRole('button', { name: 'Home' }).click()
  await expect(window.locator('.home-screen')).toBeVisible()
}

test('Home offers a newer release with a link, and a dismissed version stays dismissed', async () => {
  test.setTimeout(240_000)

  let latest: object | null = release('v99.0.0')
  const server = await startFakeReleaseFeed(() => latest)
  const env = { SELIDA_UPDATE_FEED_URL: feedUrl(server) }
  const userDataDir = createUserDataDir()

  const app = await launchIsolatedApp(userDataDir, env)
  await importAndGoHome(app, mkdtempSync(join(tmpdir(), 'selida-e2e-')))
  const window = await app.firstWindow()

  const notice = window.locator('.update-notice')
  await expect(notice).toContainText('Version 99.0.0 of Selida Notes is available.')
  await expect(notice.getByRole('link', { name: 'Download' })).toHaveAttribute(
    'href',
    'https://github.com/pdesous4/selida-notes/releases/tag/v99.0.0'
  )

  // Dismissing hides it now and after a restart.
  await window.getByRole('button', { name: 'Dismiss update notice' }).click()
  await expect(notice).toHaveCount(0)
  await app.close()

  const second = await launchIsolatedApp(userDataDir, env)
  const secondWindow = await second.firstWindow()
  await secondWindow.locator('.slide-viewer-controls').waitFor({ timeout: 60_000 })
  await secondWindow.getByRole('button', { name: 'Home' }).click()
  await expect(secondWindow.locator('.home-screen')).toBeVisible()
  // Give the check time to come back before asserting it shows nothing.
  await secondWindow.waitForTimeout(1000)
  await expect(secondWindow.locator('.update-notice')).toHaveCount(0)
  await second.close()

  // A newer release than the dismissed one is offered again.
  latest = release('v100.0.0')
  const third = await launchIsolatedApp(userDataDir, env)
  const thirdWindow = await third.firstWindow()
  await thirdWindow.locator('.slide-viewer-controls').waitFor({ timeout: 60_000 })
  await thirdWindow.getByRole('button', { name: 'Home' }).click()
  await expect(thirdWindow.locator('.update-notice')).toContainText('Version 100.0.0')
  await third.close()

  server.close()
})

test('no notice when up to date or when the check fails', async () => {
  test.setTimeout(240_000)

  // Same version as package.json: nothing newer to offer.
  const { version } = (await import('../package.json', { with: { type: 'json' } })).default
  let latest: object | null = release(`v${version}`)
  const server = await startFakeReleaseFeed(() => latest)
  const env = { SELIDA_UPDATE_FEED_URL: feedUrl(server) }
  const userDataDir = createUserDataDir()

  const app = await launchIsolatedApp(userDataDir, env)
  await importAndGoHome(app, mkdtempSync(join(tmpdir(), 'selida-e2e-')))
  const window = await app.firstWindow()
  await window.waitForTimeout(1000)
  await expect(window.locator('.update-notice')).toHaveCount(0)
  await app.close()

  // The feed erroring: still nothing, and no error shown.
  latest = null
  const second = await launchIsolatedApp(userDataDir, env)
  const secondWindow = await second.firstWindow()
  await secondWindow.locator('.slide-viewer-controls').waitFor({ timeout: 60_000 })
  await secondWindow.getByRole('button', { name: 'Home' }).click()
  await secondWindow.waitForTimeout(1000)
  await expect(secondWindow.locator('.update-notice')).toHaveCount(0)
  await expect(secondWindow.getByRole('alert')).toHaveCount(0)
  await second.close()

  server.close()
})
