import { app, safeStorage } from 'electron'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { AppSettings } from '@shared/types'

const DEFAULTS: AppSettings = {
  theme: 'dark',
  autosaveMs: 600,
  aiProvider: 'none',
  aiModel: 'gpt-4o-mini',
  recentWorkspaces: []
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'mythic-settings.json')
}

function secretsPath(): string {
  return join(app.getPath('userData'), 'mythic-secrets.bin')
}

let cache: AppSettings | null = null

export async function getSettings(): Promise<AppSettings> {
  if (cache) return cache
  try {
    const raw = await readFile(settingsPath(), 'utf-8')
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    cache = { ...DEFAULTS, ...parsed }
  } catch {
    cache = { ...DEFAULTS }
  }
  return cache
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings()
  const next = { ...current, ...patch }
  cache = next
  await mkdir(app.getPath('userData'), { recursive: true })
  await writeFile(settingsPath(), JSON.stringify(next, null, 2), 'utf-8')
  return next
}

export async function recordRecentWorkspace(path: string): Promise<void> {
  const s = await getSettings()
  const recents = [path, ...s.recentWorkspaces.filter((p) => p !== path)].slice(0, 10)
  await updateSettings({ recentWorkspaces: recents })
}

interface SecretBlob {
  openai?: string
  anthropic?: string
}

async function readSecrets(): Promise<SecretBlob> {
  try {
    const buf = await readFile(secretsPath())
    if (safeStorage.isEncryptionAvailable()) {
      const dec = safeStorage.decryptString(buf)
      return JSON.parse(dec) as SecretBlob
    }
    return JSON.parse(buf.toString('utf-8')) as SecretBlob
  } catch {
    return {}
  }
}

async function writeSecrets(blob: SecretBlob): Promise<void> {
  await mkdir(app.getPath('userData'), { recursive: true })
  const json = JSON.stringify(blob)
  if (safeStorage.isEncryptionAvailable()) {
    await writeFile(secretsPath(), safeStorage.encryptString(json))
  } else {
    await writeFile(secretsPath(), json, 'utf-8')
  }
}

export async function setApiKey(provider: 'openai' | 'anthropic', key: string): Promise<void> {
  const blob = await readSecrets()
  blob[provider] = key
  await writeSecrets(blob)
}

export async function getApiKey(provider: 'openai' | 'anthropic'): Promise<string | null> {
  const blob = await readSecrets()
  return blob[provider] ?? null
}

export async function hasApiKey(provider: 'openai' | 'anthropic'): Promise<boolean> {
  return (await getApiKey(provider)) !== null
}
