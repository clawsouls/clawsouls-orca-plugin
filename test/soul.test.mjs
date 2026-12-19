import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { findWorkspaceRow, inspectWorkspace, isLocalRow, personaName } from '../lib/soul.mjs'

async function workspace(files) {
  const dir = await mkdtemp(join(tmpdir(), 'clawsouls-orca-'))
  for (const [name, text] of Object.entries(files)) await writeFile(join(dir, name), text)
  return dir
}

test('names a persona from soul.json before the markdown files', () => {
  assert.equal(personaName({ soulJson: '{"displayName":"Brad"}', identity: '# Other' }), 'Brad')
  assert.equal(personaName({ soulJson: '{broken', identity: '- **Name:** Brad\n' }), 'Brad')
  assert.equal(personaName({ identity: 'Name: Ada Lovelace' }), 'Ada Lovelace')
  assert.equal(personaName({ soul: '# Pirate Captain\n\nArr.' }), 'Pirate Captain')
  assert.equal(personaName({}), null)
})

test('inspects a workspace with a persona', async () => {
  const dir = await workspace({ 'IDENTITY.md': '# Brad\n\n- **Name:** Brad\n', 'SOUL.md': '# Soul\nline\n', 'AGENTS.md': 'rules\n' })
  const result = await inspectWorkspace(dir)
  assert.equal(result.hasPersona, true)
  assert.equal(result.name, 'Brad')
  assert.deepEqual(result.files.map((file) => file.name), ['SOUL.md', 'IDENTITY.md', 'AGENTS.md'])
  assert.equal(result.preview.file, 'IDENTITY.md')
})

test('a workspace with only AGENTS.md has no persona', async () => {
  const dir = await workspace({ 'AGENTS.md': '# Project rules\n' })
  const result = await inspectWorkspace(dir)
  assert.equal(result.hasPersona, false)
  assert.equal(result.name, null)
  assert.equal(result.files.length, 1)
})

test('an empty workspace reports nothing', async () => {
  const result = await inspectWorkspace(await workspace({}))
  assert.deepEqual({ hasPersona: result.hasPersona, files: result.files, preview: result.preview }, { hasPersona: false, files: [], preview: null })
})

test('finds the list row by id, then by a unique name and branch', () => {
  const rows = [
    { id: 'local:wt-1', name: 'api', branch: 'main', path: '/a', hostId: 'local' },
    { id: 'wt-2', name: 'web', branch: 'feat', path: '/b', hostId: 'local' },
    { id: 'wt-3', name: 'web', branch: 'fix', path: '/c', hostId: 'local' }
  ]
  assert.equal(findWorkspaceRow({ workspaceId: 'wt-2', displayName: 'x', branch: 'y' }, rows).path, '/b')
  assert.equal(findWorkspaceRow({ workspaceId: 'wt-1', displayName: 'x', branch: 'y' }, rows).path, '/a')
  assert.equal(findWorkspaceRow({ displayName: 'web', branch: 'fix' }, rows).path, '/c')
  assert.equal(findWorkspaceRow({ workspaceId: 'zzz', displayName: 'nope', branch: 'main' }, rows), null)
  assert.equal(findWorkspaceRow(null, rows), null)
})

test('only this machine counts as local', () => {
  assert.equal(isLocalRow({ hostId: 'local', path: '/repo' }), true)
  assert.equal(isLocalRow({ hostId: null, path: '/repo' }), true)
  assert.equal(isLocalRow({ hostId: 'ssh:box', path: '/repo' }), false)
  assert.equal(isLocalRow({ hostId: 'local', path: '\\\\WSL.localhost\\Ubuntu\\repo' }), false)
})

test('reads the totals line of a scan', async () => {
  const { scanFindings } = await import('../lib/cli.mjs')
  assert.deepEqual(scanFindings('Score: 95/100\n   0 errors, 1 warnings, 3 passed\n'), { errors: 0, warnings: 1 })
  assert.deepEqual(scanFindings('   2 errors, 0 warnings, 1 passed'), { errors: 2, warnings: 0 })
  assert.deepEqual(scanFindings('1 error, 1 warning'), { errors: 1, warnings: 1 })
  assert.equal(scanFindings('no totals here'), null)
  assert.equal(scanFindings(undefined), null)
})
