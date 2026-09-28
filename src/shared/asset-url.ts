export const ASSET_PROTOCOL = 'selida-asset'

// The renderer never sees real file paths for images - it gets one of these
// URLs instead, so a compromised renderer can only ever read a path we
// handed it, not walk the file system.
export function toAssetUrl(absolutePath: string): string {
  return `${ASSET_PROTOCOL}://local/${encodeURIComponent(absolutePath)}`
}
