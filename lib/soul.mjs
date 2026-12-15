// Reads the Soul Spec files of one workspace folder. No Orca calls here, so it runs under plain Node tests.
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

export const SOUL_FILES = [
  'soul.json',
  'SOUL.md',
  'IDENTITY.md',
  'AGENTS.md',
  'STYLE.md',
  'USER.md',
  'HEARTBEAT.md',
  'MEMORY.md'
]

const PREVIEW_LINES = 14
const MAX_READ_BYTES = 256 * 1024

async function readText(path) {
  const info = await stat(path)
  if (!info.isFile()) return null
  const text = info.size > MAX_READ_BYTES ? '' : await readFile(path, 'utf8')
  return { text, size: info.size, modifiedAt: info.mtimeMs }
}

/** The persona's display name: soul.json first, then IDENTITY.md, then the first heading of SOUL.md. */
export function personaName({ soulJson, identity, soul }) {
  if (soulJson) {
    try {
      const data = JSON.parse(soulJson)
      const name = data.displayName ?? data.name
      if (typeof name === 'string' && name.trim()) return name.trim()
    } catch {
      // A broken soul.json is reported by SoulScan; the name falls through to the markdown files.
    }
  }
  for (const text of [identity, soul]) {
    if (!text) continue
    const field = text.match(/^\s*[-*]?\s*\*{0,2}Name:?\*{0,2}:?\s*(.+)$/im)
    if (field && field[1].trim()) return field[1].replace(/\*+/g, '').trim()
    const heading = text.match(/^#\s+(.+)$/m)
    if (heading) return heading[1].trim()
  }
  return null
}

export async function inspectWorkspace(dir) {
  const files = []
  const texts = {}
  for (const name of SOUL_FILES) {
    let entry = null
    try {
      entry = await readText(join(dir, name))
    } catch {
      entry = null
    }
    if (!entry) continue
    texts[name] = entry.text
    files.push({
      name,
      lines: entry.text ? entry.text.split('\n').length : null,
      size: entry.size,
      modifiedAt: entry.modifiedAt
    })
  }
  const hasPersona = files.some((file) => file.name === 'SOUL.md' || file.name === 'soul.json' || file.name === 'IDENTITY.md')
  const previewSource = texts['IDENTITY.md'] ? 'IDENTITY.md' : texts['SOUL.md'] ? 'SOUL.md' : null
  return {
    path: dir,
    hasPersona,
    name: hasPersona
      ? personaName({ soulJson: texts['soul.json'], identity: texts['IDENTITY.md'], soul: texts['SOUL.md'] })
      : null,
    files,
    preview: previewSource
      ? { file: previewSource, text: texts[previewSource].split('\n').slice(0, PREVIEW_LINES).join('\n') }
      : null
  }
}

/** Finds the `workspace.list` row for the focused workspace; the two ids can differ, so fall back to name and branch. */
export function findWorkspaceRow(context, rows) {
  if (!context) return null
  const id = context.workspaceId
  if (id) {
    const exact = rows.find((row) => row.id === id)
    if (exact) return exact
    const partial = rows.filter((row) => row.id.includes(id) || id.includes(row.id))
    if (partial.length === 1) return partial[0]
  }
  const byName = rows.filter(
    (row) => row.name === context.displayName && (row.branch ?? '') === (context.branch ?? '')
  )
  return byName.length === 1 ? byName[0] : null
}

/** A worker runs on the desktop, so only folders on this machine can be read. */
export function isLocalRow(row) {
  if (row.hostId !== null && row.hostId !== 'local') return false
  const path = row.path.toLowerCase()
  return !['\\\\wsl.localhost\\', '\\\\wsl$\\', '//wsl.localhost/'].some((prefix) => path.startsWith(prefix))
}
