// Runs the `clawsouls` CLI: the installed one when it is on PATH, else through npx.
import { spawn } from 'node:child_process'

const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g
const MAX_OUTPUT = 200 * 1024

function run(command, args, { cwd, timeoutMs, signal }) {
  return new Promise((resolve) => {
    let output = ''
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ ...result, output: output.replace(ANSI, '').trim() })
    }
    const child = spawn(command, args, {
      cwd,
      signal,
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', CI: '1' },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    const timer = setTimeout(() => {
      child.kill()
      finish({ code: null, error: 'timeout' })
    }, timeoutMs)
    const collect = (chunk) => {
      if (output.length < MAX_OUTPUT) output += chunk.toString('utf8')
    }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.on('error', (error) => finish({ code: null, error: error.code === 'ENOENT' ? 'not_found' : error.message }))
    child.on('close', (code) => finish({ code, error: null }))
  })
}

export async function runClawsouls(args, options) {
  const direct = await run('clawsouls', args, options)
  if (direct.error !== 'not_found') return { ...direct, via: 'clawsouls' }
  const viaNpx = await run('npx', ['-y', 'clawsouls', ...args], options)
  if (viaNpx.error === 'not_found') {
    return { code: null, error: 'not_found', via: null, output: 'Neither `clawsouls` nor `npx` is on PATH. Install Node.js, then try again.' }
  }
  return { ...viaNpx, via: 'npx' }
}

/** Reads the totals line of `clawsouls scan` ("0 errors, 1 warnings, 3 passed"); null when it is absent. */
export function scanFindings(output) {
  const totals = typeof output === 'string' ? output.match(/(\d+)\s+errors?,\s*(\d+)\s+warnings?/i) : null
  return totals ? { errors: Number(totals[1]), warnings: Number(totals[2]) } : null
}
