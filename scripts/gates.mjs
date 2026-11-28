// Roda todos os gates (G1 a G12), sem parar na primeira falha, e termina com
// uma linha por violação: "<ID> <arquivo>" (dependência sem uso: "<ID> <package.json> <nome>").
// Uso: npm run gates            -> todos
//      npm run gates -- G1 G2   -> só as verificações que cobrem essas regras
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync, mkdtempSync, rmSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const rel = (p) => relative(ROOT, p).split(sep).join('/')
const tool = (...parts) => join(ROOT, ...parts)

function run(args, cwd = ROOT) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } })
    let out = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (out += d))
    child.on('error', (err) => resolve({ code: 1, out: String(err) }))
    child.on('close', (code) => resolve({ code: code ?? 1, out }))
  })
}

function parseJson(text) {
  const start = text.indexOf('{')
  if (start < 0) return null
  try {
    return JSON.parse(text.slice(start, text.lastIndexOf('}') + 1))
  } catch {
    return null
  }
}

// G1: tsc --noEmit em api/ e web/
async function typecheck(pkg) {
  const { code, out } = await run([tool(pkg, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', '.'], tool(pkg))
  const lines = [...out.matchAll(/^(.+?)\(\d+,\d+\): error TS\d+/gm)].map((m) => `G1 ${pkg}/${m[1].replace(/\\/g, '/')}`)
  if (code !== 0 && lines.length === 0) lines.push(`G1 ${pkg} (tsc falhou sem apontar arquivo)`)
  return { name: `tsc ${pkg}`, out, lines }
}

// G2 e G5: eslint (G5 usa no-restricted-syntax com mensagem "G5: ...")
async function lint() {
  const { code, out } = await run([tool('node_modules/eslint/bin/eslint.js'), 'api', 'web', 'scripts', '--format', 'json'])
  const report = (() => {
    try {
      return JSON.parse(out.slice(out.indexOf('['), out.lastIndexOf(']') + 1))
    } catch {
      return null
    }
  })()
  const lines = []
  const human = []
  for (const file of report || []) {
    for (const msg of file.messages) {
      const id = msg.message.match(/^(G\d+):/)?.[1] || 'G2'
      lines.push(`${id} ${rel(file.filePath)}`)
      human.push(`${rel(file.filePath)}:${msg.line}:${msg.column} ${msg.severity === 2 ? 'erro' : 'aviso'} ${msg.ruleId || ''} ${msg.message}`)
    }
  }
  if (!report && code !== 0) lines.push('G2 eslint (falhou sem relatório)')
  return { name: 'eslint', out: report ? human.join('\n') : out, lines }
}

// G3: testes unitários da API
async function unitTests() {
  const dir = mkdtempSync(join(tmpdir(), 'balcao-gates-'))
  const file = join(dir, 'vitest.json')
  const { code, out } = await run(
    [tool('api/node_modules/vitest/vitest.mjs'), 'run', '--reporter=default', '--reporter=json', `--outputFile.json=${file}`],
    tool('api'),
  )
  const lines = []
  if (existsSync(file)) {
    const result = JSON.parse(readFileSync(file, 'utf8'))
    for (const suite of result.testResults || []) {
      if (suite.status !== 'passed') lines.push(`G3 ${rel(suite.name)}`)
    }
  }
  rmSync(dir, { recursive: true, force: true })
  if (code !== 0 && lines.length === 0) lines.push('G3 api (vitest falhou sem apontar arquivo)')
  return { name: 'vitest', out, lines }
}

// G4, G6, G7, G8 e G9: dependency-cruiser
async function dependencies() {
  const { code, out } = await run([
    tool('node_modules/dependency-cruiser/bin/dependency-cruiser.mjs'),
    'api/src',
    'web/src',
    '--config',
    '.dependency-cruiser.cjs',
    '--output-type',
    'json',
  ])
  const report = parseJson(out)
  const lines = []
  const human = []
  for (const v of report?.summary?.violations || []) {
    lines.push(`${v.rule.name} ${v.from}`)
    human.push(`${v.rule.name}: ${v.from} -> ${v.cycle ? v.cycle.map((c) => c.name || c).join(' -> ') : v.to}`)
  }
  if (!report && code !== 0) lines.push('G9 dependency-cruiser (falhou sem relatório)')
  return { name: 'dependency-cruiser', out: report ? human.join('\n') : out, lines }
}

// G10: knip (arquivo, export, tipo e dependência sem uso)
async function deadCode(pkg) {
  const { code, out } = await run([tool(pkg, 'node_modules/knip/bin/knip.js'), '--reporter', 'json', '--no-progress'], tool(pkg))
  const report = parseJson(out)
  const lines = []
  const human = []
  for (const issue of report?.issues || []) {
    for (const [kind, items] of Object.entries(issue)) {
      if (!Array.isArray(items) || items.length === 0) continue
      for (const item of items) {
        const isDep = /dependencies$|^unlisted$|^binaries$/i.test(kind)
        lines.push(`G10 ${pkg}/${issue.file}${isDep ? ` ${item.name}` : ''}`)
        human.push(`G10: ${pkg}/${issue.file} ${kind} sem uso: ${item.name}`)
      }
    }
  }
  if (!report && code !== 0) lines.push(`G10 ${pkg} (knip falhou sem relatório)`)
  return { name: `knip ${pkg}`, out: report ? human.join('\n') : out, lines }
}

function sourceFiles(dir) {
  const found = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) found.push(...sourceFiles(full))
    else if (/\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/.test(name)) found.push(full)
  }
  return found
}

// G11: nenhum comentário de supressão em api/src e web/src (motivação em docs/regras-proprias.md)
const SUPPRESSION = /eslint-disable|eslint-enable|\/[*/]\s*eslint\s|@ts-ignore|@ts-expect-error|@ts-nocheck|@public\b|knip-ignore/
// G12: nenhum endereço fixo (host local ou /tmp) fora de api/src/config e web/src/config
const FIXED_ADDRESS = /\blocalhost\b|127\.0\.0\.1|0\.0\.0\.0|\/tmp\b/

async function textRules() {
  const lines = []
  const human = []
  for (const base of ['api/src', 'web/src']) {
    for (const file of sourceFiles(tool(base))) {
      const path = rel(file)
      const text = readFileSync(file, 'utf8').split(/\r?\n/)
      const inConfig = /^(api|web)\/src\/config\//.test(path)
      text.forEach((line, i) => {
        if (SUPPRESSION.test(line)) {
          lines.push(`G11 ${path}`)
          human.push(`G11: ${path}:${i + 1} comentário de supressão: ${line.trim()}`)
        }
        if (!inConfig && FIXED_ADDRESS.test(line)) {
          lines.push(`G12 ${path}`)
          human.push(`G12: ${path}:${i + 1} endereço fixo fora de config/: ${line.trim()}`)
        }
      })
    }
  }
  return { name: 'regras próprias', out: human.join('\n'), lines }
}

const CHECKS = [
  { ids: ['G1'], run: () => typecheck('api') },
  { ids: ['G1'], run: () => typecheck('web') },
  { ids: ['G2', 'G5'], run: lint },
  { ids: ['G3'], run: unitTests },
  { ids: ['G4', 'G6', 'G7', 'G8', 'G9'], run: dependencies },
  { ids: ['G10'], run: () => deadCode('api') },
  { ids: ['G10'], run: () => deadCode('web') },
  { ids: ['G11', 'G12'], run: textRules },
]

const wanted = process.argv.slice(2).map((a) => a.toUpperCase())
const checks = wanted.length ? CHECKS.filter((c) => c.ids.some((id) => wanted.includes(id))) : CHECKS

for (const pkg of ['.', 'api', 'web']) {
  if (!existsSync(tool(pkg, 'node_modules'))) {
    console.error(`Dependências ausentes em ${pkg}/. Rode "npm run up" (ou "npm ci" em ${pkg}/) antes dos gates.`)
    process.exit(2)
  }
}

const results = await Promise.all(checks.map((c) => c.run()))
const violations = [...new Set(results.flatMap((r) => r.lines))].sort()

for (const r of results) {
  console.log(`\n=== ${r.name}: ${r.lines.length ? `${r.lines.length} violação(ões)` : 'ok'} ===`)
  if (r.lines.length && r.out.trim()) console.log(r.out.trim())
}

console.log('\n=== Violações ===')
if (violations.length === 0) {
  console.log(`nenhuma (${checks.flatMap((c) => c.ids).filter((v, i, a) => a.indexOf(v) === i).join(', ')} passaram)`)
} else {
  for (const v of violations) console.log(v)
}
process.exit(violations.length ? 1 : 0)
