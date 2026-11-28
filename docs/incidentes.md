# Registro de incidentes

Erros reais cometidos por agentes (Claude Code) durante a instalação do harness do Balcão. Cada entrada traz o que aconteceu, a mudança no harness que impede a repetição e o commit dessa mudança (`git show --stat <hash>`).

## 1. Uma opção do dependency-cruiser desligou G4, G6 e G7 em silêncio

**O que aconteceu.** Para não analisar pacotes de terceiros, o agente colocou `options.exclude: { path: 'node_modules' }` no `.dependency-cruiser.cjs`. O `exclude` apaga do grafo os módulos excluídos e, com eles, as arestas que chegam neles. Por isso o `import type { Request } from 'express'` em `attachment-service.ts` e o `import OpenAI from 'openai'` em `routes/tickets.ts` sumiram do relatório: G6 e G7 passavam com a violação no código, sem nenhum aviso. O erro só apareceu porque o agente comparou a primeira rodada com as violações que já sabia que existiam.

**Mudança no harness.** O `exclude` saiu e ficou só o `doNotFollow`. A config ganhou um comentário explicando por que não se usa `exclude` com `node_modules`. O `AGENTS.md` passou a exigir rodar o `kit-gates/verificar.sh` sempre que alguém mexer na configuração de um gate.

**Commit.** `d602bab` (aviso na config). A regra de rodar o kit está no `AGENTS.md` desde `d6ef2fa`.

## 2. Edição por script aplicada pela metade por causa de CRLF

**O que aconteceu.** No Windows, com `core.autocrlf=true`, o checkout deixou os arquivos com CRLF. O agente fez edições de várias linhas por script de substituição de texto, procurando trechos com `\n`. As substituições de uma linha funcionaram e as de várias linhas não acharam o texto e foram ignoradas sem erro. O front ficou meio refatorado (import trocado, mas o uso antigo ainda lá), e os gates acusaram G1, G5 e G8 em arquivos que pareciam corrigidos. Foi preciso restaurar os arquivos e reaplicar.

**Mudança no harness.** O `.gitattributes` com `* text=auto eol=lf` força LF em qualquer checkout, inclusive nas worktrees, então o texto em disco é igual ao do repositório em qualquer sistema.

**Commit.** `679dcb8` (adiciona o `.gitattributes`).

## 3. `npm ci` não gera o Prisma Client, e os tipos quebram num clone limpo

**O que aconteceu.** Logo depois do primeiro `npm ci` em `api/`, o `tsc` acusou `Module '"@prisma/client"' has no exported member 'User'` e `'Attachment'`, além de `implicitly has an 'any' type` nas rotas. O código estava certo: faltava gerar o client. O `CLAUDE.md` antigo ensinava a responder a isso com `any` ("para não travar a entrega"), que esconderia o problema em vez de resolver.

**Mudança no harness.** O `npm run up` roda `prisma generate` explicitamente antes das migrations, então um clone limpo já sai com os tipos certos. A G11 bloqueia `@ts-ignore` e companhia, e a G2 bloqueia `any` explícito: o atalho errado não passa mais.

**Commit.** `83ed8a9` (subida com `prisma generate`).

## 4. Subida dada como quebrada porque o shell do agente matou os processos

**O que aconteceu.** O agente rodou `cd ../copia-b && npm run up` no shell persistente da sessão. Ao sair da pasta do projeto, o shell foi recriado ("Shell cwd was reset") e levou junto a API e o worker das duas cópias. O teste seguinte falhou em tudo (`Connection refused`), o que parecia um defeito da subida ou do isolamento. Na verdade os logs mostravam as APIs no ar até serem encerradas de fora, sem nenhum erro.

**Mudança no harness.** O `AGENTS.md` diz o que fazer quando a API não responde: ler `.balcao/logs/api.log` e rodar `npm run up` de novo, que reinicia só a própria cópia. Também diz para nunca matar processos de outra cópia, o oposto do `kill -9` que o `CLAUDE.md` antigo mandava. O agente passou a subir a outra cópia num subshell (`(cd ../copia-b && npm run up)`).

**Commit.** `d6ef2fa` (`AGENTS.md`).
