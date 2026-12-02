export const ASSET_PROTOCOL = 'selida-asset'

// Images reach the page as one of these URLs rather than file:// paths.
// The page could build one for any path, so what actually keeps it from
// reading the rest of the disk is the main process's handler, which only
// serves image files inside the notes library (main/asset-protocol.ts).
export function toAssetUrl(absolutePath: string): string {
  return `${ASSET_PROTOCOL}://local/${encodeURIComponent(absolutePath)}`
}
