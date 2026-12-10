// Turning a slide image (or part of it) into PNG bytes for the notes: a
// snip's cropped region, or the whole slide for "Add full slide".

export interface PixelRect {
  left: number
  top: number
  width: number
  height: number
}

// Crops `natural` (in the image's own pixel coordinates) out of `img`.
export function cropToPng(img: HTMLImageElement, natural: PixelRect): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(natural.width))
  canvas.height = Math.max(1, Math.round(natural.height))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not get a 2D canvas context to crop the snip')

  context.drawImage(
    img,
    natural.left,
    natural.top,
    natural.width,
    natural.height,
    0,
    0,
    canvas.width,
    canvas.height
  )

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode snip as PNG'))
        return
      }
      blob
        .arrayBuffer()
        .then((buffer) => resolve(new Uint8Array(buffer)))
        .catch(reject)
    }, 'image/png')
  })
}

// The whole slide as PNG bytes, for "Add full slide". Loads the image
// fresh rather than reading the viewer's <img>, so it works while the
// slide panel is hidden too. Saved as its own copy (not a link to the
// slide's image in assets/), so the notes keep it as it was even if the
// deck is later updated and its slide images are replaced.
export async function slideImageToPng(imageUrl: string): Promise<Uint8Array> {
  const img = new Image()
  // Same as the viewer's <img>: the asset protocol needs a CORS request,
  // or the canvas is tainted and can't be encoded.
  img.crossOrigin = 'anonymous'
  img.src = imageUrl
  await img.decode()
  return cropToPng(img, { left: 0, top: 0, width: img.naturalWidth, height: img.naturalHeight })
}
