// npm run down: derruba só o que a subida DESTA cópia iniciou (API, worker,
// front e o Postgres dela). Os dados do banco ficam no volume; para apagar
// também os dados: npm run down -- --purge
import { composeProject, dockerCompose, log, stopProcesses } from './lib.mjs'

const purge = process.argv.includes('--purge')

const stopped = await stopProcesses()
log(stopped.length ? `encerrados: ${stopped.join(', ')}` : 'nenhum processo desta cópia estava no ar')

try {
  dockerCompose(['down', ...(purge ? ['--volumes'] : [])], {}, { quiet: true })
  log(`Postgres ${composeProject()} derrubado${purge ? ' e dados apagados' : ' (dados mantidos no volume)'}`)
} catch (err) {
  console.error(`[balcao] não consegui derrubar o Postgres: ${err.message}`)
  process.exit(1)
}
