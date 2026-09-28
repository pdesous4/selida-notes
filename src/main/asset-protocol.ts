import { protocol } from 'electron'
import { readFile } from 'fs/promises'
import { ASSET_PROTOCOL } from '../shared/asset-url'

// Registered before app.whenReady(), as Electron requires.
export function registerAssetProtocolAsPrivileged(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: ASSET_PROTOCOL,
      // corsEnabled is required for slide images to be croppable via
      // canvas (the snip feature) - without it, and without the matching
      // Access-Control-Allow-Origin response header below, Chromium treats
      // them as cross-origin and taints the canvas, blocking toBlob.
      privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
    }
  ])
}

const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
}

export function registerAssetProtocolHandler(): void {
  protocol.handle(ASSET_PROTOCOL, async (request) => {
    const encodedPath = request.url.slice(`${ASSET_PROTOCOL}://local/`.length)
    const absolutePath = decodeURIComponent(encodedPath)
    const extension = absolutePath.slice(absolutePath.lastIndexOf('.')).toLowerCase()

    const data = await readFile(absolutePath)
    return new Response(data, {
      headers: {
        'content-type': MIME_TYPES[extension] ?? 'application/octet-stream',
        'access-control-allow-origin': '*'
      }
    })
  })
}
