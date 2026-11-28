// npm run up: sobe banco, API, worker e front DESTA cópia, com portas, banco e
// pasta de anexos próprios. Pode rodar de novo sem derrubar: reinicia o que já
// estava no ar e reaproveita portas, banco e seed (a seed é idempotente).
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { join } from 'node:path'
import {
  ROOT,
  STATE_DIR,
  LOGS_DIR,
  UPLOADS_DIR,
  composeProject,
  copyId,
  dockerCompose,
  log,
  readState,
  sh,
  sleep,
  startProcess,
  stopProcesses,
  writeState,
} from './lib.mjs'

const API = join(ROOT, 'api')
const WEB = join(ROOT, 'web')

// Porta livre = ninguém escutando em nenhuma interface.
function canListen(port, host) {
  return new Promise((resolve) => {
    const srv = net.createServer()
    srv.once('error', (err) => resolve(err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT'))
    srv.listen({ port, host, exclusive: true }, () => srv.close(() => resolve(true)))
  })
}

async function isFree(port) {
  for (const host of ['0.0.0.0', '127.0.0.1', '::', '::1']) {
    if (!(await canListen(port, host))) return false
  }
  return true
}

async function pickPort(preferred, start, taken) {
  // A porta desta cópia pode levar um instante para ser liberada depois do restart.
  for (let i = 0; preferred && !taken.includes(preferred) && i < 10; i++) {
    if (await isFree(preferred)) return preferred
    await sleep(300)
  }
  for (let port = start; port < start + 500; port++) {
    if (port === 3000 || taken.includes(port)) continue // 3000 é de outro sistema da empresa
    if (await isFree(port)) return port
  }
  throw new Error(`nenhuma porta livre a partir de ${start}`)
}

// npm ci só quando o lockfile mudou desde a última instalação (ou falta node_modules).
function install(dir, label) {
  const lock = join(dir, 'package-lock.json')
  const stamp = join(STATE_DIR, `installed-${label}.sha1`)
  const hash = createHash('sha1').update(readFileSync(lock)).digest('hex')
  const done = existsSync(join(dir, 'node_modules')) && existsSync(stamp) && readFileSync(stamp, 'utf8') === hash
  if (done) return
  log(`instalando dependências em ${label}/ (npm ci)`)
  sh('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: dir })
  writeFileSync(stamp, hash)
}

// api/.env: criado a partir do .env.example; as chaves desta cópia são reescritas a cada subida.
function writeApiEnv(values) {
  const file = join(API, '.env')
  if (!existsSync(file)) copyFileSync(join(API, '.env.example'), file)
  let text = readFileSync(file, 'utf8')
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${value}`
    const re = new RegExp(`^${key}=.*$`, 'm')
    text = re.test(text) ? text.replace(re, line) : `${text.replace(/\n?$/, '\n')}${line}\n`
  }
  writeFileSync(file, text)
}

async function waitFor(url, label, logName, timeoutMs = 90000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      /* ainda subindo */
    }
    await sleep(500)
  }
  throw new Error(`${label} não respondeu em ${url}. Veja ${join(LOGS_DIR, `${logName}.log`)}`)
}

async function main() {
  mkdirSync(STATE_DIR, { recursive: true })
  mkdirSync(UPLOADS_DIR, { recursive: true })

  const stopped = await stopProcesses()
  if (stopped.length) log(`reiniciando o que já estava no ar: ${stopped.join(', ')}`)

  install(ROOT, 'raiz')
  install(API, 'api')
  install(WEB, 'web')

  // Hook de pre-commit versionado em .githooks/ (gates de tipo e lint).
  sh('git', ['config', 'core.hooksPath', '.githooks'], { quiet: true })

  const id = copyId()
  const prev = readState() || {}
  const dbName = `balcao_${id.replace(/-/g, '_')}`
  const env = { BALCAO_DB_NAME: dbName }

  const dbRunning = dockerCompose(['ps', '--status', 'running', '-q', 'db'], env, { quiet: true }).trim() !== ''
  const dbPort = dbRunning && prev.dbPort ? prev.dbPort : await pickPort(prev.dbPort, 5432, [])
  const apiPort = await pickPort(prev.apiPort, 4000, [dbPort])
  const webPort = await pickPort(prev.webPort, 5173, [dbPort, apiPort])
  writeState({ id, dbName, dbPort, apiPort, webPort })

  log(`subindo o Postgres (${composeProject()}, porta ${dbPort})`)
  dockerCompose(['up', '-d', '--wait'], { ...env, BALCAO_DB_PORT: String(dbPort) })

  const apiUrl = `http://localhost:${apiPort}`
  const webUrl = `http://localhost:${webPort}`
  const databaseUrl = `postgresql://balcao:balcao@localhost:${dbPort}/${dbName}`
  const copyEnv = {
    PORT: String(apiPort),
    DATABASE_URL: databaseUrl,
    DATABASE_URL_TEST: `${databaseUrl}_test`,
    UPLOAD_DIR: UPLOADS_DIR,
    WEB_ORIGIN: webUrl,
  }
  writeApiEnv(copyEnv)

  log('gerando o Prisma Client, aplicando migrations e seed')
  const prisma = join(API, 'node_modules/prisma/build/index.js')
  const tsx = join(API, 'node_modules/tsx/dist/cli.mjs')
  sh(process.execPath, [prisma, 'generate'], { cwd: API, env: copyEnv, quiet: true })
  sh(process.execPath, [prisma, 'migrate', 'deploy'], { cwd: API, env: copyEnv, quiet: true })
  sh(process.execPath, [tsx, '--env-file=.env', 'prisma/seed.ts'], { cwd: API, env: copyEnv })

  startProcess('api', [tsx, 'watch', '--env-file=.env', 'src/main.ts'], { cwd: API, env: copyEnv })
  await waitFor(`${apiUrl}/api/health`, 'A API', 'api')
  startProcess('worker', [tsx, '--env-file=.env', 'src/jobs/triage-worker.ts'], { cwd: API, env: copyEnv })
  startProcess('web', [join(WEB, 'node_modules/vite/bin/vite.js'), '--port', String(webPort), '--strictPort'], {
    cwd: WEB,
    env: { VITE_API_URL: apiUrl },
  })
  await waitFor(webUrl, 'O front', 'web')

  console.log(`
Balcão no ar (cópia ${id})
  API:     ${apiUrl}   (saúde: ${apiUrl}/api/health)
  Front:   ${webUrl}
  Banco:   ${databaseUrl}   (container do projeto ${composeProject()})
  Anexos:  ${UPLOADS_DIR}
  Logs:    ${LOGS_DIR}
  IA:      modo do api/.env (padrão fake)
Derrubar esta cópia: npm run down
`)
}

main().catch((err) => {
  console.error(`\n[balcao] a subida falhou: ${err.message}`)
  process.exit(1)
})
