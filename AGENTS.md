# AGENTS.md: Balcão

Índice para agentes. Detalhe para humanos: `README.md`. Regras próprias: `docs/regras-proprias.md`. Erros já cometidos: `docs/incidentes.md`.

## Ambiente (cada clone ou worktree é uma cópia isolada)
- Subir, na raiz: `npm run up`. Instala dependências, sobe o Postgres da cópia, migra, roda a seed e sobe API, worker e front. Pode rodar de novo sem derrubar.
- Derrubar só esta cópia: `npm run down` (apagar também os dados: `npm run down -- --purge`).
- Use os endereços que o `up` imprime (API, front, banco, anexos). Estado em `.balcao/state.json`, logs em `.balcao/logs/`.
- A API não responde? Leia `.balcao/logs/api.log` e rode `npm run up` de novo. Não mate processos de outra cópia.
- IA: modo fake por padrão (`AI_MODE` em `api/.env`), sem chave.

## Gates
- Todos: `npm run gates`. Termina com uma linha `ID arquivo` por violação e sai com código ≠ 0 se algo falhar.
- Só algumas regras: `npm run gates -- G1 G2`.
- Pre-commit (`.githooks/pre-commit`, ativado pelo `up`) roda G1, G2, G11 e G12.
- Mexeu em `eslint.config.mjs`, `.dependency-cruiser.cjs`, `scripts/gates.mjs` ou knip? Com `git status` limpo, rode `bash kit-gates/verificar.sh . "npm run gates"`.
- Nunca suprima: nada de `eslint-disable`, `@ts-ignore`, `@ts-expect-error` ou `@ts-nocheck` (G11). Corrija o código.
- Nunca tire arquivo de `api/src` ou `web/src` da verificação.

## Contas da seed
| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Camadas
- `api/src/http/` (rotas) → `services/` (regras) → `repositories/` (Prisma). `main.ts` monta tudo; o worker é `jobs/triage-worker.ts`.
- `http/` não importa `repositories/` nem `@prisma/client` (G4). Recebe os serviços prontos em `createApp`.
- `services/` não importa `express`, `multer` nem `http/`, nem com `import type` (G6). Erro de negócio: `AppError` de `domain/errors.ts`.
- `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` (G5).
- `openai` só em `api/src/integrations/` (G7). `web/` não importa nada de `api/` (G8).
- Sem import circular (G9), sem arquivo, export ou dependência sem uso (G10).
- `localhost`, `127.0.0.1` e `/tmp` só em `config/` (G12): o endereço vem da subida de cada cópia.

## Testes
- Unitários da API: `api/src/**/*.test.ts`, rodados com `npm test` dentro de `api/`. Sem banco nem `.env`: use fakes, não `config/`.
- Caixa-preta (o contrato HTTP), com a cópia no ar: `cd blackbox && npm ci && API_URL=<API que o up imprimiu> npm test`.

## Contrato
- Não mude rotas, corpos, status nem códigos de erro. Erro sempre `{"error": "...", "message": "..."}`.
- Não renomeie nem mova as pastas e entradas fixas (lista no `README.md`).

## Quando errar
- Corrija o harness (gate, hook, script ou doc) e registre em `docs/incidentes.md` com o hash do commit.
