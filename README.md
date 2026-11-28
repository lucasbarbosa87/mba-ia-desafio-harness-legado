# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem (processo separado).
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API (o contrato HTTP).
- `scripts/`: subida, derrubada e gates. `kit-gates/`: kit que testa os gates.

Agentes de código: leiam o [AGENTS.md](AGENTS.md).

## Como rodar

### Pré-requisitos

- Linux ou macOS (no Windows, WSL ou Git Bash)
- Node.js 22 ou superior (LTS)
- Docker com `docker compose` v2
- Git

Não precisa de Postgres local nem de nenhuma porta específica livre.

### Comandos

Todos rodam na raiz do repositório.

| Para quê | Comando |
|---|---|
| Subir banco, API, worker e front desta cópia | `npm run up` |
| Derrubar tudo o que a subida desta cópia iniciou | `npm run down` |
| Derrubar e apagar os dados do banco desta cópia | `npm run down -- --purge` |
| Rodar todos os gates | `npm run gates` |
| Rodar só alguns gates | `npm run gates -- G1 G2` |

A partir de um clone limpo, `npm run up` faz tudo, sem nenhum outro passo:

1. encerra o que a subida anterior desta cópia deixou no ar (pode rodar de novo sem derrubar);
2. instala as dependências da raiz, de `api/` e de `web/` com `npm ci` (só quando o lockfile mudou);
3. ativa o hook de pre-commit (`git config core.hooksPath .githooks`);
4. escolhe portas livres para o banco, a API e o front (a partir de 5432, 4000 e 5173) e as guarda em `.balcao/state.json`, para a próxima subida reaproveitar;
5. sobe um Postgres só desta cópia (projeto `docker compose` próprio, volume próprio) e espera ele ficar saudável;
6. escreve no `api/.env` (criado a partir do `.env.example`) as chaves da cópia: `PORT`, `DATABASE_URL`, `DATABASE_URL_TEST`, `UPLOAD_DIR` e `WEB_ORIGIN`;
7. gera o Prisma Client, aplica as migrations e roda a seed, que é idempotente;
8. sobe a API, o worker e o front, com os logs em `.balcao/logs/`, e espera a API e o front responderem.

No fim, a subida informa os dados da cópia:

```
Balcão no ar (cópia copia-a-1f2e3d)
  API:     http://localhost:4000   (saúde: http://localhost:4000/api/health)
  Front:   http://localhost:5173
  Banco:   postgresql://balcao:balcao@localhost:5432/balcao_copia_a_1f2e3d   (container do projeto balcao-copia-a-1f2e3d)
  Anexos:  /caminho/da/copia/.balcao/uploads
  Logs:    /caminho/da/copia/.balcao/logs
  IA:      modo do api/.env (padrão fake)
Derrubar esta cópia: npm run down
```

Uma segunda cópia (`git worktree add ../copia-b`, depois `npm run up` dentro dela) recebe outras portas, outro banco e outra pasta de anexos, e o front dela conversa com a API dela.

### IA

O modo padrão é o fake (`AI_MODE=fake` no `api/.env`): ele classifica por palavras-chave e não precisa de chave. Para usar a OpenAI, coloque `AI_MODE=openai` e `OPENAI_API_KEY` no `api/.env` e rode `npm run up` de novo. A subida não mexe nessas duas chaves.

### Testes

- **Unitários** (sem banco), dentro de `api/`: `npm test`. Também rodam no gate G3.
- **Caixa-preta**, com a cópia no ar: `cd blackbox && npm ci && API_URL=<API da cópia> npm test`.
- **Integração**, dentro de `api/`: eles usam o banco `DATABASE_URL_TEST`, que a subida aponta para o Postgres da cópia. Crie e migre esse banco uma vez (troque `<projeto>` e `<banco>` pelo que o `up` informou):

  ```bash
  docker compose -p <projeto> exec db psql -U balcao -d <banco> -c "CREATE DATABASE <banco>_test"
  cd api && DATABASE_URL=$(grep ^DATABASE_URL_TEST .env | cut -d= -f2-) npx prisma migrate deploy && npm run test:integration
  ```

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

A seed roda a cada subida e não duplica nada. As contas são criadas ou têm a senha e o papel restaurados, e os três chamados de exemplo só são criados se ainda não existirem.

## Gates

`npm run gates` roda todas as verificações em paralelo, sem parar na primeira falha. Ele termina com a seção `=== Violações ===`, que traz uma linha por violação no formato `<ID> <arquivo>`. Para dependência sem uso, o formato é `G10 <pasta>/package.json <dependência>`. O comando sai com código 1 se houver qualquer violação, e com 2 se faltarem dependências instaladas.

| Regra | O que garante | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` em cada pacote |
| G2 | Lint sem erro e sem aviso em `api/` e `web/` (variável ou import sem uso, `any` explícito) | ESLint + typescript-eslint (`eslint.config.mjs`) |
| G3 | Os testes unitários `api/src/**/*.test.ts` passam | Vitest (relatório JSON) |
| G4 | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | dependency-cruiser (`.dependency-cruiser.cjs`) |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint `no-restricted-syntax` (acesso direto, com colchetes, desestruturação, `globalThis`, `import { env } from 'node:process'` e apelidos) |
| G6 | `api/src/services/` não importa `express`, `multer` nem `api/src/http/`, inclusive só tipo | dependency-cruiser com `tsPreCompilationDeps: true` |
| G7 | `openai` só é importado em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa nada de `api/`, inclusive só tipo | dependency-cruiser com `tsPreCompilationDeps: true` |
| G9 | Nenhum import circular em `api/src/` e `web/src/` | dependency-cruiser (`circular`) |
| G10 | Nenhum arquivo, export (inclusive de tipo) ou dependência sem uso em `api/` e `web/` | knip, um por pacote |
| G11 | Nenhum comentário de supressão em `api/src/` e `web/src/` | busca de texto em `scripts/gates.mjs` |
| G12 | Nenhum endereço fixo (`localhost`, `127.0.0.1`, `0.0.0.0`, `/tmp`) fora de `config/` | busca de texto em `scripts/gates.mjs` |

**Import só de tipo (G6 e G8).** `import type` some na compilação para JavaScript, e por padrão o dependency-cruiser analisa o que sobra. Com `tsPreCompilationDeps: true` ele lê o TypeScript original e passa a ver `import type`, `export type ... from` e `import('x').Tipo`.

**Regras próprias (G11 e G12).** A motivação está em [docs/regras-proprias.md](docs/regras-proprias.md). Os exemplos de violação estão versionados no formato do kit, em `kit-gates/violacoes/G11-*` e `kit-gates/violacoes/G12-*`. Para aplicar, com `git status` limpo:

```bash
bash kit-gates/verificar.sh . "npm run gates" G11
bash kit-gates/verificar.sh . "npm run gates" G12
```

Cada exemplo é plantado, faz os gates falharem com a linha `G11 <arquivo>` ou `G12 <arquivo>` e é desfeito. Sem o filtro, `bash kit-gates/verificar.sh . "npm run gates"` roda os exemplos de G1 a G12.

**Hook.** O `.githooks/pre-commit` roda `node scripts/gates.mjs G1 G2 G11 G12`, ou seja, tipos (tsc), lint (ESLint, que inclui G5) e as regras próprias, e bloqueia o commit se algum falhar. A subida ativa o hook com `git config core.hooksPath .githooks`.

**Sem exceção escondida.** Não há comentário de supressão em `api/src/` e `web/src/`, e o ESLint roda com `noInlineConfig`. Nenhum arquivo dessas pastas fica fora das verificações. As únicas exceções são as que definem a regra: `api/src/config/` e `web/src/config/` na G5 e na G12.

## Decisões

### Como as cópias foram isoladas

- **Identidade da cópia.** Vem do caminho absoluto da pasta: nome mais hash (ex.: `copia-b-864c88`). Duas worktrees ou dois clones nunca colidem.
- **Banco.** Cada cópia tem seu próprio Postgres, num projeto `docker compose` próprio (`balcao-<cópia>`), com volume, porta e nome de banco próprios. O `docker-compose.yml` é parametrizado (`BALCAO_DB_PORT`, `BALCAO_DB_NAME`) e sem a subida usa os padrões antigos. Assim, derrubar uma cópia nunca derruba o banco da outra.
- **Portas.** São escolhidas livres na primeira subida, a partir de 5432, 4000 e 5173, pulando a 3000, que é de outro sistema. Ficam guardadas em `.balcao/state.json` para os endereços não mudarem entre subidas.
- **Anexos.** Ficam em `.balcao/uploads/` dentro da cópia, ignorada pelo Git. Antes era `/tmp/balcao/uploads`, compartilhado e apagado no reboot.
- **Front e CORS.** A URL da API chega ao front por `VITE_API_URL`, lida só em `web/src/config/`. A API aceita a origem `WEB_ORIGIN` da própria cópia. Antes, `localhost:4000` estava repetido em três arquivos e o CORS só aceitava `localhost:5173`.
- **Processos.** API, worker e front sobem desacoplados do terminal, e os pids ficam em `.balcao/pids/`. O `npm run down` encerra só esses processos, cada um com a árvore de filhos, e roda `docker compose down` só no projeto da cópia.
- **Seed idempotente.** Usa `upsert` nas contas e "cria se não existe" nos chamados. Antes, a segunda subida quebrava com `Unique constraint failed`.

### Como as violações que já existiam foram corrigidas

O comportamento HTTP não mudou: a suíte caixa-preta passa com 51 de 51 contra duas cópias ao mesmo tempo.

- **Erros (G6).** Os serviços lançavam `HttpError`, que vinha de `http/`. Agora lançam `AppError` (`api/src/domain/errors.ts`), com o mesmo status, código e mensagem, e o `errorHandler` traduz.
- **Rotas sem banco (G4).** As rotas viraram fábricas (`ticketRoutes(auth, deps)`), e o `createApp` recebe serviços prontos. Os acessos ao Prisma que estavam nas rotas viraram `StatsService` (com `countBy` no repositório), `SuggestionService`, `AuthService.findById` e `pingDatabase`. A raiz de composição é o `api/src/main.ts`.
- **Serviço sem Express (G6).** O `AttachmentService.upload` recebia o `Request` do Express. Agora recebe usuário, id e arquivo (`UploadedFile`), e a pasta de anexos chega pelo construtor.
- **Configuração (G5).** O `config/env.ts` valida todas as variáveis com Zod, com os mesmos padrões de antes. A integração de IA recebe o modo e a chave por parâmetro (padrão fake), então os testes unitários continuam sem `.env`.
- **OpenAI (G7).** A rota de sugestão tinha uma cópia própria do cliente OpenAI e do prompt. Ela passou a usar `suggestReply` de `integrations/ai-client.ts`, e o prompt foi unificado.
- **Front (G8).** O front importava os tipos de `api/src/domain`. Agora tem os tipos do contrato em `web/src/api/tickets.ts`.
- **Ciclo (G9).** `ticket-service` e `notification-service` se importavam um ao outro. O `formatTicketRef` foi para `domain/ticket.ts`, e o ciclo acabou.
- **Código morto (G10).** Saíram `utils/legacy-sla.ts`, `calculateSlaDeadline`, `formatCurrency`, as dependências `lodash` e `axios` e os exports sem uso.
- **Tipos e lint (G1 e G2).** Os `any` foram substituídos por tipos de domínio, `unknown` ou formas estreitas. Nos `catch` do front, uma função `errorMessage` faz a conversão.

### O que mudou na documentação para agentes

- O `CLAUDE.md` antigo mentia. Ele mandava rodar `npm run migrate`, um script que não existe. Descrevia pastas que não existem (`api/src/controllers/`, `api/src/middlewares/`, `api/tests/`, `web/src/store/`) e exigia teste ao lado de cada serviço, o que contradizia a pasta de testes que ele mesmo indicava. Também mandava usar `axios` (que não era usado), `any` e `kill -9`, e proibia mudar portas, o que impede duas cópias. Agora ele só aponta para o `AGENTS.md`.
- O `AGENTS.md` é um índice com menos de 60 linhas: subir, derrubar, gates, contas, camadas e onde está o detalhe. Todo comando citado nele foi executado.
- O detalhe fica fora do índice: as regras próprias em `docs/regras-proprias.md`, os erros já cometidos em `docs/incidentes.md`, e a explicação de cada regra no comentário da própria configuração (`eslint.config.mjs`, `.dependency-cruiser.cjs`).

## Pastas e entradas fixas

`api/src/main.ts`, `api/src/config/`, `api/src/domain/`, `api/src/http/`, `api/src/services/`, `api/src/repositories/`, `api/src/integrations/`, `api/src/jobs/triage-worker.ts`, `web/src/`, `web/src/main.tsx` e o padrão `api/src/**/*.test.ts`. Não renomeie nem mova.

## Registro de incidentes

Erros reais de agentes neste trabalho e a mudança no harness que impede a repetição: [docs/incidentes.md](docs/incidentes.md).
