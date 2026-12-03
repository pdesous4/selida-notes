import { protocol } from 'electron'
import { readFile } from 'fs/promises'
import { ASSET_PROTOCOL } from '../shared/asset-url'
import { getLibraryRoot } from './config'
import { isInsideFolder } from './inside-folder'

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

// Every image the notes can hold: slide images and snips (PNG), and
// pasted or dropped images (see shared/note-image-file.ts).
const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
}

// Serves the library's images to the page. Only image files inside the
// notes library, never anything else on disk: the page reads these with
// cross-origin access allowed (for snipping), so serving any path would
// let a compromised page read images from anywhere on the computer.
export function registerAssetProtocolHandler(): void {
  protocol.handle(ASSET_PROTOCOL, async (request) => {
    const encodedPath = request.url.slice(`${ASSET_PROTOCOL}://local/`.length)
    const absolutePath = decodeURIComponent(encodedPath)
    const extension = absolutePath.slice(absolutePath.lastIndexOf('.')).toLowerCase()
    const contentType = MIME_TYPES[extension]

    const root = await getLibraryRoot()
    if (contentType === undefined || root === null || !isInsideFolder(root, absolutePath)) {
      return new Response(null, { status: 403 })
    }

    let data: Buffer
    try {
      data = await readFile(absolutePath)
    } catch {
      return new Response(null, { status: 404 })
    }
    return new Response(new Uint8Array(data), {
      headers: {
        'content-type': contentType,
        'access-control-allow-origin': '*'
      }
    })
  })
}
