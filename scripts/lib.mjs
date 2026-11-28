// Peças comuns de up.mjs e down.mjs: identidade da cópia, estado e processos.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '')
export const STATE_DIR = join(ROOT, '.balcao')
const STATE_FILE = join(STATE_DIR, 'state.json')
const PIDS_DIR = join(STATE_DIR, 'pids')
export const LOGS_DIR = join(STATE_DIR, 'logs')
export const UPLOADS_DIR = join(STATE_DIR, 'uploads')
const isWindows = process.platform === 'win32'

// Cada cópia (clone ou worktree) tem um id derivado do caminho absoluto: nome da pasta + hash.
export function copyId() {
  const slug = basename(ROOT).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'copia'
  const hash = createHash('sha1').update(ROOT).digest('hex').slice(0, 6)
  return `${slug.slice(0, 30)}-${hash}`
}

export const composeProject = () => `balcao-${copyId()}`

export function readState() {
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf8'))
  } catch {
    return null
  }
}

export function writeState(state) {
  mkdirSync(STATE_DIR, { recursive: true })
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n')
}

export function log(msg) {
  console.log(`[balcao] ${msg}`)
}

// Roda um comando até o fim, mostrando a saída. Falha = aborta a subida.
export function sh(cmd, args, { cwd = ROOT, env = {}, quiet = false } = {}) {
  // No Windows o npm é um .cmd e só roda via shell; os argumentos daqui são fixos.
  const viaShell = isWindows && cmd === 'npm'
  const res = spawnSync(viaShell ? `${cmd} ${args.join(' ')}` : cmd, viaShell ? [] : args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: quiet ? 'pipe' : 'inherit',
    shell: viaShell,
    encoding: 'utf8',
  })
  if (res.status !== 0) {
    if (quiet) process.stderr.write(`${res.stdout || ''}${res.stderr || ''}`)
    throw new Error(`falhou: ${cmd} ${args.join(' ')} (em ${cwd})`)
  }
  return res.stdout || ''
}

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// Sobe um processo longo, desacoplado do terminal, com log em .balcao/logs/<nome>.log.
export function startProcess(name, args, { cwd, env }) {
  mkdirSync(PIDS_DIR, { recursive: true })
  mkdirSync(LOGS_DIR, { recursive: true })
  const out = openSync(join(LOGS_DIR, `${name}.log`), 'w')
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    detached: true,
    windowsHide: true,
    stdio: ['ignore', out, out],
  })
  child.unref()
  writeFileSync(join(PIDS_DIR, `${name}.pid`), String(child.pid))
  return child.pid
}

function killTree(pid, signal) {
  if (isWindows) {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
    return
  }
  try {
    process.kill(-pid, signal) // detached: true => o pid é o líder do grupo
  } catch {
    try {
      process.kill(pid, signal)
    } catch {
      /* já saiu */
    }
  }
}

// Encerra só os processos que a subida desta cópia iniciou (pids em .balcao/pids).
export async function stopProcesses() {
  const names = ['web', 'worker', 'api']
  const stopped = []
  for (const name of names) {
    const file = join(PIDS_DIR, `${name}.pid`)
    if (!existsSync(file)) continue
    const pid = Number(readFileSync(file, 'utf8'))
    if (pid && alive(pid)) {
      killTree(pid, 'SIGTERM')
      for (let i = 0; i < 50 && alive(pid); i++) await sleep(100)
      if (alive(pid)) killTree(pid, 'SIGKILL')
      stopped.push(name)
    }
    rmSync(file, { force: true })
  }
  return stopped
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function dockerCompose(args, env = {}, opts = {}) {
  return sh('docker', ['compose', '-p', composeProject(), '-f', join(ROOT, 'docker-compose.yml'), ...args], {
    env,
    ...opts,
  })
}
