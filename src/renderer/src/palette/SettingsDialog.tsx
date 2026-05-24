import { useEffect, useState } from 'react'
import { X, KeyRound, Check } from 'lucide-react'
import { useMythicStore } from '../state/store'
import type { AppSettings } from '@shared/types'

export function SettingsDialog(): JSX.Element | null {
  const open = useMythicStore((s) => s.settingsOpen)
  const setOpen = useMythicStore((s) => s.setSettingsOpen)
  const settings = useMythicStore((s) => s.settings)
  const setSettings = useMythicStore((s) => s.setSettings)
  const [keyDraft, setKeyDraft] = useState('')
  const [hasKey, setHasKey] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!open || !settings) return
    void window.mythic.ai
      .hasApiKey(settings.aiProvider === 'anthropic' ? 'anthropic' : 'openai')
      .then(setHasKey)
  }, [open, settings])

  if (!open || !settings) return null

  async function update(patch: Partial<AppSettings>): Promise<void> {
    const next = await window.mythic.settings.update(patch)
    setSettings(next)
  }

  async function saveKey(): Promise<void> {
    if (!settings) return
    const provider = settings.aiProvider === 'anthropic' ? 'anthropic' : 'openai'
    if (!keyDraft.trim()) return
    await window.mythic.ai.setApiKey(provider, keyDraft.trim())
    setKeyDraft('')
    setHasKey(true)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[560px] max-w-[90vw] overflow-hidden rounded-lg border border-border bg-bg-subtle shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <h2 className="text-sm font-semibold text-fg">Settings</h2>
          <button
            className="rounded p-1 text-fg-muted hover:bg-bg-hover hover:text-fg"
            onClick={() => setOpen(false)}
          >
            <X size={14} />
          </button>
        </div>
        <div className="space-y-5 p-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-fg-muted">Theme</label>
            <select
              className="w-full rounded border border-border bg-bg px-2 py-1.5 text-sm text-fg"
              value={settings.theme}
              onChange={(e) => void update({ theme: e.target.value as 'dark' | 'light' })}
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-fg-muted">
              Autosave interval (ms)
            </label>
            <input
              type="number"
              min={100}
              step={100}
              className="w-full rounded border border-border bg-bg px-2 py-1.5 text-sm text-fg"
              value={settings.autosaveMs}
              onChange={(e) => void update({ autosaveMs: Number(e.target.value) })}
            />
            <p className="mt-1 text-[11px] text-fg-subtle">
              Autosave triggers this long after your last keystroke.
            </p>
          </div>

          <div className="border-t border-border-subtle pt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-muted">
              AI Provider
            </h3>
            <select
              className="mb-3 w-full rounded border border-border bg-bg px-2 py-1.5 text-sm text-fg"
              value={settings.aiProvider}
              onChange={(e) =>
                void update({ aiProvider: e.target.value as AppSettings['aiProvider'] })
              }
            >
              <option value="none">None (structural-only checks)</option>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic (coming soon)</option>
            </select>

            <label className="mb-1 block text-xs font-medium text-fg-muted">Model</label>
            <input
              type="text"
              className="mb-3 w-full rounded border border-border bg-bg px-2 py-1.5 text-sm text-fg"
              value={settings.aiModel}
              onChange={(e) => void update({ aiModel: e.target.value })}
              placeholder="gpt-4o-mini"
            />

            {settings.aiProvider !== 'none' && (
              <>
                <label className="mb-1 block text-xs font-medium text-fg-muted">
                  API Key{' '}
                  {hasKey && (
                    <span className="ml-1 inline-flex items-center gap-0.5 text-success">
                      <Check size={10} /> stored
                    </span>
                  )}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <KeyRound
                      size={12}
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-fg-subtle"
                    />
                    <input
                      type="password"
                      placeholder={hasKey ? 'Replace stored key...' : 'sk-...'}
                      className="w-full rounded border border-border bg-bg py-1.5 pl-7 pr-2 text-sm text-fg"
                      value={keyDraft}
                      onChange={(e) => setKeyDraft(e.target.value)}
                    />
                  </div>
                  <button
                    className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
                    onClick={() => void saveKey()}
                    disabled={!keyDraft.trim()}
                  >
                    {saved ? 'Saved' : 'Save'}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-fg-subtle">
                  Stored encrypted via OS keychain when available.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
