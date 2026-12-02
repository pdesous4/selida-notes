import {
  NOTE_IMAGE_JPEG_QUALITY,
  noteImageExtension,
  planNoteImageResize
} from '../../../shared/note-image-file'

export interface PreparedNoteImage {
  bytes: Uint8Array
  extension: string
}

// Turns a pasted or dropped image file into the bytes to save, scaling it
// down first if it's very wide (see planNoteImageResize for the rules).
// Returns null for files the notes don't accept, so the caller can skip
// them.
export async function prepareNoteImage(file: Blob): Promise<PreparedNoteImage | null> {
  const extension = noteImageExtension(file.type)
  if (extension === null) return null

  // Decoding honours a photo's EXIF rotation, so a portrait phone photo
  // that gets scaled down is saved the right way up.
  const bitmap = await createImageBitmap(file)
  try {
    const plan = planNoteImageResize(bitmap.width, bitmap.height, file.type)
    if (plan.kind === 'keep') {
      return { bytes: new Uint8Array(await file.arrayBuffer()), extension }
    }

    const canvas = new OffscreenCanvas(plan.width, plan.height)
    const context = canvas.getContext('2d')
    if (context === null) throw new Error('Could not scale the image down')
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, plan.width, plan.height)
    const scaled = await canvas.convertToBlob({
      type: plan.mimeType,
      quality: NOTE_IMAGE_JPEG_QUALITY
    })
    return { bytes: new Uint8Array(await scaled.arrayBuffer()), extension: plan.extension }
  } finally {
    bitmap.close()
  }
}
