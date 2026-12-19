// ClawSouls for Orca: the worker reads Soul Spec files of the focused workspace and runs the clawsouls CLI for the panel.
import { runClawsouls, scanFindings } from './lib/cli.mjs'
import { findWorkspaceRow, inspectWorkspace, isLocalRow } from './lib/soul.mjs'

const SCAN_TIMEOUT_MS = 90_000
const LIST_TIMEOUT_MS = 60_000

/** @param {import('orca/worker').OrcaWorkerApi} orca */
export default async function activate(orca) {
  async function focused(context) {
    const current = context === undefined ? await orca.host.call('workspace.readContext') : context
    if (!current) return { status: 'no_workspace' }
    const { workspaces } = await orca.host.call('workspace.list')
    const row = findWorkspaceRow(current, workspaces)
    if (!row) return { status: 'unresolved', displayName: current.displayName }
    if (!isLocalRow(row)) return { status: 'remote', displayName: current.displayName }
    return { status: 'ok', displayName: current.displayName, path: row.path }
  }

  async function readPersona(context) {
    const target = await focused(context)
    if (target.status !== 'ok') return target
    return { ...target, ...(await inspectWorkspace(target.path)) }
  }

  async function refreshStatusBar(context) {
    try {
      const persona = await readPersona(context)
      const named = persona.status === 'ok' && persona.hasPersona
      await orca.host.call('statusBar.update', {
        id: 'persona',
        text: named ? (persona.name ?? 'Soul') : 'No soul',
        tone: named ? 'accent' : 'neutral',
        tooltip: named
          ? `ClawSouls: ${persona.name ?? 'unnamed persona'} (${persona.files.length} Soul Spec files)`
          : 'ClawSouls: no Soul Spec persona in this workspace'
      })
    } catch (error) {
      // The status bar is desktop-only and Orca may be closing; the panel still works without it.
      orca.log(`status bar not updated: ${error?.code ?? error?.message ?? error}`)
    }
  }

  orca.panels.handle('persona.read', () => readPersona())

  orca.panels.handle('scan.run', async (_input, { signal }) => {
    const target = await focused()
    if (target.status !== 'ok') return target
    // `scan` keeps no state but needs soul.json. `soulscan` works without it, yet stores one
    // baseline per file name for the whole machine, so two worktrees on different branches
    // would report each other as drift. Until that is per workspace, only `scan` runs here.
    const persona = await inspectWorkspace(target.path)
    if (!persona.files.some((file) => file.name === 'soul.json')) return { ...target, needsSoulJson: true }
    const result = await runClawsouls(['scan', target.path], { cwd: target.path, timeoutMs: SCAN_TIMEOUT_MS, signal })
    return { ...target, ...result, findings: scanFindings(result.output) }
  })

  orca.panels.handle('souls.list', async (_input, { signal }) =>
    runClawsouls(['list'], { timeoutMs: LIST_TIMEOUT_MS, signal })
  )

  orca.commands.register('clawsouls.whoIsThis', async () => {
    const persona = await readPersona()
    if (persona.status === 'no_workspace') return 'No workspace is focused.'
    if (persona.status === 'remote') return `${persona.displayName} is on another host; ClawSouls reads local workspaces only.`
    if (persona.status === 'unresolved') return `Could not find the folder of ${persona.displayName}.`
    if (!persona.hasPersona) return `${persona.displayName}: no Soul Spec persona. Install one with: npx clawsouls install <owner/name>`
    const files = persona.files.map((file) => file.name).join(', ')
    return `${persona.displayName}: ${persona.name ?? 'unnamed persona'} (${files})`
  })

  orca.events.on('workspace.changed', ({ context }) => refreshStatusBar(context))
  await refreshStatusBar()
}
