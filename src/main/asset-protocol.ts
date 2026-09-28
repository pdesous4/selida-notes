import { protocol, net } from 'electron'
import { pathToFileURL } from 'url'
import { ASSET_PROTOCOL } from '../shared/asset-url'

// Registered before app.whenReady(), as Electron requires.
export function registerAssetProtocolAsPrivileged(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: ASSET_PROTOCOL, privileges: { standard: true, secure: true, supportFetchAPI: true } }
  ])
}

export function registerAssetProtocolHandler(): void {
  protocol.handle(ASSET_PROTOCOL, (request) => {
    const encodedPath = request.url.slice(`${ASSET_PROTOCOL}://local/`.length)
    const absolutePath = decodeURIComponent(encodedPath)
    return net.fetch(pathToFileURL(absolutePath).toString())
  })
}
