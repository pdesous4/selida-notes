import { app } from 'electron'
import { join } from 'path'
import { promises as fs } from 'fs'

interface AppConfig {
  libraryRoot?: string
}

function configPath(): string {
  return join(app.getPath('userData'), 'config.json')
}

export async function readConfig(): Promise<AppConfig> {
  try {
    const raw = await fs.readFile(configPath(), 'utf-8')
    return JSON.parse(raw) as AppConfig
  } catch {
    return {}
  }
}

export async function writeConfig(config: AppConfig): Promise<void> {
  await fs.writeFile(configPath(), JSON.stringify(config, null, 2), 'utf-8')
}

export async function getLibraryRoot(): Promise<string | null> {
  const config = await readConfig()
  return config.libraryRoot ?? null
}

export async function setLibraryRoot(libraryRoot: string): Promise<void> {
  const config = await readConfig()
  await writeConfig({ ...config, libraryRoot })
}
