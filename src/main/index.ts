import { app, shell, BrowserWindow, ipcMain, screen, nativeTheme } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registerIpcHandlers } from './ipc'
import { registerAssetProtocolAsPrivileged, registerAssetProtocolHandler } from './asset-protocol'
import { appendCrashLog } from './crash-log'
import { attachContextMenu } from './context-menu'
import { attachZoom } from './zoom'
import { isSafeExternalUrl } from '../shared/external-url'
import { getThemePreference } from './config'

registerAssetProtocolAsPrivileged()

// Catches what would otherwise be a silent, traceless failure - these can
// happen at any point (including before a window exists), so registered
// before anything else runs. appendCrashLog is fire-and-forget by design:
// a handler that itself depends on an awaited promise settling is one more
// thing that can go wrong while the process is already in a bad state.
process.on('uncaughtException', (error) => {
  appendCrashLog(`Uncaught exception in main: ${error.stack ?? error.message}`)
})

process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)
  appendCrashLog(`Unhandled rejection in main: ${message}`)
})

// Slides and notes side by side need room; the template's 900x670 left
// both cramped. Capped to the screen's work area so it still fits small
// laptop screens (e.g. 1366x768 minus the taskbar).
const DEFAULT_WINDOW_WIDTH = 1280
const DEFAULT_WINDOW_HEIGHT = 800

function createWindow(): BrowserWindow {
  const { workAreaSize } = screen.getPrimaryDisplay()
  const mainWindow = new BrowserWindow({
    width: Math.min(DEFAULT_WINDOW_WIDTH, workAreaSize.width),
    height: Math.min(DEFAULT_WINDOW_HEIGHT, workAreaSize.height),
    minWidth: 720,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    // Chromium's process sandbox on, as Electron recommends: the page and
    // its preload can't reach Node.js or the file system, only the narrow
    // API the preload exposes (src/preload/index.ts).
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  attachContextMenu(mainWindow)
  attachZoom(mainWindow)

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // Links never open inside the app; web and email links go to the default
  // browser or mail app, and anything else (file:, custom protocols that
  // can launch programs) is dropped - see shared/external-url.ts.
  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (isSafeExternalUrl(details.url)) void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // By default a file dropped onto the window replaces the whole app with
  // that file (a PDF opens in Chromium's viewer). The renderer handles
  // drops itself (see use-deck-file-drop.ts), but the app's page should
  // never be navigated away from, so refuse it here too.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) event.preventDefault()
  })

  // A renderer crash (not a normal close - 'clean-exit' is excluded below)
  // would otherwise leave a permanently blank, dead window with no way back
  // short of relaunching the whole app. Reloading re-runs the normal
  // startup flow, which reopens the last-saved deck from disk - the
  // renderer's in-memory state is gone either way, so there's nothing a
  // reload loses that the crash itself hadn't already lost. Capped so a
  // renderer that crashes immediately on every load can't reload forever.
  let renderProcessGoneCount = 0
  mainWindow.webContents.on('did-finish-load', () => {
    renderProcessGoneCount = 0
  })
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    appendCrashLog(`Renderer process gone: reason=${details.reason} exitCode=${details.exitCode}`)
    if (details.reason === 'clean-exit') return

    renderProcessGoneCount++
    if (renderProcessGoneCount > 3) {
      appendCrashLog('Renderer crashed repeatedly - not attempting another automatic reload.')
      return
    }
    mainWindow.webContents.reload()
  })

  // Give the renderer a chance to flush an in-flight debounced autosave
  // before the window actually closes, so a close right after typing can't
  // lose text. Falls back to closing anyway if the renderer never answers.
  let readyToClose = false
  mainWindow.on('close', (event) => {
    if (readyToClose) return
    event.preventDefault()

    const timeout = setTimeout(() => {
      readyToClose = true
      mainWindow.close()
    }, 3000)

    ipcMain.once('app:flushed', () => {
      clearTimeout(timeout)
      readyToClose = true
      mainWindow.close()
    })

    mainWindow.webContents.send('app:flush-before-close')
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.selida.notes')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerAssetProtocolHandler()
  // Applied before the window exists so a pinned theme never flashes the
  // other one on launch.
  nativeTheme.themeSource = await getThemePreference()
  registerIpcHandlers(createWindow())

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
