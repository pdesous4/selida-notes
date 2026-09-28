import { promises as fs } from 'fs'

// Windows can briefly lock a file (antivirus, OneDrive), so write to a temp
// path first and retry the rename rather than risk a half-written file.
export async function writeFileAtomic(filePath: string, data: Buffer): Promise<void> {
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(tempPath, data)

  const attempts = 5
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await fs.rename(tempPath, filePath)
      return
    } catch (error) {
      if (attempt === attempts) throw error
      await new Promise((resolve) => setTimeout(resolve, 100 * attempt))
    }
  }
}
