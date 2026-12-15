import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import activate from '../main.mjs'

function fakeOrca({ context, workspaces }) {
  const handlers = {}
  const commands = {}
  const events = {}
  const statusBar = []
  return {
    handlers,
    registered: commands,
    listeners: events,
    statusBar,
    log() {},
    host: {
      async call(method, params) {
        if (method === 'workspace.readContext') return context
        if (method === 'workspace.list') return { workspaces, truncated: false }
        if (method === 'statusBar.update') return void statusBar.push(params)
        throw Object.assign(new Error(method), { code: 'unknown_method' })
      }
    },
    panels: { handle: (name, handler) => (handlers[name] = handler) },
    commands: { register: (id, handler) => (commands[id] = handler) },
    events: { on: (event, handler) => (events[event] = handler) }
  }
}

test('reads the focused workspace and names it in the status bar', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'clawsouls-orca-'))
  await writeFile(join(dir, 'SOUL.md'), '# Brad\n')
  const orca = fakeOrca({
    context: { workspaceId: 'wt-1', displayName: 'api', branch: 'main', terminals: [] },
    workspaces: [{ id: 'wt-1', name: 'api', branch: 'main', path: dir, hostId: 'local' }]
  })
  await activate(orca)
  assert.equal(orca.statusBar.at(-1).text, 'Brad')
  const persona = await orca.handlers['persona.read']()
  assert.equal(persona.status, 'ok')
  assert.equal(persona.name, 'Brad')
  assert.match(await orca.registered['clawsouls.whoIsThis'](), /api: Brad \(SOUL\.md\)/)
  assert.equal((await orca.handlers['scan.run']({}, {})).needsSoulJson, true)

  await orca.listeners['workspace.changed']({ context: null })
  assert.equal(orca.statusBar.at(-1).text, 'No soul')
})

test('refuses a workspace on another host and one it cannot find', async () => {
  const context = { workspaceId: 'wt-9', displayName: 'remote', branch: 'main', terminals: [] }
  const remote = fakeOrca({ context, workspaces: [{ id: 'wt-9', name: 'remote', branch: 'main', path: '/srv', hostId: 'ssh:box' }] })
  await activate(remote)
  assert.equal((await remote.handlers['persona.read']()).status, 'remote')
  assert.equal((await remote.handlers['scan.run']({}, {})).status, 'remote')

  const missing = fakeOrca({ context, workspaces: [] })
  await activate(missing)
  assert.equal((await missing.handlers['persona.read']()).status, 'unresolved')

  const none = fakeOrca({ context: null, workspaces: [] })
  await activate(none)
  assert.equal(await none.registered['clawsouls.whoIsThis'](), 'No workspace is focused.')
})
